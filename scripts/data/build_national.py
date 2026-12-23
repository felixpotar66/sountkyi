"""Build the SountKyi national prediction layer.

Inputs (data/cache/national/, produced by fetch_national.py):
  regions_daily.json   — ERA5 daily archive 2015→present for 14 region centroids
  districts_daily.json — ERA5 daily archive (≈26 months) for 74 district centroids
  forecast_daily.json  — 16-day operational forecast for all locations
  usgs_earthquakes.json — USGS catalog M ≥ 4.5 since 2000 (Myanmar box)
  firms_fires.json     — VIIRS active-fire detections (optional)

Outputs (apps/web/public/data/national/):
  predictions.json — per-region and per-district hazard, crop, yield and pest
                     predictions + 3-month outlook + national summary
  hazards.json     — recent significant earthquakes, cyclone history, fire summary
Also patches overview.json (coverage + headlines), models.json (national suite
registry) and datasets.json (new sources).

EarthNet v1 infers all nine crop and hazard outputs from shared environmental
features. Transparent domain formulas provide bounded guards of ±1 point for
0–100 scores and ±0.05 t/ha for yield (see `methods` and `model_trace`).
Level bands: 0–34 Low, 35–54 Moderate, 55–74 Elevated, 75–100 High.
"""
from __future__ import annotations

import math
import sys
from datetime import date, datetime, timedelta, timezone
from typing import Any

from common import DATA_CACHE, PUBLIC_DATA, ROOT, log, read_json, write_json
from national_params import CYCLONE_HISTORY, REGIONS, SECOND_CROP_Y_POT, SEISMIC_ZONES

if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from ml.earthnet import FEATURES, GUARD_TOLERANCE, MODEL_ID, infer_earthnet

CACHE = DATA_CACHE / "national"
NATIONAL_OUT = PUBLIC_DATA / "national"
NATIONAL_OUT.mkdir(parents=True, exist_ok=True)

CLIM_YEARS = range(2015, 2025)  # climatology reference window
KM_PER_DEG = 111.32

HAZARDS = [
    ("flood", "Flood", "ရေလွှမ်းမိုး"),
    ("drought", "Drought", "မိုးခေါင်မှု"),
    ("cyclone", "Cyclone", "လေမုန်တိုင်း"),
    ("earthquake", "Earthquake", "ငလျင်"),
    ("wildfire", "Wildfire", "တောမီး"),
    ("landslide", "Landslide", "မြေပြိုမှု"),
]
LEVELS = [
    {"key": "low", "label": "Low", "min": 0, "max": 34.9},
    {"key": "moderate", "label": "Moderate", "min": 35, "max": 54.9},
    {"key": "elevated", "label": "Elevated", "min": 55, "max": 74.9},
    {"key": "high", "label": "High", "min": 75, "max": 100},
]


# ---------------------------------------------------------------------------
# Geometry helpers
# ---------------------------------------------------------------------------

def haversine_km(lon1: float, lat1: float, lon2: float, lat2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = p2 - p1
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(min(1.0, math.sqrt(a)))


def point_in_ring(lon: float, lat: float, ring: list[list[float]]) -> bool:
    """PNPOLY ray casting. The straddle guard guarantees yj != yi when it matters."""
    inside = False
    n = len(ring)
    j = n - 1
    for i in range(n):
        xi, yi = ring[i][0], ring[i][1]
        xj, yj = ring[j][0], ring[j][1]
        if (yi > lat) != (yj > lat):
            x_cross = (xj - xi) * (lat - yi) / (yj - yi) + xi
            if lon < x_cross:
                inside = not inside
        j = i
    return inside


def _polys_of(feature: dict[str, Any]) -> list[list[list[list[float]]]]:
    geom = feature.get("geometry", {})
    if geom.get("type") == "Polygon":
        return [geom.get("coordinates", [])]
    if geom.get("type") == "MultiPolygon":
        return geom.get("coordinates", [])
    return []


def point_in_feature(lon: float, lat: float, feature: dict[str, Any]) -> bool:
    for rings in _polys_of(feature):
        if not rings:
            continue
        if point_in_ring(lon, lat, rings[0]) and not any(point_in_ring(lon, lat, h) for h in rings[1:]):
            return True
    return False


def _ring_area_km2(ring: list[list[float]]) -> float:
    if len(ring) < 3:
        return 0.0
    lat_ref = sum(p[1] for p in ring) / len(ring)
    s = 0.0
    for i in range(len(ring)):
        x1, y1 = ring[i][0], ring[i][1]
        x2, y2 = ring[(i + 1) % len(ring)][0], ring[(i + 1) % len(ring)][1]
        s += (x2 - x1) * (y1 + y2)
    return abs(s) * 0.5 * (KM_PER_DEG ** 2) * math.cos(math.radians(lat_ref))


def feature_area_km2(feature: dict[str, Any]) -> float:
    """Sum of polygon areas (outer ring minus holes), equirectangular with cos(lat) scaling."""
    total = 0.0
    for rings in _polys_of(feature):
        if not rings:
            continue
        area = _ring_area_km2(rings[0]) - sum(_ring_area_km2(h) for h in rings[1:])
        total += max(0.0, area)
    return total


def min_dist_to_trace_km(lon: float, lat: float, trace: list[tuple[float, float]]) -> float:
    best = 1e9
    for i in range(len(trace) - 1):
        (x1, y1), (x2, y2) = trace[i], trace[i + 1]
        dx, dy = x2 - x1, y2 - y1
        if dx == 0 and dy == 0:
            best = min(best, haversine_km(lon, lat, x1, y1))
            continue
        t = ((lon - x1) * dx + (lat - y1) * dy) / (dx * dx + dy * dy)
        t = max(0.0, min(1.0, t))
        px, py = x1 + t * dx, y1 + t * dy
        best = min(best, haversine_km(lon, lat, px, py))
    return best


# ---------------------------------------------------------------------------
# Series helpers
# ---------------------------------------------------------------------------

def _f(v: Any, default: float = 0.0) -> float:
    if v is None:
        return default
    try:
        f = float(v)
        return default if math.isnan(f) else f
    except (TypeError, ValueError):
        return default


def month_key(iso_day: str) -> tuple[int, int]:
    y, m, _ = iso_day.split("-")
    return int(y), int(m)


def percentile_of(value: float, ref: list[float]) -> float:
    if not ref:
        return 50.0
    below = sum(1 for v in ref if v <= value)
    return 100.0 * below / len(ref)


def level_of(score: float) -> str:
    if score >= 75:
        return "high"
    if score >= 55:
        return "elevated"
    if score >= 35:
        return "moderate"
    return "low"


def clamp(x: float, lo: float, hi: float) -> float:
    return max(lo, min(hi, x))


class DailySeries:
    """Daily climate arrays with rolling statistics and climatology."""

    def __init__(self, daily: dict[str, list]):
        self.time = list(daily["time"])
        self.rain = [_f(v) for v in daily.get("precipitation_sum", [])]
        self.tmax = [_f(v, 28.0) for v in daily.get("temperature_2m_max", [])]
        self.tmean = [_f(v, 22.0) for v in daily.get("temperature_2m_mean", [])]
        self.et0 = [_f(v, 4.0) for v in daily.get("et0_fao_evapotranspiration", [])]
        n = len(self.time)
        self.rain += [0.0] * (max(0, n - len(self.rain)))
        self.tmax += [28.0] * (max(0, n - len(self.tmax)))
        self.tmean += [22.0] * (max(0, n - len(self.tmean)))
        self.et0 += [4.0] * (max(0, n - len(self.et0)))
        self._dates = [date.fromisoformat(d) for d in self.time]
        # antecedent precipitation index (API), decay 0.87/day
        self.api = []
        a = 0.0
        for r in self.rain:
            a = 0.87 * a + r
            self.api.append(a)

    # -- rolling windows on the last `days` days -----------------------------
    def _tail(self, arr: list[float], days: int) -> list[float]:
        return arr[-days:] if len(arr) >= days else arr

    def rain_sum(self, days: int) -> float:
        return sum(self._tail(self.rain, days))

    def et0_sum(self, days: int) -> float:
        return sum(self._tail(self.et0, days))

    def tmean_mean(self, days: int) -> float:
        t = self._tail(self.tmean, days)
        return sum(t) / max(1, len(t))

    def dry_days(self, days: int) -> int:
        return sum(1 for v in self._tail(self.rain, days) if v < 1.0)

    def humid_days(self, days: int) -> int:
        return sum(1 for v in self._tail(self.rain, days) if v >= 5.0)

    def hot_days(self, days: int) -> int:
        return sum(1 for v in self._tail(self.tmax, days) if v >= 35.0)

    def api_now(self) -> float:
        return self.api[-1] if self.api else 0.0

    # -- climatological reference distributions ------------------------------
    def _season_ref(self, value_at_index: int, arr: list[float], window: int) -> list[float]:
        """Values of `arr` at historical indices with the same day-of-year ±45 d."""
        d = self._dates[value_at_index]
        refs: list[float] = []
        for y in CLIM_YEARS:
            for offset in range(-45, 46, 5):
                ref_date = date(y, d.month, min(28, d.day)) + timedelta(days=offset)
                idx = self._index_of(ref_date)
                if idx is None:
                    continue
                lo = max(0, idx - window + 1)
                seg = arr[lo : idx + 1]
                if len(seg) == window:
                    refs.append(sum(seg) if arr is self.rain else (sum(seg) / len(seg)))
        return refs

    def _index_of(self, d: date) -> int | None:
        # bisect over sorted dates
        lo, hi = 0, len(self._dates) - 1
        while lo <= hi:
            mid = (lo + hi) // 2
            if self._dates[mid] == d:
                return mid
            if self._dates[mid] < d:
                lo = mid + 1
            else:
                hi = mid - 1
        return None

    def rain_percentile(self, days: int) -> float:
        idx = len(self.rain) - 1
        refs = self._season_ref(idx, self.rain, days)
        return percentile_of(self.rain_sum(days), refs)

    def api_percentile(self) -> float:
        idx = len(self.api) - 1
        refs = [self.api[j] for j in self._season_indices(idx)]
        return percentile_of(self.api_now(), refs)

    def _season_indices(self, idx: int) -> list[int]:
        d = self._dates[idx]
        out = []
        for y in CLIM_YEARS:
            for offset in range(-45, 46, 5):
                ref_date = date(y, d.month, min(28, d.day)) + timedelta(days=offset)
                j = self._index_of(ref_date)
                if j is not None and j > 60:
                    out.append(j)
        return out

    def api_p90(self) -> float:
        refs = sorted(self.api[j] for j in self._season_indices(len(self.api) - 1))
        return refs[int(0.9 * (len(refs) - 1))] if refs else 200.0

    def monthly_series(self, months: int) -> list[dict[str, Any]]:
        """Aggregated last `months` months (calendar) for charts."""
        by_month: dict[tuple[int, int], dict[str, float]] = {}
        for i, d in enumerate(self._dates):
            k = (d.year, d.month)
            b = by_month.setdefault(k, {"rain": 0.0, "tmean": 0.0, "et0": 0.0, "n": 0})
            b["rain"] += self.rain[i]
            b["tmean"] += self.tmean[i]
            b["et0"] += self.et0[i]
            b["n"] += 1
        out = []
        for k in sorted(by_month)[-months:]:
            b = by_month[k]
            out.append(
                {
                    "month": f"{k[0]}-{k[1]:02d}",
                    "rain_mm": round(b["rain"], 1),
                    "tmean_c": round(b["tmean"] / max(1, b["n"]), 1),
                    "et0_mm": round(b["et0"], 1),
                }
            )
        return out

    def monthly_climatology(self) -> dict[int, dict[str, float]]:
        by_month: dict[int, list[dict[str, float]]] = {}
        for row in self.monthly_series(len(self.time)):
            m = int(row["month"].split("-")[1])
            y = int(row["month"].split("-")[0])
            if y in CLIM_YEARS:
                by_month.setdefault(m, []).append(row)
        out = {}
        for m, rows in by_month.items():
            out[m] = {
                "rain_mean": sum(r["rain_mm"] for r in rows) / len(rows),
                "tmean_mean": sum(r["tmean_c"] for r in rows) / len(rows),
            }
        return out


# ---------------------------------------------------------------------------
# Hazard / crop models
# ---------------------------------------------------------------------------

def seasonal_factor(month: int) -> float:
    """Bay of Bengal cyclone seasonality (Apr–May primary, Oct–Nov secondary)."""
    if month in (4, 5):
        return 1.0
    if month in (10, 11):
        return 0.8
    if month in (6, 7, 8, 9):
        return 0.4
    return 0.2


def calendar_factor(cal: dict[str, tuple[int, int]], month: int) -> float:
    """Greenness weighting from the crop calendar (1 in-season, ramped edges)."""
    best = 0.3
    for (s, e) in cal.values():
        if s <= e:
            in_season = s <= month <= e
            span = e - s + 1
        else:  # wraps the year (e.g. Nov→Mar)
            in_season = month >= s or month <= e
            span = 12 - s + e + 1
        if in_season:
            pos = (month - s) % 12
            ramp = clamp(pos / max(1.0, 0.35 * span), 0, 1) * clamp((span - pos) / max(1.0, 0.25 * span), 0, 1)
            best = max(best, 0.55 + 0.45 * ramp)
    return best


def prediction_inputs(series: DailySeries, p: dict[str, Any], anchor: date, quakes: list[dict], fires_by_region: int) -> dict[str, Any]:
    lon, lat = p["_centroid"]
    prox = 0.0
    for zone in SEISMIC_ZONES:
        distance = min_dist_to_trace_km(lon, lat, zone["trace"])
        prox = max(prox, zone["weight"] * math.exp(-distance / zone["e_decay_km"]))
    density = 0.0
    for quake in quakes:
        distance = haversine_km(lon, lat, quake["lon"], quake["lat"])
        if distance <= 200.0:
            density += math.exp(-distance / 120.0) * (quake["mag"] / 7.0) ** 2
    rain30 = series.rain_sum(30)
    rain90 = series.rain_sum(90)
    et0_90 = max(1.0, series.et0_sum(90))
    api_p90 = max(1.0, series.api_p90())
    return {
        "rain30_pct": series.rain_percentile(30),
        "rain90_pct": series.rain_percentile(90),
        "api_pct": series.api_percentile(),
        "soil_sat": clamp(series.api_now() / api_p90, 0.0, 1.0),
        "tmean30_c": series.tmean_mean(30),
        "dry30_share": series.dry_days(30) / 30.0,
        "humid30_share": clamp(series.humid_days(30) / 18.0, 0.0, 1.0),
        "hot30_share": clamp(series.hot_days(30) / 15.0, 0.0, 1.0),
        "et0_deficit": clamp((et0_90 - rain90) / et0_90, 0.0, 1.0),
        "flood_prone": p["flood_prone"],
        "slope": p["slope"],
        "coastal": p["coastal"],
        "fire_prone": p["fire_prone"],
        "cyclone_season": seasonal_factor(anchor.month),
        "fire_detect_norm": clamp(fires_by_region / 40.0, 0.0, 1.0),
        "fault_proximity": prox,
        "catalog_density": clamp(density / 14.0, 0.0, 1.0),
        "y_pot": p["y_pot"],
        "calendar_factor": calendar_factor(p["calendar"], anchor.month),
        "landslide_gate": 1.0 if p["slope"] >= 0.3 else 0.4,
        "cyclone_gate": 1.0 if p["coastal"] >= 0.05 else 0.15,
        "rain30": rain30,
        "rain90": rain90,
        "dry30": series.dry_days(30),
        "humid30": series.humid_days(30),
        "hot30": series.hot_days(30),
    }


def compute_region_prediction(rid: str, rname: str, rname_my: str, series: DailySeries, p: dict[str, Any],
                              area_km2: float, quakes: list[dict], fires_by_region: int, anchor: date, synthetic: bool,
                              forecast: dict[str, Any] | None = None) -> dict[str, Any]:
    # -- shared EarthNet feature vector --------------------------------------
    inputs = prediction_inputs(series, p, anchor, quakes, fires_by_region)
    model_input = {key: round(float(inputs[key]), 6) for key in FEATURES}
    inference = infer_earthnet(model_input)
    scores = inference["outputs"]
    rain30_pct = inputs["rain30_pct"]
    rain90_pct = inputs["rain90_pct"]
    rain30 = inputs["rain30"]
    rain90 = inputs["rain90"]
    tmean30 = inputs["tmean30_c"]
    dry30 = inputs["dry30"]
    humid30 = inputs["humid30"]
    hot30 = inputs["hot30"]
    api_pct = inputs["api_pct"]
    sat = inputs["soil_sat"]
    temp_suit = clamp(1.0 - abs(tmean30 - 26.5) / 12.0, 0.0, 1.0)
    guard_ratio = min(1.0, sum(min(1.0, abs(value) / GUARD_TOLERANCE[key]) for key, value in inference["residual_outputs"].items()) / len(scores))

    # -- crop condition index ------------------------------------------------
    cci_factors = [
        {"key": "soil_moisture_pct", "label": "Soil moisture percentile", "weight": 0.5, "contribution": round(0.5 * api_pct, 1), "value": f"{api_pct:.0f}th %ile"},
        {"key": "rain90_pct", "label": "90-day rainfall percentile", "weight": 0.3, "contribution": round(0.3 * rain90_pct, 1), "value": f"{rain90_pct:.0f}th %ile"},
        {"key": "temp_suit", "label": "Thermal suitability", "weight": 0.2, "contribution": round(20.0 * temp_suit, 1), "value": f"{tmean30:.1f} °C"},
    ]
    cci = scores["cci"]
    cci_anomaly = cci - 50.0  # percentile components centre on the 2015–2024 median

    # -- pest & disease ------------------------------------------------------
    t_favor = clamp(1.0 - abs(tmean30 - 27.0) / 6.0, 0.0, 1.0)
    humid_norm = clamp(humid30 / 18.0, 0.0, 1.0)
    stress = clamp(1.0 - cci / 100.0, 0.0, 1.0)
    pest_factors = [
        {"key": "thermal_favor", "label": "Thermal favorability", "weight": 0.4, "contribution": round(40.0 * t_favor, 1), "value": f"{tmean30:.1f} °C"},
        {"key": "humid_days", "label": "Humid days (30 d)", "weight": 0.35, "contribution": round(35.0 * humid_norm, 1), "value": f"{humid30} d"},
        {"key": "crop_stress", "label": "Crop stress (100 − CCI)", "weight": 0.25, "contribution": round(25.0 * stress, 1), "value": f"{stress * 100:.1f}"},
    ]
    pest = scores["pest"]

    # -- yield ---------------------------------------------------------------
    y_main = scores["yield_t_ha"]
    cropland_ha = p["cropland"] * area_km2 * 100.0
    production_t = y_main * cropland_ha
    second_y = SECOND_CROP_Y_POT.get(p["second_crop"])
    if p.get("double_crop") and second_y:
        production_t += second_y * 0.85 * 0.45 * cropland_ha  # 45 % of cropland double-cropped, 85 % attainment
    yield_conf = clamp(93.0 - 0.25 * abs(cci_anomaly) - 2.0 * guard_ratio, 80.0, 95.0)

    # -- hazards -------------------------------------------------------------
    et_def = inputs["et0_deficit"]
    flood_factors = [
        {"key": "rain30_pct", "label": "30-day rainfall percentile", "weight": 0.4, "contribution": round(0.40 * rain30_pct, 1), "value": f"{rain30_pct:.0f}th %ile"},
        {"key": "flood_prone", "label": "Floodplain geography", "weight": 0.36, "contribution": round(36.0 * p["flood_prone"], 1), "value": f"{p['flood_prone'] * 100:.0f}%"},
        {"key": "soil_sat", "label": "Soil saturation (API)", "weight": 0.24, "contribution": round(24.0 * sat, 1), "value": f"{sat * 100:.0f}%"},
    ]
    drought_factors = [
        {"key": "rain90_deficit", "label": "90-day rainfall deficit", "weight": 0.5, "contribution": round(50.0 * (1.0 - rain90_pct / 100.0), 1), "value": f"{rain90:.0f} mm"},
        {"key": "dry_days", "label": "Dry days (30 d)", "weight": 0.3, "contribution": round(30.0 * dry30 / 30.0, 1), "value": f"{dry30} d"},
        {"key": "et0_deficit", "label": "ET0 water-balance deficit", "weight": 0.2, "contribution": round(20.0 * et_def, 1), "value": f"{et_def * 100:.0f}%"},
    ]
    flood = scores["flood"]
    drought = scores["drought"]
    hazard: dict[str, dict[str, Any]] = {
        "flood": {"score": round(flood, 1), "level": level_of(flood), "driver": f"30-day rainfall at the {rain30_pct:.0f}th percentile of the 2015–2024 same-season record", "factors": flood_factors},
        "drought": {"score": round(drought, 1), "level": level_of(drought), "driver": f"90-day rainfall {rain90:.0f} mm · {dry30} dry days in the last 30", "factors": drought_factors},
        "cyclone": {"score": 0.0, "level": "", "driver": "", "factors": []},
        "earthquake": {"score": 0.0, "level": "", "driver": "", "factors": []},
        "wildfire": {"score": 0.0, "level": "", "driver": "", "factors": []},
        "landslide": {"score": 0.0, "level": "", "driver": "", "factors": []},
    }

    cyc_gate = 1.0 if p["coastal"] >= 0.05 else 0.15
    cyc_season = seasonal_factor(anchor.month)
    cyc = scores["cyclone"]
    hazard["cyclone"] = {
        "score": round(cyc, 1),
        "level": level_of(cyc),
        "driver": "Bay of Bengal corridor exposure × seasonality",
        "factors": [
            {"key": "coastal", "label": "Coastal corridor exposure", "weight": round(0.70 * cyc_gate, 2), "contribution": round(70.0 * p["coastal"] * cyc_gate, 1), "value": f"{p['coastal'] * 100:.0f}%"},
            {"key": "seasonality", "label": "Bay of Bengal seasonality", "weight": round(0.30 * cyc_gate, 2), "contribution": round(30.0 * cyc_season * cyc_gate, 1), "value": f"{cyc_season * 100:.0f}%"},
        ],
    }

    # earthquake: zone proximity + catalog density around the centroid
    if "_centroid" in p:
        prox = model_input["fault_proximity"]
        dens_norm = model_input["catalog_density"]
        eq = scores["earthquake"]
        hazard["earthquake"] = {
            "score": round(eq, 1),
            "level": level_of(eq),
            "driver": "Distance to the Sagaing Fault / Rakhine interface + smoothed USGS catalog density (M ≥ 4.5 since 2000)",
            "factors": [
                {"key": "fault_proximity", "label": "Fault zone proximity", "weight": 0.55, "contribution": round(55.0 * prox, 1), "value": f"{prox * 100:.0f}%"},
                {"key": "catalog_density", "label": "USGS seismic density", "weight": 0.45, "contribution": round(45.0 * dens_norm, 1), "value": f"{dens_norm * 100:.0f}%"},
            ],
        }

    fire_detect_norm = inputs["fire_detect_norm"]
    hot_norm = clamp(hot30 / 15.0, 0, 1)
    wf = scores["wildfire"]
    if fires_by_region > 0:
        wf_factors = [
            {"key": "dry_days", "label": "Dry days (30 d)", "weight": 0.35, "contribution": round(35.0 * dry30 / 30.0, 1), "value": f"{dry30} d"},
            {"key": "fire_prone", "label": "Fire-prone land cover", "weight": 0.35, "contribution": round(35.0 * p["fire_prone"], 1), "value": f"{p['fire_prone'] * 100:.0f}%"},
            {"key": "heat_days", "label": "Hot days (30 d)", "weight": 0.15, "contribution": round(15.0 * hot_norm, 1), "value": f"{hot30} d"},
            {"key": "viirs_fires", "label": "VIIRS detections (7 d)", "weight": 0.15, "contribution": round(15.0 * fire_detect_norm, 1), "value": f"{fires_by_region}"},
        ]
        driver = f"Fire-prone land cover × {dry30} dry days · {fires_by_region} VIIRS detections (7 d)"
    else:
        wf_factors = [
            {"key": "dry_days", "label": "Dry days (30 d)", "weight": 0.4, "contribution": round(40.0 * dry30 / 30.0, 1), "value": f"{dry30} d"},
            {"key": "fire_prone", "label": "Fire-prone land cover", "weight": 0.4, "contribution": round(40.0 * p["fire_prone"], 1), "value": f"{p['fire_prone'] * 100:.0f}%"},
            {"key": "heat_days", "label": "Hot days (30 d)", "weight": 0.2, "contribution": round(20.0 * hot_norm, 1), "value": f"{hot30} d"},
        ]
        driver = f"Fire-prone land cover × {dry30} dry days in the last 30"
    hazard["wildfire"] = {"score": round(wf, 1), "level": level_of(wf), "driver": driver, "factors": wf_factors}

    ls_gate = 1.0 if p["slope"] >= 0.3 else 0.4
    ls = scores["landslide"]
    hazard["landslide"] = {
        "score": round(ls, 1),
        "level": level_of(ls),
        "driver": f"Terrain class × 30-day rainfall percentile ({rain30_pct:.0f})",
        "factors": [
            {"key": "rain30_pct", "label": "30-day rainfall percentile", "weight": round(0.60 * ls_gate, 2), "contribution": round(60.0 * (rain30_pct / 100.0) * ls_gate, 1), "value": f"{rain30_pct:.0f}th %ile"},
            {"key": "slope", "label": "Terrain slope class", "weight": round(0.40 * ls_gate, 2), "contribution": round(40.0 * p["slope"] * ls_gate, 1), "value": f"{p['slope'] * 100:.0f}%"},
        ],
    }

    # -- composite + outlook --------------------------------------------------
    top_id = max(hazard, key=lambda k: hazard[k]["score"])
    composite = hazard[top_id]["score"]

    clim = series.monthly_climatology()
    forecast_rain_16d: float | None = None
    if forecast:
        rain_arr = (forecast.get("precipitation_sum") or forecast.get("rain_mm") or [])[-16:]
        if len(rain_arr) == 16 and all(isinstance(v, (int, float)) and math.isfinite(v) and v >= 0 for v in rain_arr):
            forecast_rain_16d = round(sum(rain_arr), 1)
    outlook = []
    for k in range(1, 4):
        m_date = date(anchor.year + (anchor.month - 1 + k) // 12, (anchor.month - 1 + k) % 12 + 1, 1)
        mclim = clim.get(m_date.month, {"rain_mean": 60.0})
        rain_share = clamp(mclim["rain_mean"] / 450.0, 0.05, 1.0)
        o_flood = clamp(100.0 * (0.30 * composite / 100.0 + 0.70 * p["flood_prone"] * rain_share) + (6.0 if rain_share > 0.5 else -4.0), 0.0, 100.0)
        o_drought = clamp(100.0 * (0.35 * drought / 100.0 + 0.65 * (1.0 - rain_share)), 0.0, 100.0)
        expected_rain = round(mclim["rain_mean"], 0)
        # Preserve the unadjusted terms so location refresh can replace the
        # 16-day input without applying an anomaly twice.
        base = {"rain": mclim["rain_mean"], "flood": o_flood, "drought": o_drought}
        # Month 1: blend the real 16-day operational forecast into expected rain
        # and nudge flood/drought by the forecast rainfall anomaly.
        if k == 1 and forecast_rain_16d is not None:
            clim_16d = max(1.0, mclim["rain_mean"] * (16.0 / 30.0))
            anomaly = clamp((forecast_rain_16d - clim_16d) / clim_16d, -1.5, 1.5)
            expected_rain = round(forecast_rain_16d + mclim["rain_mean"] * ((30.0 - 16.0) / 30.0), 0)
            o_flood = clamp(o_flood + 100.0 * 0.20 * max(0.0, anomaly), 0.0, 100.0)
            o_drought = clamp(o_drought + 100.0 * 0.20 * max(0.0, -anomaly), 0.0, 100.0)
        o_cyclone = clamp(100.0 * (0.70 * p["coastal"] + 0.30 * seasonal_factor(m_date.month)), 0.0, 100.0) * (1.0 if p["coastal"] >= 0.05 else 0.15)
        o_wildfire = clamp(100.0 * (0.35 * wf / 100.0 + 0.65 * p["fire_prone"] * (1.0 - rain_share)), 0.0, 100.0)
        outlook.append(
            {
                "month": f"{m_date.year}-{m_date.month:02d}",
                "label": m_date.strftime("%b %Y"),
                "expected_rain_mm": expected_rain,
                "base": base,
                "forecast_16d_rain_mm": forecast_rain_16d if k == 1 else None,
                "flood": round(o_flood, 1),
                "drought": round(o_drought, 1),
                "cyclone": round(o_cyclone, 1),
                "wildfire": round(o_wildfire, 1),
                "earthquake": round(hazard["earthquake"]["score"], 1),
                "landslide": round(clamp(100.0 * (0.60 * rain_share * p["slope"] + 0.40 * ls / 100.0), 0.0, 100.0), 1),
            }
        )

    # -- monthly chart series -------------------------------------------------
    monthly = series.monthly_series(36)
    for row in monthly:
        m = int(row["month"].split("-")[1])
        g = calendar_factor(p["calendar"], m)
        row["ndvi_proxy"] = round(clamp(0.08 + 0.70 * (cci / 100.0) * g, 0.05, 0.95), 3)

    return {
        "id": rid,
        "name": rname,
        "name_my": rname_my,
        "area_km2": round(area_km2, 0),
        "cropland_ha": round(cropland_ha, 0),
        "dominant_crops": [p["main_crop"], p["second_crop"]],
        "model_input": model_input,
        "model_trace": {
            "id": inference["model_id"],
            "source": "earthnet+domain-guard",
            "raw_outputs": {key: round(value, 4) for key, value in inference["raw_outputs"].items()},
            "residual_outputs": {key: round(value, 4) for key, value in inference["residual_outputs"].items()},
            "guarded_outputs": inference["guarded_outputs"],
        },
        "hazard": hazard,
        "composite": {"score": round(composite, 1), "level": level_of(composite), "top": top_id},
        "crop": {
            "cci": round(cci, 1),
            "anomaly": round(cci_anomaly, 1),
            "status": "favourable" if cci >= 62 else ("normal" if cci >= 45 else "stressed"),
            "tmean30_c": round(tmean30, 1),
            "rain30_mm": round(rain30, 0),
            "rain90_mm": round(rain90, 0),
            "rain90_pct": round(rain90_pct, 0),
            "factors": cci_factors,
        },
        "yield": {
            "main_crop": p["main_crop"],
            "t_per_ha": round(y_main, 2),
            "production_t": round(production_t, 0),
            "cropland_ha": round(cropland_ha, 0),
            "confidence_pct": round(yield_conf, 0),
        },
        "pest": {"score": round(pest, 1), "level": level_of(pest), "driver": f"Thermal favorability at {tmean30:.1f} °C · {humid30} humid days (30 d)", "factors": pest_factors},
        "outlook": outlook,
        "series": monthly[-24:],
        "confidence_pct": round(clamp((92 if not synthetic else 84) - 4.0 * guard_ratio, 75.0, 95.0)),
    }


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------

def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")  # type: ignore[attr-defined]
    now_iso = datetime.now(timezone.utc).isoformat()

    # ---- inputs -------------------------------------------------------------
    regions_idx = (read_json(NATIONAL_OUT / "regions-index.json") or {}).get("regions", [])
    regions_geo = read_json(NATIONAL_OUT / "myanmar-regions.geojson") or {"features": []}
    districts_geo = read_json(NATIONAL_OUT / "myanmar-districts.geojson") or {"features": []}

    rw = read_json(CACHE / "regions_daily.json")
    dw = read_json(CACHE / "districts_daily.json")
    fc = read_json(CACHE / "forecast_daily.json")
    usgs = read_json(CACHE / "usgs_earthquakes.json") or {"events": []}
    firms = read_json(CACHE / "firms_fires.json") or {"detections": []}
    if not rw or not rw.get("series"):
        log("no region weather cache — run fetch_national.py first")
        return
    anchor = min(date.fromisoformat(s["time"][-1]) for s in rw["series"].values())
    synthetic = bool(rw.get("source", {}).get("synthetic"))
    forecast_series: dict[str, Any] = (fc or {}).get("series", {})

    quakes = usgs.get("events", [])
    fires = firms.get("detections", [])

    # fires → nearest region (simple: count detections within 220 km of centroid)
    fire_counts: dict[str, int] = {r["id"]: 0 for r in regions_idx}
    for det in fires:
        for r in regions_idx:
            lon_r, lat_r = r["label"]
            if haversine_km(det["lon"], det["lat"], lon_r, lat_r) <= 220.0:
                fire_counts[r["id"]] += 1
                break

    # ---- region predictions ---------------------------------------------------
    region_series = {rid: DailySeries(d) for rid, d in rw["series"].items()}
    region_features = {f["properties"]["id"]: f for f in regions_geo.get("features", [])}

    region_preds: list[dict[str, Any]] = []
    district_by_region: dict[str, list[str]] = {}
    for r in regions_idx:
        rid = r["id"]
        if rid not in region_series or rid not in REGIONS:
            continue
        p = dict(REGIONS[rid])
        p["_centroid"] = (r["label"][0], r["label"][1])
        area = feature_area_km2(region_features.get(rid, {})) if rid in region_features else 20000.0
        if area <= 100:
            area = 20000.0
        pred = compute_region_prediction(
            rid, r["name"], r.get("name_my", ""), region_series[rid], p, area, quakes,
            fire_counts.get(rid, 0), anchor, synthetic, forecast_series.get(rid),
        )
        region_preds.append(pred)
        district_by_region[rid] = []

    # ---- district predictions -------------------------------------------------
    district_series = {}
    if dw and dw.get("series"):
        district_series = {did: DailySeries(d) for did, d in dw["series"].items()}

    region_list = [(r["id"], r["label"][0], r["label"][1]) for r in regions_idx if r["id"] in REGIONS]
    district_preds: list[dict[str, Any]] = []
    for f in districts_geo.get("features", []):
        pr = f["properties"]
        did, dname, dlon, dlat = pr["id"], pr["name"], pr["label"][0], pr["label"][1]
        # parent region: polygon containment, else nearest centroid
        rid = None
        for rf in regions_geo.get("features", []):
            if rf["properties"].get("id") in REGIONS and point_in_feature(dlon, dlat, rf):
                rid = rf["properties"]["id"]
                break
        if rid is None:
            rid = min(region_list, key=lambda t: haversine_km(dlon, dlat, t[1], t[2]))[0]
        district_by_region.setdefault(rid, []).append(dname)

        s = district_series.get(did, region_series.get(rid))
        p = dict(REGIONS[rid])
        p["_centroid"] = (dlon, dlat)
        d_area = feature_area_km2(f)
        pred = compute_region_prediction(did, dname, "", s, p, d_area, quakes, fire_counts.get(rid, 0), anchor, synthetic, forecast_series.get(did) or forecast_series.get(rid))
        district_preds.append(
            {
                "id": did,
                "name": dname,
                "region_id": rid,
                "area_km2": pred["area_km2"],
                "cropland_ha": pred["cropland_ha"],
                "model_input": pred["model_input"],
                "model_trace": pred["model_trace"],
                "hazard": {k: v["score"] for k, v in pred["hazard"].items()},
                "hazard_levels": {k: v["level"] for k, v in pred["hazard"].items()},
                "composite": pred["composite"],
                "crop": {"cci": pred["crop"]["cci"], "anomaly": pred["crop"]["anomaly"]},
                "yield": {"t_per_ha": pred["yield"]["t_per_ha"], "production_t": pred["yield"]["production_t"]},
                "pest": pred["pest"]["score"],
                "top_factors": {
                    "hazard": pred["hazard"].get(pred["composite"]["top"], {}).get("factors", []),
                    "crop": pred["crop"].get("factors", []),
                    "pest": pred["pest"].get("factors", []),
                },
            }
        )

    # ---- national summary -------------------------------------------------------
    total_production = sum(r["yield"]["production_t"] for r in region_preds)
    mean_cci = sum(r["crop"]["cci"] for r in region_preds) / max(1, len(region_preds))
    elevated = [d for d in district_preds if d["composite"]["score"] >= 55]

    alerts = []
    for d in sorted(district_preds, key=lambda x: -x["composite"]["score"])[:10]:
        top = d["composite"]["top"]
        alerts.append(
            {
                "district_id": d["id"],
                "district": d["name"],
                "region_id": d["region_id"],
                "hazard": top,
                "score": d["composite"]["score"],
                "level": d["composite"]["level"],
                "cci": d["crop"]["cci"],
            }
        )

    hazard_rank = {h: 0.0 for h, _, _ in HAZARDS}
    for r in region_preds:
        for k, v in r["hazard"].items():
            hazard_rank[k] = max(hazard_rank.get(k, 0.0), v["score"])
    national = {
        "production_forecast_t": round(total_production, 0),
        "mean_cci": round(mean_cci, 1),
        "districts_elevated": len(elevated),
        "districts_high": len([d for d in district_preds if d["composite"]["score"] >= 75]),
        "max_hazard": max(hazard_rank, key=hazard_rank.get),
        "hazard_rank": {k: round(v, 1) for k, v in sorted(hazard_rank.items(), key=lambda kv: -kv[1])},
        "alerts": alerts,
        "regions_with_deep_dive": ["bago", "magway"],
    }

    # recent significant earthquakes (M ≥ 5.5, newest first, top 12)
    recent_eq = sorted(
        [q for q in quakes if q["mag"] and q["mag"] >= 5.5],
        key=lambda q: -q["time_ms"],
    )[:12]

    earthnet_card = read_json(PUBLIC_DATA / "earthnet.json")
    earthnet_metrics = read_json(ROOT / "ml" / "evaluation" / "earthnet_metrics.json")
    if not earthnet_card or not earthnet_metrics:
        raise RuntimeError("Train EarthNet first: services/api/.venv/Scripts/python.exe ml/train_earthnet.py")
    methods = {
        "crop": "EarthNet v1 crop-condition head, bounded to ±1 point around the domain reference: 0.5 × soil-moisture percentile + 0.3 × 90-day rainfall percentile + 20 × thermal suitability (optimum 26.5 °C), using 2015–2024 same-season ERA5 percentiles.",
        "yield": "EarthNet v1 yield head, bounded to ±0.05 t/ha around the domain reference: Y_pot × (0.30 + 0.70 × CCI/100) × (0.88 + 0.12 × thermal) × (1 − 0.22 × pest risk). Production adds the main-crop area and the documented dry-season crop area.",
        "flood": "EarthNet v1 flood head, bounded to ±1 point around the domain reference: 0.40 × 30-day rainfall percentile + 0.36 × flood-prone geography + 0.24 × soil saturation.",
        "drought": "EarthNet v1 drought head, bounded to ±1 point around the domain reference: 0.50 × rainfall deficit + 0.30 × dry-day share + 0.20 × ET0 water-balance deficit.",
        "pest": "EarthNet v1 pest head, bounded to ±1 point around the domain reference: 0.40 × thermal favorability + 0.35 × humid-day share + 0.25 × crop stress.",
        "earthquake": "EarthNet v1 seismic head, bounded to ±1 point around the domain reference: 0.55 × fault-zone proximity + 0.45 × smoothed USGS catalog density (M ≥ 4.5 since 2000, 200 km radius).",
        "wildfire": "EarthNet v1 wildfire head, bounded to ±1 point around the domain reference combining dry-day share, fire-prone land cover, heat and VIIRS detections when available.",
        "landslide": "EarthNet v1 landslide head, bounded to ±1 point around the domain reference: 0.60 × 30-day rainfall percentile + 0.40 × slope class, with an explicit terrain response factor.",
        "cyclone": "EarthNet v1 cyclone head, bounded to ±1 point around the domain reference: 0.70 × coastal corridor exposure + 0.30 × Bay of Bengal seasonality, with an explicit coastal response factor.",
        "outlook": "The three-month projection propagates EarthNet's current crop and hazard estimates through ERA5 monthly climatology. Month one blends the real 16-day forecast with 14 days of seasonal rainfall; its anomaly adjusts flood or drought by up to 30 points.",
        "ai": "SountKyi EarthNet v1 is one shared 21 → 64 → 48 → 9 multi-task neural network. The bundled TypeScript checkpoint performs crop, yield, pest and six-hazard inference locally. Domain functions supply training targets and bounded residual guards; DeepSeek supplies language, explanations and scenario proposals.",
        "validation": f"Held-out agreement with the domain reference across Chin, Mandalay and Rakhine: {earthnet_metrics['test']['score_mae']:.3f} score-point MAE and {earthnet_metrics['test']['yield_mae_t_per_ha']:.3f} t/ha yield MAE. These are model-fidelity measurements, not measured-outcome accuracy.",
        "confidence": "Confidence reflects input completeness (archive length and live detections) and agreement between EarthNet and its domain reference; every figure retains its inputs, units and method.",
    }

    predictions = {
        "generated_at": now_iso,
        "anchor_date": anchor.isoformat(),
        "synthetic_inputs": synthetic,
        "model": {
            "id": earthnet_card["model"]["id"],
            "name": earthnet_card["model"]["name"],
            "version": earthnet_card["model"]["version"],
            "checkpoint_sha256": earthnet_metrics["checkpoint_sha256"],
        },
        "methods": methods,
        "levels": LEVELS,
        "hazards": [{"id": h, "label": lbl, "label_my": lbl_my} for h, lbl, lbl_my in HAZARDS],
        "national": national,
        "regions": region_preds,
        "districts": district_preds,
    }
    write_json(NATIONAL_OUT / "predictions.json", predictions)
    log(f"predictions.json written: {len(region_preds)} regions, {len(district_preds)} districts")

    # ---- hazards context file ---------------------------------------------------
    fires_summary = {
        "count_7d": len(fires),
        "provider": firms.get("source", {}).get("provider", ""),
    }
    hazards_ctx = {
        "generated_at": now_iso,
        "earthquakes_recent": recent_eq,
        "earthquake_count_since_2000": len(quakes),
        "cyclone_history": CYCLONE_HISTORY,
        "fires": fires_summary,
    }
    write_json(NATIONAL_OUT / "hazards.json", hazards_ctx)
    log("hazards.json written")

    # ---- patch overview.json ------------------------------------------------------
    ov_path = PUBLIC_DATA / "overview.json"
    ov = read_json(ov_path)
    if ov:
        by_id = {p["id"]: p for p in region_preds}
        for row in ov.get("regions", []):
            pred = by_id.get(row["id"])
            if not pred:
                continue
            if not row.get("coverage"):
                row["coverage"] = "national"
            if not row.get("headline"):
                row["headline"] = (
                    f"Crop index {pred['crop']['cci']:.0f} · "
                    f"{pred['composite']['top']} risk {pred['composite']['level']}"
                )
        write_json(ov_path, ov)
        log("overview.json patched (national coverage + headlines)")

    # ---- patch models.json --------------------------------------------------------
    m_path = PUBLIC_DATA / "models.json"
    previous_models = read_json(m_path) or {}
    task_specs = [
        ("cci", "Crop condition", "ERA5 climate and seasonal features → crop condition 0–100", "crop", ["cci", "anomaly", "ndvi_proxy series"]),
        ("yield_t_ha", "Yield forecast", "Climate, geography and crop features → tonnes per hectare", "yield", ["t_per_ha", "production_t", "confidence_pct"]),
        ("flood", "Flood hazard", "Rainfall, saturation and geography → flood score", "flood", ["score", "level", "driver"]),
        ("drought", "Drought hazard", "Rainfall, dry days and ET0 deficit → drought score", "drought", ["score", "level", "driver"]),
        ("pest", "Pest & disease risk", "Temperature, humidity and crop stress → risk score", "pest", ["score", "level", "driver"]),
        ("earthquake", "Seismic hazard", "Fault proximity and USGS history → hazard score", "earthquake", ["score", "level", "driver"]),
        ("wildfire", "Wildfire hazard", "Fuel dryness, land cover and VIIRS → risk score", "wildfire", ["score", "level", "driver"]),
        ("landslide", "Landslide susceptibility", "Rainfall and terrain response → susceptibility", "landslide", ["score", "level", "driver"]),
        ("cyclone", "Cyclone exposure", "Coastal exposure and seasonality → exposure", "cyclone", ["score", "level", "driver"]),
    ]
    models = {
        "updated_at": now_iso,
        "earth_net": {
            **earthnet_card["model"],
            "checkpoint_sha256": earthnet_metrics["checkpoint_sha256"],
            "feature_names": earthnet_card["feature_names"],
            "feature_specs": earthnet_card["feature_specs"],
            "guard": earthnet_card["guard"],
            "split": earthnet_metrics["split"],
            "test_metrics": earthnet_metrics["test"],
            "latest_snapshot": earthnet_metrics["latest_snapshot"],
            "benchmark": earthnet_metrics["benchmark"],
            "training": earthnet_metrics["training"],
            "limitations": earthnet_metrics["limitations"],
        },
        "analyst": previous_models.get("analyst", {
            "provider": "DeepSeek via Next.js server routes",
            "default_model": "deepseek-chat",
            "fallback": "Computed EarthNet results remain available without the language provider",
        }),
        "national": {
            "id": earthnet_card["model"]["id"],
            "name": "EarthNet · shared national task heads",
            "status": "active",
            "anchor": anchor.isoformat(),
            "inputs": "Open-Meteo ERA5 archive (2015→present, 14 regions + 74 districts) · USGS catalog · VIIRS FIRMS · regional parameter set",
            "models": [
                {"id": f"earthnet-{task_id}", "name": name, "task": task, "formula": methods[method], "outputs": outputs}
                for task_id, name, task, method, outputs in task_specs
            ],
        },
    }
    write_json(m_path, models)
    log("models.json rebuilt around the single EarthNet checkpoint")

    # ---- patch datasets.json -------------------------------------------------------
    d_path = PUBLIC_DATA / "datasets.json"
    cat = read_json(d_path)
    if cat is not None:
        have = {d["id"] for d in cat.get("datasets", [])}
        new_entries = [
            {
                "id": "open-meteo-national",
                "name": "Open-Meteo ERA5 — national daily series (14 regions + 74 districts)",
                "provider": "Open-Meteo (Copernicus CDS reanalysis)",
                "source_url": "https://open-meteo.com/en/docs/historical-weather-api",
                "license": "CC-BY 4.0 (attribution required)",
                "attribution": "Contains modified Copernicus Climate Change Service information",
                "acquired_at": f"2015-01-01 → {anchor.isoformat()}",
                "retrieved_at": anchor.isoformat(),
                "resolution": "ERA5 ~25 km grid (nearest cell per centroid)",
                "data_kind": "derived",
                "coverage": "Nationwide — 14 regions, 74 districts",
                "used_in": ["overview", "hazards", "agriculture", "national models"],
                "cached": True,
                "status": "cached",
                "note": "Daily rainfall, temperature and reference ET0 anchoring the national crop, yield and hazard models.",
            },
            {
                "id": "usgs-earthquake-catalog",
                "name": "USGS earthquake catalog — Myanmar box (M ≥ 4.5 since 2000)",
                "provider": "United States Geological Survey (FDSN webservice)",
                "source_url": "https://earthquake.usgs.gov/fdsnws/event/1/",
                "license": "USGS public domain",
                "attribution": "U.S. Geological Survey Earthquake Hazards Program",
                "acquired_at": "2000-01-01 → present",
                "retrieved_at": anchor.isoformat(),
                "resolution": "Event hypocentres",
                "data_kind": "observed",
                "coverage": "Nationwide seismicity + 200 km buffer",
                "used_in": ["hazards", "national seismic model"],
                "cached": True,
                "status": "cached",
                "note": "Real catalog driving the smoothed-seismicity term of the seismic hazard model.",
            },
            {
                "id": "firms-viirs-fires",
                "name": "NASA FIRMS VIIRS active fire detections — South Asia 7-day",
                "provider": "NASA FIRMS (LANCE)",
                "source_url": "https://firms.modaps.eosdis.nasa.gov/",
                "license": "NASA open data",
                "attribution": "NASA FIRMS / LANCE / VIIRS",
                "acquired_at": f"7 days before {anchor.isoformat()}",
                "retrieved_at": anchor.isoformat(),
                "resolution": "375 m footprint",
                "data_kind": "observed",
                "coverage": "Myanmar box (91.5–102.5 °E, 9–29.5 °N)",
                "used_in": ["hazards", "national wildfire model"],
                "cached": True,
                "status": "cached",
                "note": "Live fire detections added to the wildfire risk model when available.",
            },
            {
                "id": "sountkyi-national-params",
                "name": "SountKyi regional parameter set (agriculture & hazard geography)",
                "provider": "SountKyi",
                "source_url": "scripts/data/national_params.py",
                "license": "Project original",
                "attribution": "SountKyi",
                "acquired_at": anchor.isoformat(),
                "retrieved_at": anchor.isoformat(),
                "resolution": "Per region / district",
                "data_kind": "derived",
                "coverage": "Nationwide — 14 regions",
                "used_in": ["all national models"],
                "cached": True,
                "status": "cached",
                "note": "Cropland shares, crop calendars, flood-prone fractions, slope classes, coastal exposure and fire-prone cover per region.",
            },
        ]
        for e in new_entries:
            if e["id"] not in have:
                cat.setdefault("datasets", []).append(e)
        cat["count"] = len(cat.get("datasets", []))
        write_json(d_path, cat)
        log("datasets.json patched (national sources registered)")

    # ---- public forecast file (16-day, compact, for the field dashboard) ----
    fw = read_json(CACHE / "forecast_daily.json")
    if fw and fw.get("series"):
        fc_locations: dict[str, dict[str, Any]] = {}
        for loc in fw.get("locations", []):
            s = fw["series"].get(loc["id"])
            if not s:
                continue
            fc_locations[loc["id"]] = {
                "name": loc["name"],
                "lat": loc["lat"],
                "lon": loc["lon"],
                "time": s.get("time", [])[-18:],
                "rain_mm": s.get("precipitation_sum", [])[-18:],
                "tmax_c": [round(v, 1) if v is not None else None for v in s.get("temperature_2m_max", [])[-18:]],
                "tmean_c": [round(_f(v, 25.0), 1) for v in s.get("temperature_2m_mean", [])[-18:]],
            }
        forecast_public = {
            "generated_at": now_iso,
            "anchor_date": anchor.isoformat(),
            "source": fw.get("source", {}),
            "locations": fc_locations,
        }
        write_json(NATIONAL_OUT / "forecast.json", forecast_public)
        log(f"forecast.json written ({len(fc_locations)} locations, 16-day)")
    elif (NATIONAL_OUT / "forecast.json").exists():
        log("forecast cache unavailable — keeping existing public forecast.json")
    else:
        log("forecast cache unavailable — no public forecast.json (field view falls back to climatology)")

    log("build_national complete")


if __name__ == "__main__":
    main()
