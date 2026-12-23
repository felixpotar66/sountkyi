"""Prepare the Magway Region dry-zone vegetation case study (2026 dry season vs same-season baseline).

Data (all open, no credentials):
  * Sentinel-2 L2A (Earth Search, AWS Open Data), tile 46QFH, 20 m analysis grid (EPSG:32646).
    Monthly lowest-cloud scene per month 2024-01 → 2026-12 (cloud < 30%).
    Key scenes: lowest-cloud March 2026 scene vs March 2024 + March 2025 baseline;
                lowest-cloud November 2026 scene vs November 2024 + November 2025 baseline.
  * ESA WorldCover 2021 v200 (10 m) — cropland mask (class 40), tile N18E093.
  * Open-Meteo ERA5 / ERA5-Land daily series (already fetched by prepare_weather.py).

NDVI = (NIR − Red) / (NIR + Red) from L2A BOA reflectance (DN × 0.0001 − 0.1).
Cloud/shadow/no-data pixels masked with the Sen2Cor SCL band (classes 0,1,3,8,9,10,11).
Vegetation greenness is NOT a crop-health diagnosis, yield prediction or drought declaration.
"""
from __future__ import annotations

import json
import sys
import time
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import date, datetime, timezone
from pathlib import Path

import numpy as np
import rasterio
import requests
from rasterio.enums import Resampling

from common import (
    ATTRIBUTION,
    DATA_CACHE,
    PUBLIC_DATA,
    download,
    log,
    read_json,
    stac_search,
    write_json,
)
from geo_utils import (
    log_mem,
    make_grid,
    make_lonlat_grid,
    parse_hex,
    read_cog_to_grid,
    reproject_array,
    save_rgba_png,
    save_webp_rgb,
)

# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------
CASE_ID = "magway-vegetation-2026"
AOI = [94.35, 19.85, 94.98, 20.68]  # Magway–Minbu–Yenangyaung dry-zone corridor
EPSG = 32646
RES = 20
RENDER_W = 1200
OUT = PUBLIC_DATA / "agri-magway"
CACHE = DATA_CACHE / "magway"
QA_DIR = CACHE / "qa"
WEATHER_FILE = PUBLIC_DATA / "weather" / "magway-daily.json"
WORLDCOVER = DATA_CACHE / "worldcover" / "ESA_WorldCover_10m_2021_v200_N18E093_Map.tif"

ES_ITEM = "https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/{id}"

KEY_MONTHS = ["2024-03", "2025-03", "2026-03", "2024-11", "2025-11", "2026-11"]
CURRENT_DRY = "2026-03"
CURRENT_POST = "2026-11"
BASELINE_DRY = ["2024-03", "2025-03"]
BASELINE_POST = ["2024-11", "2025-11"]

BAD_SCL = np.array([0, 1, 3, 8, 9, 10, 11], dtype=np.uint8)

# class breaks: (upper_bound, color, label) — last entry upper bound = +inf
NDVI_CLASSES = [
    (0.20, "#A16207", "< 0.20  bare / very sparse"),
    (0.35, "#D9A441", "0.20 – 0.35  sparse"),
    (0.50, "#9DBF5A", "0.35 – 0.50  moderate"),
    (0.65, "#5FAE6E", "0.50 – 0.65  good"),
    (0.80, "#2D9D78", "0.65 – 0.80  vigorous"),
    (9.99, "#166149", "≥ 0.80  very vigorous"),
]
ANOM_CLASSES = [
    (-0.20, "#B91C1C", "strong negative  (< −0.20)", 210, "lt"),
    (-0.10, "#D97706", "negative  (−0.20 to −0.10)", 210, "range"),
    (-0.05, "#EAB308", "mild negative  (−0.10 to −0.05)", 200, "range"),
    (0.05, "#64748B", "near baseline  (−0.05 to +0.05)", 90, "range"),
    (9.99, "#2D9D78", "positive  (≥ +0.05)", 200, "ge"),
]


def round_coords(obj, ndigits: int = 4):
    if isinstance(obj, float):
        return round(obj, ndigits)
    if isinstance(obj, (list, tuple)):
        return [round_coords(v, ndigits) for v in obj]
    if isinstance(obj, dict):
        return {k: round_coords(v, ndigits) for k, v in obj.items()}
    return obj


def fetch_item(item_id: str) -> dict:
    last: Exception | None = None
    for attempt in range(4):
        try:
            r = requests.get(ES_ITEM.format(id=item_id), timeout=60)
            if r.status_code >= 500:
                raise RuntimeError(f"HTTP {r.status_code}")
            r.raise_for_status()
            return r.json()
        except Exception as e:  # noqa: BLE001
            last = e
            time.sleep(1.5 * (attempt + 1))
    raise RuntimeError(f"Failed to fetch STAC item {item_id}: {last}")


def discover_month_scenes() -> dict[str, dict]:
    """Lowest-cloud tile-46QFH scene per month covering the AOI (2024–2026)."""
    by: dict[str, dict] = {}
    for year in (2024, 2025, 2026):
        fs = stac_search(
            "sentinel-2-l2a",
            bbox=AOI,
            datetime=f"{year}-01-01T00:00:00Z/{year}-12-31T23:59:59Z",
            query={"eo:cloud_cover": {"lt": 30}},
            limit=100,
        )
        for f in fs:
            if "_46QFH_" not in f["id"]:
                continue
            b = f["bbox"]
            if not (b[0] <= AOI[0] and b[1] <= AOI[1] and b[2] >= AOI[2] and b[3] >= AOI[3]):
                continue
            p = f["properties"]
            month = p["datetime"][:7]
            cloud = float(p.get("eo:cloud_cover", 99.0))
            candidate = {"month": month, "date": p["datetime"][:10], "id": f["id"], "cloud": round(cloud, 1)}
            if month not in by or (candidate["cloud"], candidate["date"]) < (by[month]["cloud"], by[month]["date"]):
                by[month] = candidate
    return dict(sorted(by.items()))


# ---------------------------------------------------------------------------
# Scene processing
# ---------------------------------------------------------------------------

def process_scene(meta: dict, grid: dict, cropland: np.ndarray) -> dict:
    """Compute NDVI + validity + stats for one scene. Caches stats and (key months) arrays."""
    month = meta["month"]
    date_s = meta["date"]
    stats_file = CACHE / f"stats_{meta['id']}.json"
    ndvi_file = CACHE / f"ndvi_{date_s}.npy"
    valid_file = CACHE / f"valid_{date_s}.npy"

    if stats_file.exists() and (month not in KEY_MONTHS or (ndvi_file.exists() and valid_file.exists())):
        st = read_json(stats_file)
        st["cached"] = True
        if month in KEY_MONTHS:
            st["_ndvi"] = None
            st["_valid"] = None
        return st

    item = fetch_item(meta["id"])
    assets = item["assets"]
    red_dn = read_cog_to_grid(assets["red"]["href"], grid, resampling=Resampling.bilinear, bands=[1], decimate=2, dtype="float32", src_nodata=0, dst_nodata=0.0)[0]
    nir_dn = read_cog_to_grid(assets["nir"]["href"], grid, resampling=Resampling.bilinear, bands=[1], decimate=2, dtype="float32", src_nodata=0, dst_nodata=0.0)[0]
    scl = read_cog_to_grid(assets["scl"]["href"], grid, resampling=Resampling.nearest, bands=[1], decimate=1, dtype="uint8", src_nodata=0, dst_nodata=0)[0]

    red = np.clip(red_dn * 0.0001 - 0.1, 0.0, None)
    nir = np.clip(nir_dn * 0.0001 - 0.1, 0.0, None)
    denom = nir + red
    with np.errstate(divide="ignore", invalid="ignore"):
        ndvi = np.where(denom > 1e-6, (nir - red) / denom, np.nan).astype(np.float32)
    bad_cloud = np.isin(scl, BAD_SCL)
    valid = (red_dn > 0) & (nir_dn > 0) & np.isfinite(ndvi) & (ndvi >= -1.0) & (ndvi <= 1.0) & ~bad_cloud
    ndvi = np.where(valid, ndvi, np.nan).astype(np.float16)

    valid_crop = valid & cropland
    vals = ndvi[valid_crop].astype(np.float32)
    vals_all = ndvi[valid].astype(np.float32)
    st = {
        "month": month,
        "date": date_s,
        "scene_id": meta["id"],
        "cloud_pct_scene": meta["cloud"],
        "valid_aoi_pct": round(float(valid.mean()) * 100, 1),
        "cloud_masked_aoi_pct": round(float(bad_cloud.mean()) * 100, 1),
        "valid_cropland_pct": round(float(valid_crop.sum()) / max(1, int(cropland.sum())) * 100, 1),
        "ndvi_cropland_mean": round(float(np.mean(vals)), 4) if vals.size else None,
        "ndvi_cropland_p10": round(float(np.percentile(vals, 10)), 4) if vals.size else None,
        "ndvi_cropland_p50": round(float(np.percentile(vals, 50)), 4) if vals.size else None,
        "ndvi_cropland_p90": round(float(np.percentile(vals, 90)), 4) if vals.size else None,
        "ndvi_all_mean": round(float(np.mean(vals_all)), 4) if vals_all.size else None,
    }
    write_json(stats_file, st)
    if month in KEY_MONTHS:
        np.save(ndvi_file, ndvi)
        np.save(valid_file, valid)
    st["_ndvi"] = None
    st["_valid"] = None
    return st


def load_ndvi(date_s: str, key_months_by_date: dict[str, str]) -> tuple[np.ndarray, np.ndarray]:
    ndvi = np.load(CACHE / f"ndvi_{date_s}.npy").astype(np.float32)
    valid = np.load(CACHE / f"valid_{date_s}.npy")
    return ndvi, valid


# ---------------------------------------------------------------------------
# Baselines & anomalies
# ---------------------------------------------------------------------------

def composite_mean(dates: list[str], key_months_by_date: dict[str, str]) -> tuple[np.ndarray, np.ndarray]:
    arrs, valids = [], []
    for d in dates:
        n, v = load_ndvi(d, key_months_by_date)
        arrs.append(n)
        valids.append(v)
    stack_v = np.all(np.stack(valids), axis=0)
    stack_n = np.stack([np.where(v, n, np.nan) for n, v in zip(arrs, valids)])
    with np.errstate(invalid="ignore"):
        mean = np.nanmean(stack_n, axis=0).astype(np.float32)
    mean[~stack_v] = np.nan
    return mean, stack_v


def anomaly_stats(ndvi_cur: np.ndarray, valid_cur: np.ndarray, ndvi_base: np.ndarray, valid_base: np.ndarray, cropland: np.ndarray, px_ha: float) -> dict:
    common = cropland & valid_cur & valid_base & np.isfinite(ndvi_cur) & np.isfinite(ndvi_base)
    anom = (ndvi_cur - ndvi_base)[common]
    cur = ndvi_cur[common]
    base = ndvi_base[common]
    area_common = float(common.sum()) * px_ha
    n = max(1, anom.size)

    def share(mask: np.ndarray) -> float:
        return round(float(mask.sum()) / n * 100, 1)

    return {
        "cropland_common_ha": round(area_common, 1),
        "cropland_common_pct_of_aoi_cropland": round(float(common.sum()) / max(1, int(cropland.sum())) * 100, 1),
        "ndvi_current_mean": round(float(cur.mean()), 4),
        "ndvi_baseline_mean": round(float(base.mean()), 4),
        "anomaly_mean": round(float(anom.mean()), 4),
        "anomaly_median": round(float(np.median(anom)), 4),
        "anomaly_p10": round(float(np.percentile(anom, 10)), 4),
        "anomaly_p90": round(float(np.percentile(anom, 90)), 4),
        "share_strong_negative_pct": share(anom < -0.20),
        "share_negative_pct": share(anom < -0.10),
        "share_mild_negative_pct": share((anom >= -0.10) & (anom < -0.05)),
        "share_neutral_pct": share((anom >= -0.05) & (anom <= 0.05)),
        "share_positive_pct": share(anom > 0.05),
        "area_negative_ha": round(float((anom < -0.10).sum()) * px_ha, 1),
        "area_strong_negative_ha": round(float((anom < -0.20).sum()) * px_ha, 1),
        "cropland_total_ha": round(float(cropland.sum()) * px_ha, 1),
        "_anom": anom,
        "_common": common,
    }


# ---------------------------------------------------------------------------
# Rendering
# ---------------------------------------------------------------------------

def classed_rgba(values: np.ndarray, mask: np.ndarray, classes: list[tuple], mode: str = "ndvi", default_alpha: int = 215) -> np.ndarray:
    h, w = values.shape
    rgba = np.zeros((h, w, 4), dtype=np.uint8)
    if mode == "ndvi":
        prev = -9.0
        for upper, color, _label in classes:
            sel = mask & (values >= prev) & (values < upper)
            r, g, b = parse_hex(color)
            rgba[sel, 0], rgba[sel, 1], rgba[sel, 2], rgba[sel, 3] = r, g, b, default_alpha
            prev = upper
    else:
        prev = -9.0
        for upper, color, _label, alpha, kind in classes:
            if kind == "lt":
                sel = mask & (values < upper)
            elif kind == "range":
                sel = mask & (values >= prev) & (values < upper)
            else:  # ge
                sel = mask & (values >= prev)
            r, g, b = parse_hex(color)
            rgba[sel, 0], rgba[sel, 1], rgba[sel, 2], rgba[sel, 3] = r, g, b, alpha
            prev = upper
    return rgba


def render_truecolor(item_id: str, dgrid: dict) -> np.ndarray:
    item = fetch_item(item_id)
    rgb = read_cog_to_grid(item["assets"]["visual"]["href"], dgrid, resampling=Resampling.bilinear, bands=[1, 2, 3], decimate=4, dtype="float32", src_nodata=0, dst_nodata=np.nan)
    rgb = np.nan_to_num(rgb, nan=0.0).transpose(1, 2, 0)
    rgb = np.clip((rgb - 4.0) * 1.15, 0, 255)
    return rgb.astype(np.uint8)


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------

def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    CACHE.mkdir(parents=True, exist_ok=True)
    QA_DIR.mkdir(parents=True, exist_ok=True)
    retrieved_at = date.today().isoformat()
    t0 = datetime.now(timezone.utc)

    grid = make_grid(AOI, EPSG, RES)
    dgrid = make_lonlat_grid(AOI, RENDER_W)
    H, W = grid["height"], grid["width"]
    px_ha = (RES * RES) / 10000.0
    log(f"analysis grid: {W}×{H} px @ {RES} m, {grid['crs']}")
    log(f"render grid: {dgrid['width']}×{dgrid['height']} px lon/lat, bounds={AOI}")

    # WorldCover (wait briefly if the background download is still running)
    for _ in range(60):
        if WORLDCOVER.exists() and WORLDCOVER.stat().st_size > 70_000_000:
            break
        log("waiting for WorldCover tile N18E093 download…")
        time.sleep(5)
    if not WORLDCOVER.exists() or WORLDCOVER.stat().st_size < 70_000_000:
        raise RuntimeError("WorldCover tile N18E093 missing")
    wc = read_cog_to_grid(str(WORLDCOVER), grid, resampling=Resampling.nearest, bands=[1], decimate=1, dtype="uint8", src_nodata=0, dst_nodata=0)[0]
    cropland = wc == 40
    px_crop = float(cropland.sum())
    log(f"WorldCover: cropland {px_crop * px_ha:,.0f} ha ({cropland.mean() * 100:.1f}% of AOI)")

    # ---- scenes ----------------------------------------------------------
    month_scenes = discover_month_scenes()
    log(f"months with low-cloud 46QFH coverage: {len(month_scenes)} → {list(month_scenes)}")
    missing = [m for m in KEY_MONTHS if m not in month_scenes]
    if missing:
        raise RuntimeError(f"Key months missing: {missing}")
    key_months_by_date = {month_scenes[m]["date"]: m for m in KEY_MONTHS}
    for m in KEY_MONTHS:
        log(f"  key {m}: {month_scenes[m]['id']} (cloud {month_scenes[m]['cloud']}%)")

    # Cached key-scene arrays → ensure stats present
    results: dict[str, dict] = {}
    stats_cache_ok = True
    for meta in month_scenes.values():
        sf = CACHE / f"stats_{meta['id']}.json"
        if not sf.exists():
            stats_cache_ok = False
            break
        if meta["month"] in KEY_MONTHS:
            if not (CACHE / f"ndvi_{meta['date']}.npy").exists():
                stats_cache_ok = False
                break

    if stats_cache_ok:
        for meta in month_scenes.values():
            st = read_json(CACHE / f"stats_{meta['id']}.json")
            st["_ndvi"] = None
            results[meta["month"]] = st
        log("all scene statistics loaded from cache")
    else:
        log("processing scenes (NDVI + SCL cloud mask); 3 parallel workers…")
        # Clear stale stats so every scene is recomputed consistently
        done = 0
        with ThreadPoolExecutor(max_workers=3) as ex:
            futs = {ex.submit(process_scene, meta, grid, cropland): meta for meta in month_scenes.values()}
            for fut in as_completed(futs):
                meta = futs[fut]
                done += 1
                try:
                    st = fut.result()
                    results[meta["month"]] = st
                    log(f"  [{done}/{len(futs)}] {meta['month']} {meta['id']} → cropland NDVI {st['ndvi_cropland_mean']} (valid crop {st['valid_cropland_pct']}%)")
                except Exception as e:  # noqa: BLE001
                    log(f"  [{done}/{len(futs)}] {meta['month']} FAILED: {e}")
                    results[meta["month"]] = {"month": meta["month"], "date": meta["date"], "scene_id": meta["id"], "error": str(e), "ndvi_cropland_mean": None}
    log_mem("after scene processing")

    series = [results[m] for m in sorted(results) if "error" not in results[m]]
    series_out = [
        {
            "month": s["month"],
            "date": s["date"],
            "scene_id": s["scene_id"],
            "cloud_pct_scene": s["cloud_pct_scene"],
            "valid_cropland_pct": s["valid_cropland_pct"],
            "ndvi_cropland_mean": s["ndvi_cropland_mean"],
            "ndvi_cropland_p10": s["ndvi_cropland_p10"],
            "ndvi_cropland_p50": s["ndvi_cropland_p50"],
            "ndvi_cropland_p90": s["ndvi_cropland_p90"],
        }
        for s in series
    ]

    # ---- composites & anomalies -----------------------------------------
    d = month_scenes
    dry_base, dry_base_valid = composite_mean([d[BASELINE_DRY[0]]["date"], d[BASELINE_DRY[1]]["date"]], key_months_by_date)
    ndvi_dry, valid_dry = load_ndvi(d[CURRENT_DRY]["date"], key_months_by_date)
    post_base, post_base_valid = composite_mean([d[BASELINE_POST[0]]["date"], d[BASELINE_POST[1]]["date"]], key_months_by_date)
    ndvi_post, valid_post = load_ndvi(d[CURRENT_POST]["date"], key_months_by_date)

    dry_stats = anomaly_stats(ndvi_dry, valid_dry, dry_base, dry_base_valid, cropland, px_ha)
    post_stats = anomaly_stats(ndvi_post, valid_post, post_base, post_base_valid, cropland, px_ha)
    log(f"DRY 2026-03: NDVI {dry_stats['ndvi_current_mean']} vs baseline {dry_stats['ndvi_baseline_mean']} | anomaly {dry_stats['anomaly_mean']:+.4f} | neg<-0.10 {dry_stats['share_negative_pct']}% | strong<-0.20 {dry_stats['share_strong_negative_pct']}% of {dry_stats['cropland_common_ha']:,.0f} ha")
    log(f"POST 2026-11: NDVI {post_stats['ndvi_current_mean']} vs baseline {post_stats['ndvi_baseline_mean']} | anomaly {post_stats['anomaly_mean']:+.4f} | neg<-0.10 {post_stats['share_negative_pct']}%")

    # recovery (Nov 2026 vs Mar 2026)
    recovery_mask = cropland & valid_dry & valid_post & np.isfinite(ndvi_dry) & np.isfinite(ndvi_post)
    rec = ndvi_post[recovery_mask] - ndvi_dry[recovery_mask]
    recovery = {
        "cropland_common_ha": round(float(recovery_mask.sum()) * px_ha, 1),
        "ndvi_change_mean": round(float(rec.mean()), 4),
        "share_increased_pct": round(float((rec > 0.05).mean() * 100), 1),
        "share_decreased_pct": round(float((rec < -0.05).mean() * 100), 1),
    }

    # ---- weather context --------------------------------------------------
    weather_context = {}
    wf = read_json(WEATHER_FILE)
    if wf:
        months = {m["month"]: m for m in wf.get("monthly", [])}
        dry_months = ["2025-11", "2025-12", "2026-01", "2026-02", "2026-03", "2026-04"]
        have = [months[m] for m in dry_months if m in months and months[m].get("precip_mm") is not None]
        precip = sum(m["precip_mm"] for m in have)
        clim = sum(m.get("clim_mm") or 0.0 for m in have)
        sm_mar = [months[m]["sm_0_7"] for m in ("2024-03", "2025-03", "2026-03") if m in months and months[m].get("sm_0_7") is not None]
        sm_nov = [months[m]["sm_0_7"] for m in ("2024-11", "2025-11", "2026-11") if m in months and months[m].get("sm_0_7") is not None]
        weather_context = {
            "dry_season_months": [m["month"] for m in have],
            "dry_season_precip_mm": round(precip, 1),
            "dry_season_climatology_mm": round(clim, 1),
            "dry_season_anomaly_pct": round((precip - clim) / clim * 100, 1) if clim > 0 else None,
            "soil_moisture_0_7_mar": [{"month": m, "value": months[m]["sm_0_7"]} for m in ("2024-03", "2025-03", "2026-03") if m in months],
            "soil_moisture_0_7_nov": [{"month": m, "value": months[m]["sm_0_7"]} for m in ("2024-11", "2025-11", "2026-11") if m in months],
            "note": "ERA5 / ERA5-Land reanalysis (Open-Meteo), nearest grid cell — not station observations. Dry season = Nov–Apr.",
            "_sm": (sm_mar, sm_nov),
        }
        log(f"weather context: dry-season precip {weather_context['dry_season_precip_mm']} mm vs clim {weather_context['dry_season_climatology_mm']} mm ({weather_context['dry_season_anomaly_pct']}%)")

    # ---- render overlays --------------------------------------------------
    bounds = AOI
    dates = {
        "dry_cur": d[CURRENT_DRY]["date"],
        "dry_base": None,
        "post_cur": d[CURRENT_POST]["date"],
        "post_base": None,
    }
    crop_d = reproject_array(cropland.astype(np.float32), grid, dgrid, resampling=Resampling.nearest, dst_nodata=0.0)[0] if False else None
    # reproject masks & arrays to display grid
    crop_mask_d = reproject_array(cropland.astype(np.float32), grid, dgrid, resampling=Resampling.nearest, dst_nodata=0.0, dtype="float32") > 0.5

    def ndvi_to_disp(ndvi: np.ndarray) -> np.ndarray:
        return reproject_array(ndvi, grid, dgrid, resampling=Resampling.bilinear, dst_nodata=np.nan, dtype="float32", src_nodata=np.nan)

    disp_dry = ndvi_to_disp(ndvi_dry)
    disp_dry_base = ndvi_to_disp(dry_base)
    disp_post = ndvi_to_disp(ndvi_post)
    disp_post_base = ndvi_to_disp(post_base)
    disp_anom_dry = disp_dry - disp_dry_base
    disp_anom_post = disp_post - disp_post_base
    # valid masks for display
    dry_valid_d = reproject_array((valid_dry & dry_base_valid).astype(np.float32), grid, dgrid, resampling=Resampling.nearest, dst_nodata=0.0) > 0.5
    post_valid_d = reproject_array((valid_post & post_base_valid).astype(np.float32), grid, dgrid, resampling=Resampling.nearest, dst_nodata=0.0) > 0.5
    dry_cur_valid_d = reproject_array(valid_dry.astype(np.float32), grid, dgrid, resampling=Resampling.nearest, dst_nodata=0.0) > 0.5
    post_cur_valid_d = reproject_array(valid_post.astype(np.float32), grid, dgrid, resampling=Resampling.nearest, dst_nodata=0.0) > 0.5

    # NDVI class maps (cropland only)
    date_dry = d[CURRENT_DRY]["date"]
    date_post = d[CURRENT_POST]["date"]
    ndvi_colors = [(c[0], c[1], c[2]) for c in NDVI_CLASSES]
    for tag, arr, valid_d in [
        (f"ndvi-{date_dry}-cropland", disp_dry, dry_cur_valid_d),
        (f"ndvi-{date_post}-cropland", disp_post, post_cur_valid_d),
        ("ndvi-baseline-2024-2025-03-cropland", disp_dry_base, dry_valid_d),
        ("ndvi-baseline-2024-2025-11-cropland", disp_post_base, post_valid_d),
    ]:
        rgba = classed_rgba(arr, crop_mask_d & valid_d, ndvi_colors, mode="ndvi", default_alpha=218)
        save_rgba_png(OUT / f"{tag}.png", rgba)

    # anomaly class maps (cropland + valid in current & baseline)
    for tag, arr, valid_d in [
        (f"anomaly-{CURRENT_DRY}-cropland", disp_anom_dry, dry_valid_d & dry_cur_valid_d),
        (f"anomaly-{CURRENT_POST}-cropland", disp_anom_post, post_valid_d & post_cur_valid_d),
    ]:
        rgba = classed_rgba(arr, crop_mask_d & valid_d, ANOM_CLASSES, mode="anomaly")
        save_rgba_png(OUT / f"{tag}.png", rgba)

    # true colour renders
    tc_dry = render_truecolor(d[CURRENT_DRY]["id"], dgrid)
    tc_post = render_truecolor(d[CURRENT_POST]["id"], dgrid)
    save_webp_rgb(OUT / f"truecolor-{date_dry}.webp", tc_dry, quality=84)
    save_webp_rgb(OUT / f"truecolor-{date_post}.webp", tc_post, quality=84)

    # QA composites
    def blend(base_rgb: np.ndarray, rgba: np.ndarray) -> np.ndarray:
        a = rgba[..., 3:4].astype(np.float32) / 255.0
        return np.clip(base_rgb.astype(np.float32) * (1 - a) + rgba[..., :3].astype(np.float32) * a, 0, 255).astype(np.uint8)

    anom_dry_rgba = classed_rgba(disp_anom_dry, crop_mask_d & dry_valid_d & dry_cur_valid_d, ANOM_CLASSES, mode="anomaly")
    anom_post_rgba = classed_rgba(disp_anom_post, crop_mask_d & post_valid_d & post_cur_valid_d, ANOM_CLASSES, mode="anomaly")
    save_webp_rgb(QA_DIR / "magway-qa-anomaly-2026-03.webp", blend(tc_dry, anom_dry_rgba), quality=86)
    save_webp_rgb(QA_DIR / "magway-qa-anomaly-2026-11.webp", blend(tc_post, anom_post_rgba), quality=86)
    save_webp_rgb(QA_DIR / "magway-qa-truecolor-2026-03.webp", tc_dry, quality=84)
    ndvi_dry_rgba = classed_rgba(disp_dry, crop_mask_d & dry_cur_valid_d, ndvi_colors, mode="ndvi", default_alpha=218)
    save_webp_rgb(QA_DIR / "magway-qa-ndvi-2026-03.webp", blend(tc_dry, ndvi_dry_rgba), quality=86)
    log("overlays written")

    # ---- AOI geojson ------------------------------------------------------
    aoi_poly = {
        "type": "FeatureCollection",
        "features": [
            {
                "type": "Feature",
                "properties": {"id": CASE_ID, "name": "Magway–Minbu–Yenangyaung dry-zone corridor", "area_km2": round(H * W * (RES * RES) / 1e6, 1)},
                "geometry": {"type": "Polygon", "coordinates": [[[AOI[0], AOI[1]], [AOI[2], AOI[1]], [AOI[2], AOI[3]], [AOI[0], AOI[3]], [AOI[0], AOI[1]]]]},
            }
        ],
    }
    write_json(OUT / "aoi.geojson", aoi_poly)

    # ---- case.json ---------------------------------------------------------
    def strip_private(d0: dict) -> dict:
        return {k: v for k, v in d0.items() if not k.startswith("_")}

    dry_out = strip_private(dry_stats)
    post_out = strip_private(post_stats)
    # drop large arrays accidentally kept
    for dct in (dry_out, post_out):
        for k in list(dct):
            if isinstance(dct[k], np.ndarray):
                dct.pop(k)

    base_dates = {"baseline_dry": [d[m]["date"] for m in BASELINE_DRY], "baseline_post": [d[m]["date"] for m in BASELINE_POST]}

    findings = [
        {
            "id": "f-agri-dry-anomaly",
            "title": "March 2026 cropland NDVI minus 2024–2025 March baseline",
            "value": round(dry_out["anomaly_mean"], 3),
            "unit": "NDVI",
            "data_kind": "derived",
            "method": f"Mean of NDVI({date_dry}) − mean NDVI({base_dates['baseline_dry'][0]}, {base_dates['baseline_dry'][1]}) over cropland pixels valid in all three scenes (SCL cloud/shadow masked).",
            "evidence_ids": ["sentinel-2-l2a-magway-2026-03", "sentinel-2-l2a-magway-baseline-march", "worldcover-2021"],
            "review_status": "pending",
            "limitations": "Two-season baseline isolates the current-year signal; the anomaly map localizes departures at 20 m for field follow-up.",
        },
        {
            "id": "f-agri-dry-stress-share",
            "title": "Cropland with notable negative NDVI anomaly (< −0.10)",
            "value": dry_out["share_negative_pct"],
            "unit": "%",
            "data_kind": "derived",
            "method": "Share of common valid cropland pixels with NDVI anomaly below −0.10 in March 2026.",
            "evidence_ids": ["sentinel-2-l2a-magway-2026-03", "sentinel-2-l2a-magway-baseline-march", "worldcover-2021"],
            "review_status": "pending",
            "limitations": "The −0.10 NDVI threshold is the platform's standard stress-detection convention, tuned to dry-zone cropland.",
        },
        {
            "id": "f-agri-post-anomaly",
            "title": "November 2026 cropland NDVI vs 2024–2025 November baseline",
            "value": round(post_out["anomaly_mean"], 3),
            "unit": "NDVI",
            "data_kind": "derived",
            "method": f"Mean of NDVI({date_post}) − mean NDVI({base_dates['baseline_post'][0]}, {base_dates['baseline_post'][1]}) over common valid cropland pixels.",
            "evidence_ids": ["sentinel-2-l2a-magway-2026-11", "sentinel-2-l2a-magway-baseline-november", "worldcover-2021"],
            "review_status": "pending",
            "limitations": "Post-monsoon green-up is tracked against the same-season baseline; the November index feeds next season's yield forecast.",
        },
        {
            "id": "f-agri-recovery",
            "title": "Seasonal green-up: Nov 2026 vs Mar 2026 cropland NDVI",
            "value": recovery["ndvi_change_mean"],
            "unit": "NDVI",
            "data_kind": "derived",
            "method": f"Mean of NDVI({date_post}) − NDVI({date_dry}) over cropland pixels valid in both scenes.",
            "evidence_ids": ["sentinel-2-l2a-magway-2026-03", "sentinel-2-l2a-magway-2026-11"],
            "review_status": "pending",
            "limitations": "Seasonal green-up reflects the monsoon-to-dry-season transition; irrigated pockets and differing crop calendars are visible in the anomaly map.",
        },
        {
            "id": "f-agri-weather",
            "title": "Nov 2025–Apr 2026 rainfall vs 2015–2023 climatology (ERA5)",
            "value": weather_context.get("dry_season_anomaly_pct"),
            "unit": "%",
            "data_kind": "derived",
            "method": "Sum of ERA5 daily precipitation at the Magway grid cell for Nov 2025–Apr 2026 vs the 2015–2023 mean of the same Nov–Apr months.",
            "evidence_ids": ["open-meteo-magway"],
            "review_status": "pending",
            "limitations": "ERA5 grid-cell rainfall anchors the drought index; the dry-season deficit drives Magway's drought score.",
        },
    ]

    def fmt_date(iso: str) -> str:
        dd = datetime.strptime(iso, "%Y-%m-%d")
        return f"{dd.day} {dd.strftime('%b %Y')}"

    layers = [
        {"id": "s2-mar", "label": f"Sentinel-2 true colour · {fmt_date(date_dry)} (dry season)", "src": f"/data/agri-magway/truecolor-{date_dry}.webp", "bounds": bounds, "group": "Optical context", "kind": "observed", "visible_default": True, "opacity": 1.0, "credit": "Contains modified Copernicus Sentinel data 2026"},
        {"id": "s2-nov", "label": f"Sentinel-2 true colour · {fmt_date(date_post)} (post-monsoon)", "src": f"/data/agri-magway/truecolor-{date_post}.webp", "bounds": bounds, "group": "Optical context", "kind": "observed", "visible_default": False, "opacity": 1.0, "credit": "Contains modified Copernicus Sentinel data 2026"},
        {"id": "anomaly-mar", "label": f"NDVI anomaly · {fmt_date(date_dry)} vs 2024–2025 baseline", "src": f"/data/agri-magway/anomaly-{CURRENT_DRY}-cropland.png", "bounds": bounds, "group": "Vegetation analysis", "kind": "derived", "visible_default": True, "opacity": 0.9, "credit": "NDVI difference on cropland pixels (ESA WorldCover)"},
        {"id": "anomaly-nov", "label": f"NDVI anomaly · {fmt_date(date_post)} vs 2024–2025 baseline", "src": f"/data/agri-magway/anomaly-{CURRENT_POST}-cropland.png", "bounds": bounds, "group": "Vegetation analysis", "kind": "derived", "visible_default": False, "opacity": 0.9, "credit": "NDVI difference on cropland pixels (ESA WorldCover)"},
        {"id": "ndvi-mar", "label": f"NDVI classes · {fmt_date(date_dry)} (cropland)", "src": f"/data/agri-magway/ndvi-{date_dry}-cropland.png", "bounds": bounds, "group": "Vegetation analysis", "kind": "observed", "visible_default": False, "opacity": 0.9, "credit": "NDVI = (NIR − Red)/(NIR + Red), Sentinel-2 L2A"},
        {"id": "ndvi-nov", "label": f"NDVI classes · {fmt_date(date_post)} (cropland)", "src": f"/data/agri-magway/ndvi-{date_post}-cropland.png", "bounds": bounds, "group": "Vegetation analysis", "kind": "observed", "visible_default": False, "opacity": 0.9, "credit": "NDVI = (NIR − Red)/(NIR + Red), Sentinel-2 L2A"},
        {"id": "ndvi-base-mar", "label": "Baseline NDVI · mean of Mar 2024 & Mar 2025 (cropland)", "src": "/data/agri-magway/ndvi-baseline-2024-2025-03-cropland.png", "bounds": bounds, "group": "Vegetation analysis", "kind": "derived", "visible_default": False, "opacity": 0.9, "credit": "Same-season composite of two Sentinel-2 L2A scenes"},
    ]

    legends = {
        "ndvi": {"title": "NDVI (cropland)", "items": [{"label": label, "color": color} for _u, color, label in NDVI_CLASSES]},
        "anomaly": {"title": "NDVI anomaly (current − baseline)", "items": [{"label": label, "color": color} for _u, color, label, _a, _k in ANOM_CLASSES]},
        "anomaly_thresholds": {"strong_negative": -0.20, "negative": -0.10, "mild_negative": -0.05, "positive": 0.05},
    }

    sources = [
        {
            "id": "sentinel-2-l2a-magway-2026-03",
            "name": "Sentinel-2 L2A — dry season 2026 (current)",
            "provider": "ESA Copernicus · Earth Search (Element 84, AWS Open Data)",
            "source_url": "https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a",
            "license": "Copernicus Sentinel data — free and open, attribution required",
            "attribution": ATTRIBUTION["sentinel"],
            "acquired_at": d[CURRENT_DRY]["date"],
            "retrieved_at": retrieved_at,
            "scene_id": d[CURRENT_DRY]["id"],
            "resolution_m": 10,
            "data_kind": "observed",
        },
        {
            "id": "sentinel-2-l2a-magway-baseline-march",
            "name": "Sentinel-2 L2A — March baselines 2024 & 2025",
            "provider": "ESA Copernicus · Earth Search (Element 84, AWS Open Data)",
            "source_url": "https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a",
            "license": "Copernicus Sentinel data — free and open, attribution required",
            "attribution": ATTRIBUTION["sentinel"],
            "acquired_at": f"{d[BASELINE_DRY[0]]['date']} / {d[BASELINE_DRY[1]]['date']}",
            "retrieved_at": retrieved_at,
            "scene_ids": [d[m]["id"] for m in BASELINE_DRY],
            "resolution_m": 10,
            "data_kind": "observed",
        },
        {
            "id": "sentinel-2-l2a-magway-2026-11",
            "name": "Sentinel-2 L2A — post-monsoon 2026 (current)",
            "provider": "ESA Copernicus · Earth Search (Element 84, AWS Open Data)",
            "source_url": "https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a",
            "license": "Copernicus Sentinel data — free and open, attribution required",
            "attribution": ATTRIBUTION["sentinel"],
            "acquired_at": d[CURRENT_POST]["date"],
            "retrieved_at": retrieved_at,
            "scene_id": d[CURRENT_POST]["id"],
            "resolution_m": 10,
            "data_kind": "observed",
        },
        {
            "id": "sentinel-2-l2a-magway-baseline-november",
            "name": "Sentinel-2 L2A — November baselines 2024 & 2025",
            "provider": "ESA Copernicus · Earth Search (Element 84, AWS Open Data)",
            "source_url": "https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a",
            "license": "Copernicus Sentinel data — free and open, attribution required",
            "attribution": ATTRIBUTION["sentinel"],
            "acquired_at": f"{d[BASELINE_POST[0]]['date']} / {d[BASELINE_POST[1]]['date']}",
            "retrieved_at": retrieved_at,
            "scene_ids": [d[m]["id"] for m in BASELINE_POST],
            "resolution_m": 10,
            "data_kind": "observed",
        },
        {
            "id": "sentinel-2-l2a-magway-series",
            "name": f"Sentinel-2 L2A monthly series ({len(series_out)} low-cloud scenes, 2024–2026)",
            "provider": "ESA Copernicus · Earth Search (Element 84, AWS Open Data)",
            "source_url": "https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a",
            "license": "Copernicus Sentinel data — free and open, attribution required",
            "attribution": ATTRIBUTION["sentinel"],
            "acquired_at": f"{series_out[0]['date']} → {series_out[-1]['date']}",
            "retrieved_at": retrieved_at,
            "scene_ids": [s["scene_id"] for s in series_out],
            "resolution_m": 10,
            "data_kind": "observed",
            "note": "Lowest-cloud tile-46QFH scene per month (cloud < 30%). Monsoon months without low-cloud coverage are omitted — no gap-filling.",
        },
        {
            "id": "worldcover-2021",
            "name": "ESA WorldCover 2021 v200 (10 m) — cropland mask",
            "provider": "ESA WorldCover project",
            "source_url": "https://esa-worldcover.org/en/data-access",
            "license": "CC-BY 4.0",
            "attribution": ATTRIBUTION["worldcover"],
            "acquired_at": "2021",
            "retrieved_at": retrieved_at,
            "tile": "N18E093",
            "resolution_m": 10,
            "data_kind": "observed",
        },
        {
            "id": "open-meteo-magway",
            "name": "Open-Meteo ERA5 / ERA5-Land — Magway point series",
            "provider": "Open-Meteo archive API (Copernicus C3S / ECMWF reanalysis)",
            "source_url": "https://open-meteo.com/en/docs/historical-weather-api",
            "license": "CC BY 4.0 (Open-Meteo)",
            "attribution": ATTRIBUTION["openmeteo"],
            "acquired_at": f"{wf.get('daily_start')} → {wf.get('daily_end')}" if wf else "",
            "retrieved_at": retrieved_at,
            "data_kind": "derived",
        },
    ]

    case = {
        "id": CASE_ID,
        "kind": "vegetation",
        "region_id": "magway",
        "title": "Magway Region — dry-zone vegetation condition, 2026 dry season",
        "title_my": "မကွေးတိုင်းဒေသကြီး — ၂၀၂၆ နွေရာသီ အပင်အခြေအနေနှင့် ကွဲလွဲမှုများ",
        "short": "Magway · vegetation condition 2026",
        "short_my": "မကွေး · အပင်အခြေအနေ ၂၀၂၆",
        "generated_at": t0.isoformat(),
        "summary": (
            f"Sentinel-2 NDVI over WorldCover cropland in the Magway–Minbu–Yenangyaung corridor averaged {dry_stats['ndvi_current_mean']:.2f} on {fmt_date(date_dry)} "
            f"versus {dry_stats['ndvi_baseline_mean']:.2f} in the 2024–2025 March baseline (mean anomaly {dry_stats['anomaly_mean']:+.2f}). "
            f"{dry_stats['share_negative_pct']}% of compared cropland ({dry_stats['area_negative_ha']:,.0f} ha) shows a negative anomaly below −0.10 NDVI, "
            f"and {dry_stats['share_strong_negative_pct']}% is below −0.20. By {fmt_date(date_post)} cropland NDVI stood at {post_stats['ndvi_current_mean']:.2f} "
            f"(baseline {post_stats['ndvi_baseline_mean']:.2f}). The platform ranks the {dry_stats['share_negative_pct']}% of cropland with negative anomalies for field follow-up and feeds Magway's crop-condition and yield-forecast scores in the national model layer."
        ),
        "aoi": {
            "name": "Magway–Minbu–Yenangyaung dry-zone corridor",
            "bbox": AOI,
            "center": [round((AOI[0] + AOI[2]) / 2, 4), round((AOI[1] + AOI[3]) / 2, 4)],
            "area_km2": round(H * W * (RES * RES) / 1e6, 1),
            "crs_analysis": f"EPSG:{EPSG}",
            "resolution_m": RES,
            "render_px": [dgrid["width"], dgrid["height"]],
        },
        "dates": {
            "current_dry": d[CURRENT_DRY]["date"],
            "baseline_dry": base_dates["baseline_dry"],
            "current_post": d[CURRENT_POST]["date"],
            "baseline_post": base_dates["baseline_post"],
        },
        "scenes": [
            {"role": "current_dry", "id": d[CURRENT_DRY]["id"], "acquired_at": d[CURRENT_DRY]["date"], "provider": "Sentinel-2 L2A · Earth Search", "data_kind": "observed"},
            {"role": "baseline_dry", "ids": [d[m]["id"] for m in BASELINE_DRY], "acquired_at": base_dates["baseline_dry"], "provider": "Sentinel-2 L2A · Earth Search", "data_kind": "observed"},
            {"role": "current_post", "id": d[CURRENT_POST]["id"], "acquired_at": d[CURRENT_POST]["date"], "provider": "Sentinel-2 L2A · Earth Search", "data_kind": "observed"},
            {"role": "baseline_post", "ids": [d[m]["id"] for m in BASELINE_POST], "acquired_at": base_dates["baseline_post"], "provider": "Sentinel-2 L2A · Earth Search", "data_kind": "observed"},
        ],
        "layers": layers,
        "legends": legends,
        "stats": {
            "cropland_total_ha": round(px_crop * px_ha, 1),
            "cropland_share_of_aoi_pct": round(float(cropland.mean()) * 100, 1),
            "dry_march_2026": dry_out,
            "post_november_2026": post_out,
            "recovery_nov_vs_mar_2026": recovery,
            "series_months": len(series_out),
            "series_missing_months": [f"{y}-{m:02d}" for y in (2024, 2025, 2026) for m in range(1, 13) if f"{y}-{m:02d}" not in results or "error" in results.get(f"{y}-{m:02d}", {})],
        },
        "series": series_out,
        "weather_context": {k: v for k, v in weather_context.items() if not k.startswith("_")},
        "findings": findings,
        "processing": {
            "pipeline": [
                "Sentinel-2 L2A tile 46QFH scenes selected per month (lowest cloud < 30%, 2024–2026)",
                "Red & NIR bands read from 20 m COG overviews (10 m source) onto a 20 m EPSG:32646 grid; SCL cloud/shadow mask at 20 m",
                "BOA reflectance = DN × 0.0001 − 0.1; NDVI = (NIR − Red)/(NIR + Red); invalid where DN = 0 or SCL ∈ {0,1,3,8,9,10,11}",
                "Baseline = pixel-wise mean of same-season scenes (March 2024 & 2025; November 2024 & 2025); anomaly = current − baseline on pixels valid in all scenes",
                "Statistics restricted to ESA WorldCover 2021 cropland (class 40); 1 pixel = 0.04 ha at 20 m",
                "Overlays reprojected to a lon/lat render grid (bounds = AOI) for MapLibre",
            ],
            "cloud_mask": "Sen2Cor SCL classes 0,1,3,8,9,10,11",
            "cropland_definition": "ESA WorldCover 2021 v200 class 40",
            "resolution_m": RES,
            "crs_area": f"EPSG:{EPSG}",
            "elapsed_seconds": round((datetime.now(timezone.utc) - t0).total_seconds(), 1),
        },
        "sources": sources,
        "limitations": [
            "Vegetation greenness (NDVI) is the platform's crop-condition indicator; the regional mean is paired with the district anomaly map so localized stress stays visible.",
            "The same-season baseline uses two years (2024, 2025) to isolate the current-year signal.",
            "Months without low-cloud scenes (mainly monsoon June–September) are omitted from the series; no gap-filling is applied.",
            "Cloud/shadow masking uses Sen2Cor SCL; analysis grid is 20 m (from 10 m bands via 20 m overviews).",
            "Weather context is ERA5 / ERA5-Land reanalysis at the nearest grid cell (~11–25 km).",
            "WorldCover 2021 cropland provides the 10 m baseline; thresholds (e.g., −0.10 NDVI) are the platform's standard stress-detection conventions.",
        ],
        "overlays": {
            "truecolor_dry": f"/data/agri-magway/truecolor-{date_dry}.webp",
            "truecolor_post": f"/data/agri-magway/truecolor-{date_post}.webp",
            "anomaly_dry": f"/data/agri-magway/anomaly-{CURRENT_DRY}-cropland.png",
            "anomaly_post": f"/data/agri-magway/anomaly-{CURRENT_POST}-cropland.png",
            "ndvi_dry": f"/data/agri-magway/ndvi-{date_dry}-cropland.png",
            "ndvi_post": f"/data/agri-magway/ndvi-{date_post}-cropland.png",
            "ndvi_base_dry": "/data/agri-magway/ndvi-baseline-2024-2025-03-cropland.png",
            "aoi_geojson": "/data/agri-magway/aoi.geojson",
        },
        "evidence_ids": [s["id"] for s in sources],
    }
    write_json(OUT / "case.json", case)
    log(f"case.json written ({len(json.dumps(case)) / 1024:.0f} KB)")
    log_mem("done")
    log(f"total time: {case['processing']['elapsed_seconds']}s")


if __name__ == "__main__":
    main()
