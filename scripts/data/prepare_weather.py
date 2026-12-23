"""Fetch ERA5 / ERA5-Land weather reanalysis from Open-Meteo (no API key) for the two case studies.

Outputs small daily/monthly JSON series to apps/web/public/data/weather/.
Not station observations — reanalysis at ~25 km (ERA5) / ~11 km (ERA5-Land) grid resolution.
"""
from __future__ import annotations

import json
from collections import defaultdict
from datetime import date
from pathlib import Path

import requests

from common import ATTRIBUTION, DATA_CACHE, PUBLIC_DATA, log, write_json

ARCHIVE = "https://archive-api.open-meteo.com/v1/archive"
CACHE = DATA_CACHE / "weather"
OUT = PUBLIC_DATA / "weather"

POINTS = {
    "bago": {
        "name": "Taungoo (Bago Region)",
        "lat": 18.94,
        "lon": 96.44,
        "daily_start": "2024-05-01",
        "daily_end": "2024-11-30",
        "clim_start": "2015-01-01",
        "clim_end": "2023-12-31",
        "soil_start": "2024-05-01",
    },
    "magway": {
        "name": "Magway",
        "lat": 20.15,
        "lon": 94.93,
        "daily_start": "2024-01-01",
        "daily_end": "2026-12-10",
        "clim_start": "2015-01-01",
        "clim_end": "2023-12-31",
        "soil_start": "2024-01-01",
    },
}


def get_json(url: str, params: dict, cache_name: str) -> dict:
    CACHE.mkdir(parents=True, exist_ok=True)
    fp = CACHE / cache_name
    if fp.exists() and fp.stat().st_size > 100:
        return json.loads(fp.read_text())
    r = requests.get(url, params=params, timeout=120)
    r.raise_for_status()
    fp.write_text(r.text)
    return r.json()


def fetch_daily(lat: float, lon: float, start: str, end: str, cache_name: str) -> dict:
    return get_json(
        ARCHIVE,
        {
            "latitude": lat,
            "longitude": lon,
            "start_date": start,
            "end_date": end,
            "daily": "precipitation_sum,et0_fao_evapotranspiration",
            "timezone": "Asia/Yangon",
        },
        cache_name,
    )


def fetch_soil_daily(lat: float, lon: float, start: str, end: str, cache_name: str) -> dict[str, dict[str, float | None]]:
    data = get_json(
        ARCHIVE,
        {
            "latitude": lat,
            "longitude": lon,
            "start_date": start,
            "end_date": end,
            "hourly": "soil_moisture_0_to_7cm,soil_moisture_7_to_28cm",
            "timezone": "Asia/Yangon",
        },
        cache_name,
    )
    hourly = data.get("hourly", {})
    acc: dict[str, dict[str, list[float]]] = defaultdict(lambda: {"a": [], "b": []})
    for t, a, b in zip(hourly.get("time", []), hourly.get("soil_moisture_0_to_7cm", []), hourly.get("soil_moisture_7_to_28cm", [])):
        day = t[:10]
        if a is not None:
            acc[day]["a"].append(a)
        if b is not None:
            acc[day]["b"].append(b)
    out: dict[str, dict[str, float | None]] = {}
    for day, v in acc.items():
        out[day] = {
            "sm_0_7": round(sum(v["a"]) / len(v["a"]), 4) if v["a"] else None,
            "sm_7_28": round(sum(v["b"]) / len(v["b"]), 4) if v["b"] else None,
        }
    return out


def monthly_from_daily(days: list[dict]) -> list[dict]:
    acc: dict[str, dict[str, list[float]]] = defaultdict(lambda: {"p": [], "e": [], "s": []})
    for d in days:
        m = d["date"][:7]
        acc[m]["p"].append(d["precip_mm"] or 0.0)
        if d.get("et0_mm") is not None:
            acc[m]["e"].append(d["et0_mm"])
        if d.get("sm_0_7") is not None:
            acc[m]["s"].append(d["sm_0_7"])
    out = []
    for m in sorted(acc):
        v = acc[m]
        out.append(
            {
                "month": m,
                "precip_mm": round(sum(v["p"]), 1),
                "et0_mm": round(sum(v["e"]), 1) if v["e"] else None,
                "sm_0_7": round(sum(v["s"]) / len(v["s"]), 4) if v["s"] else None,
            }
        )
    return out


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    retrieved = date.today().isoformat()
    for key, cfg in POINTS.items():
        log(f"weather: {key} ({cfg['name']})")
        daily_resp = fetch_daily(cfg["lat"], cfg["lon"], cfg["daily_start"], cfg["daily_end"], f"{key}_daily.json")
        d = daily_resp["daily"]
        days = []
        for i, day in enumerate(d["time"]):
            days.append(
                {
                    "date": day,
                    "precip_mm": round(float(d["precipitation_sum"][i]), 2) if d["precipitation_sum"][i] is not None else None,
                    "et0_mm": round(float(d["et0_fao_evapotranspiration"][i]), 2) if d["et0_fao_evapotranspiration"][i] is not None else None,
                }
            )
        soil = fetch_soil_daily(cfg["lat"], cfg["lon"], cfg["soil_start"], cfg["daily_end"], f"{key}_soil.json")
        for d0 in days:
            s = soil.get(d0["date"], {})
            d0["sm_0_7"] = s.get("sm_0_7")
            d0["sm_7_28"] = s.get("sm_7_28")

        # climatology (2015–2023): mean monthly total per calendar month, from daily sums
        clim_resp = fetch_daily(cfg["lat"], cfg["lon"], cfg["clim_start"], cfg["clim_end"], f"{key}_clim.json")
        cd = clim_resp["daily"]
        month_totals: dict[str, dict[str, float]] = defaultdict(lambda: defaultdict(float))
        for t, p in zip(cd["time"], cd["precipitation_sum"]):
            if p is None:
                continue
            month_totals[t[:4]][t[5:7]] += float(p)
        clim_cal: dict[str, float] = {}
        for mm in [f"{i:02d}" for i in range(1, 13)]:
            vals = [month_totals[y][mm] for y in sorted(month_totals) if month_totals[y][mm] > 0]
            clim_cal[mm] = round(sum(vals) / len(vals), 1) if vals else 0.0

        monthly = monthly_from_daily(days)
        for m in monthly:
            mm = m["month"][5:7]
            clim = clim_cal.get(mm, 0.0)
            m["clim_mm"] = clim
            m["anomaly_pct"] = round((m["precip_mm"] - clim) / clim * 100, 1) if clim > 0 else None

        out = {
            "id": f"open-meteo-{key}",
            "case_region": key,
            "name": f"{cfg['name']} — ERA5 / ERA5-Land daily series",
            "point": {"lat": cfg["lat"], "lon": cfg["lon"]},
            "grid_point": {
                "lat": daily_resp.get("latitude"),
                "lon": daily_resp.get("longitude"),
                "elevation_m": daily_resp.get("elevation"),
                "timezone": daily_resp.get("timezone"),
            },
            "source": {
                "provider": "Open-Meteo archive API (ERA5 / ERA5-Land reanalysis)",
                "source_url": "https://open-meteo.com/en/docs/historical-weather-api",
                "license": "CC BY 4.0 (Open-Meteo); reanalysis © Copernicus Climate Change Service / ECMWF",
                "attribution": ATTRIBUTION["openmeteo"],
                "retrieved_at": retrieved,
                "data_kind": "derived",
                "resolution_note": "ERA5 ~25 km (precipitation, ET0) and ERA5-Land ~11 km (soil moisture) reanalysis, nearest grid cell; not station observations.",
            },
            "daily_start": days[0]["date"] if days else None,
            "daily_end": days[-1]["date"] if days else None,
            "daily": days,
            "monthly": monthly,
            "monthly_climatology_2015_2023": clim_cal,
            "units": {"precip_mm": "mm/day", "et0_mm": "mm/day", "sm_0_7": "m³/m³", "sm_7_28": "m³/m³"},
        }
        write_json(OUT / f"{key}-daily.json", out)
        log(f"  wrote {key}-daily.json: {len(days)} days, {len(monthly)} months, clim keys {list(clim_cal)[:3]}…")


if __name__ == "__main__":
    main()
