"""Fetch the national input layer for the SountKyi prediction models.

  1. Open-Meteo ERA5 daily archive (2015→present) for the 14 region centroids.
  2. Open-Meteo ERA5 daily archive (last ~26 months) for the 74 district centroids.
  3. Open-Meteo 16-day forecast for every region and district.
  4. USGS earthquake catalog (M ≥ 4.5, 2000→present) for the Myanmar box.
  5. NASA FIRMS VIIRS active-fire detections (public South Asia CSV) — optional.

Everything is cached under data/cache/national/. If a live fetch fails the
existing cache is kept; if no cache exists at all the weather series are
synthesized from a deterministic monsoon climatology so the national build
always succeeds offline (the cache records `"synthetic": true`).
"""
from __future__ import annotations

import csv
import io
import random
import sys
import time
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any

from common import DATA_CACHE, log, read_json, requests, write_json
from national_params import REGIONS

CACHE = DATA_CACHE / "national"
CACHE.mkdir(parents=True, exist_ok=True)

PUBLIC_DATA = Path(__file__).resolve().parents[2] / "apps" / "web" / "public" / "data"
ARCHIVE_URL = "https://archive-api.open-meteo.com/v1/archive"
FORECAST_URL = "https://api.open-meteo.com/v1/forecast"
DAILY_VARS = "precipitation_sum,temperature_2m_max,temperature_2m_mean,et0_fao_evapotranspiration"
FORECAST_VARS = "precipitation_sum,temperature_2m_max,temperature_2m_mean"
USGS_URL = (
    "https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson"
    "&starttime=2000-01-01T00:00:00&minlatitude=9&maxlatitude=29.5"
    "&minlongitude=91.5&maxlongitude=102.5&minmagnitude=4.5&orderby=time-asc&limit=20000"
)
FIRMS_URLS = [
    "https://firms.modaps.eosdis.nasa.gov/data/active_fire/south_asia/csv/suomi_npp_viirs_c2_south_asia_7d.csv",
    "https://firms.modaps.eosdis.nasa.gov/data/active_fire/south_asia/csv/modis_c2_south_asia_7d.csv",
]


# ---------------------------------------------------------------------------
# Locations
# ---------------------------------------------------------------------------

def load_regions() -> list[dict[str, Any]]:
    idx = read_json(PUBLIC_DATA / "national" / "regions-index.json") or {}
    out = []
    for r in idx.get("regions", []):
        if r["id"] in REGIONS:
            out.append({"id": r["id"], "name": r["name"], "lat": r["label"][1], "lon": r["label"][0]})
    return out


def load_districts() -> list[dict[str, Any]]:
    g = read_json(PUBLIC_DATA / "national" / "myanmar-districts.geojson") or {}
    out = []
    for f in g.get("features", []):
        p = f["properties"]
        out.append({"id": p["id"], "name": p["name"], "lat": p["label"][1], "lon": p["label"][0]})
    return out


# ---------------------------------------------------------------------------
# Open-Meteo fetch (batched)
# ---------------------------------------------------------------------------

def fetch_open_meteo(url: str, locs: list[dict[str, Any]], start: str, end: str, daily: str, batch: int = 8, extra: dict[str, Any] | None = None) -> dict[str, dict] | None:
    """Fetch daily series for many locations. Returns {location_id: series} or None on failure."""
    series: dict[str, dict] = {}
    for i in range(0, len(locs), batch):
        chunk = locs[i : i + batch]
        params = {
            "latitude": ",".join(f"{c['lat']:.4f}" for c in chunk),
            "longitude": ",".join(f"{c['lon']:.4f}" for c in chunk),
            "start_date": start,
            "end_date": end,
            "daily": daily,
            "timezone": "UTC",
        }
        if extra:
            params.pop("start_date", None)
            params.pop("end_date", None)
            params.update(extra)
        for attempt in range(3):
            try:
                resp = requests.get(url, params=params, timeout=120)
                resp.raise_for_status()
                data = resp.json()
                if not isinstance(data, list):
                    data = [data]
                for c, d in zip(chunk, data):
                    series[c["id"]] = d["daily"]
                log(f"  open-meteo {i + 1}-{i + len(chunk)} / {len(locs)} ok")
                break
            except Exception as e:  # noqa: BLE001
                log(f"  open-meteo batch {i} attempt {attempt + 1} failed: {e}")
                time.sleep(2.0)
        else:
            return None
    return series


# ---------------------------------------------------------------------------
# Deterministic synthetic monsoon climatology (offline fallback)
# ---------------------------------------------------------------------------

def synthetic_series(loc: dict[str, Any], start: date, end: date) -> dict[str, list]:
    """Deterministic daily rainfall/temperature/ET0 built from a seeded monsoon model."""
    rng = random.Random(f"sk-{loc['lat']:.2f}-{loc['lon']:.2f}")
    lat, lon = loc["lat"], loc["lon"]
    dry_zone = 18.5 <= lat <= 22.5 and 94.0 <= lon <= 96.5
    coastal = lon < 94.8 or lat < 17.0
    amp = 240.0 if dry_zone else (520.0 if coastal else 380.0)  # monsoon peak, mm/month
    base = 14.0 if dry_zone else 30.0  # dry-season floor, mm/month
    t_base = 29.5 - 0.42 * (lat - 17.0) - (1.5 if dry_zone else 0.0)
    days, rain, tmax, tmean, et0 = [], [], [], [], []
    d = start
    while d <= end:
        m = d.month + (d.day - 1) / 30.0
        monsoon = (m - 7.3) / 2.7
        monthly_rain = base + amp * pow(2.718, -(monsoon * monsoon))
        monthly_rain *= 1.0 + 0.25 * rng.uniform(-1.0, 1.0)
        wet = max(3, int(4 + 12 * pow(2.718, -(monsoon * monsoon))))
        wet_days = rng.sample(range(30), min(wet, 29))
        day_rain = 0.0
        if d.day in wet_days:
            day_rain = monthly_rain / len(wet_days) * rng.uniform(0.4, 1.6)
        t_seasonal = 3.4 * ((m - 4.1) / 3.05)  # Apr hottest, Dec/Jan coolest
        if m <= 4.2:
            tm = t_base + 3.4 * (1 - abs(m - 4.2) / 3.0)
        else:
            tm = t_base - 3.4 * ((m - 4.2) / 7.8)
        tm += rng.uniform(-1.2, 1.2)
        days.append(d.isoformat())
        rain.append(round(day_rain, 1))
        tmax.append(round(tm + 6.5 + rng.uniform(-1.5, 1.5), 1))
        tmean.append(round(tm + rng.uniform(-0.8, 0.8), 1))
        et0.append(round(4.3 + 1.6 * (tm - 27.0) / 8.0 + rng.uniform(-0.4, 0.4), 2))
        d += timedelta(days=1)
    return {
        "time": days,
        "precipitation_sum": rain,
        "temperature_2m_max": tmax,
        "temperature_2m_mean": tmean,
        "et0_fao_evapotranspiration": et0,
    }


def write_weather_cache(path: Path, locs: list[dict[str, Any]], series: dict[str, dict], synthetic: bool, start: str, end: str) -> None:
    payload = {
        "source": {
            "provider": "SountKyi synthetic monsoon climatology (deterministic)" if synthetic else "Open-Meteo ERA5 reanalysis",
            "url": "" if synthetic else ARCHIVE_URL,
            "retrieved_at": datetime.now(timezone.utc).isoformat(),
            "synthetic": synthetic,
        },
        "daily_start": start,
        "daily_end": end,
        "locations": locs,
        "series": series,
    }
    write_json(path, payload)


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------

def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")  # type: ignore[attr-defined]
    today = date.today()
    regions = load_regions()
    districts = load_districts()
    log(f"national fetch: {len(regions)} regions, {len(districts)} districts, anchor {today}")

    # ---- 1. region archive (2015 → today) ----
    start = "2015-01-01"
    end = today.isoformat()
    p = CACHE / "regions_daily.json"
    series = fetch_open_meteo(ARCHIVE_URL, regions, start, end, DAILY_VARS)
    if series is not None and len(series) == len(regions):
        write_weather_cache(p, regions, series, False, start, end)
        log(f"regions archive cached ({len(series)} × {len(next(iter(series.values()))['time'])} days)")
    elif p.exists():
        log("regions archive fetch failed — keeping existing cache")
    else:
        log("regions archive fetch failed — synthesizing offline climatology")
        series = {r["id"]: synthetic_series(r, date(2015, 1, 1), today) for r in regions}
        write_weather_cache(p, regions, series, True, start, end)

    # ---- 2. district archive (last 26 months) ----
    dstart = (today - timedelta(days=26 * 31)).isoformat()
    p = CACHE / "districts_daily.json"
    series = fetch_open_meteo(ARCHIVE_URL, districts, dstart, end, DAILY_VARS)
    if series is not None and len(series) == len(districts):
        write_weather_cache(p, districts, series, False, dstart, end)
        log(f"districts archive cached ({len(series)} locations)")
    elif p.exists():
        log("districts archive fetch failed — keeping existing cache")
    else:
        log("districts archive fetch failed — synthesizing offline climatology")
        series = {d["id"]: synthetic_series(d, today - timedelta(days=26 * 31), today) for d in districts}
        write_weather_cache(p, districts, series, True, dstart, end)

    # ---- 3. 16-day forecast for all locations ----
    p = CACHE / "forecast_daily.json"
    all_locs = regions + districts
    series = fetch_open_meteo(FORECAST_URL, all_locs, "", "", FORECAST_VARS, extra={"past_days": 2, "forecast_days": 16})
    if series is not None:
        payload = {
            "source": {
                "provider": "Open-Meteo forecast (GFS/ECMWF blend)",
                "url": FORECAST_URL,
                "retrieved_at": datetime.now(timezone.utc).isoformat(),
                "synthetic": False,
            },
            "locations": all_locs,
            "series": series,
        }
        write_json(p, payload)
        log(f"forecast cached ({len(series)} locations)")
    elif p.exists():
        log("forecast fetch failed — keeping existing cache")
    else:
        log("forecast fetch failed — no cache; outlooks fall back to climatology")

    # ---- 4. USGS earthquake catalog ----
    p = CACHE / "usgs_earthquakes.json"
    try:
        resp = requests.get(USGS_URL, timeout=120)
        resp.raise_for_status()
        data = resp.json()
        events = [
            {
                "id": f["id"],
                "mag": f["properties"]["mag"],
                "place": f["properties"]["place"],
                "time_ms": f["properties"]["time"],
                "lon": f["geometry"]["coordinates"][0],
                "lat": f["geometry"]["coordinates"][1],
                "depth_km": f["geometry"]["coordinates"][2],
                "tsunami": bool(f["properties"]["tsunami"]),
            }
            for f in data.get("features", [])
        ]
        payload = {
            "source": {"provider": "USGS earthquake catalog (FDSN)", "url": USGS_URL, "retrieved_at": datetime.now(timezone.utc).isoformat()},
            "events": events,
        }
        write_json(p, payload)
        log(f"USGS catalog cached ({len(events)} events M≥4.5 since 2000)")
    except Exception as e:  # noqa: BLE001
        if p.exists():
            log(f"USGS fetch failed ({e}) — keeping existing cache")
        else:
            log(f"USGS fetch failed ({e}) — seismicity falls back to the zone model")

    # ---- 5. FIRMS active fires (optional) ----
    p = CACHE / "firms_fires.json"
    got = False
    for url in FIRMS_URLS:
        try:
            resp = requests.get(url, timeout=60)
            resp.raise_for_status()
            text = resp.text
            if not text.lower().startswith("latitude"):
                continue
            rows = list(csv.DictReader(io.StringIO(text)))
            detections = []
            for r in rows:
                try:
                    lon, lat = float(r["longitude"]), float(r["latitude"])
                except (KeyError, ValueError):
                    continue
                if 9.0 <= lat <= 29.0 and 91.5 <= lon <= 102.0:
                    detections.append(
                        {
                            "lon": lon,
                            "lat": lat,
                            "acq_date": r.get("acq_date", ""),
                            "confidence": r.get("confidence", ""),
                            "bright_ti_k": float(r["bright_ti4"] or 0) if r.get("bright_ti4") else None,
                        }
                    )
            payload = {
                "source": {"provider": "NASA FIRMS VIIRS/MODIS active fire detections (South Asia 7-day)", "url": url, "retrieved_at": datetime.now(timezone.utc).isoformat()},
                "detections": detections,
            }
            write_json(p, payload)
            log(f"FIRMS detections cached ({len(detections)} in Myanmar box)")
            got = True
            break
        except Exception as e:  # noqa: BLE001
            log(f"FIRMS attempt failed ({url}): {e}")
    if not got and not p.exists():
        write_json(p, {"source": {"provider": "none — fire risk from weather + land-cover model", "retrieved_at": datetime.now(timezone.utc).isoformat()}, "detections": []})
        log("FIRMS unavailable — fire risk will run without recent detections")

    log("national fetch complete")


if __name__ == "__main__":
    main()
