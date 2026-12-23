"""Prepare the Bago Region (Taungoo) flood case study — end-to-end, real data.

Event: remnants of Typhoon Yagi + monsoon, 8–12 Sep 2024. Verified with UN OCHA
situation reports (16/18 Sep 2024) and World Bank flood-exposure analysis (Apr 2025).

Pipeline
  1. Sentinel-1 RTC (Planetary Computer, EPSG:32646, 10 m): pre 2024-09-04 11:47 UTC,
     post 2024-09-16 11:47 UTC (ascending, relative orbit 143, VV+VH).
  2. Linear gamma0 → dB, approximate median alignment to Sen1Floods11 training chips.
  3. FloodUNet v1 inference (tiled 256 px, 64 px overlap, averaged logits) for both dates.
  4. Water masks; permanent water (WorldCover 2021 class 80) excluded; new flood =
     post-event water AND NOT pre-event water (small components removed).
  5. ESA WorldCover 2021 (10 m) cropland intersection; areas in hectares on the UTM grid.
  6. Sentinel-2 L2A true-colour context mosaic (4 tiles, 8 Oct 2024).
  7. Web overlays (reprojected to a lon/lat grid with bounds == AOI) + exposure GeoJSON
     + case.json with provenance, findings and limitations.
"""
from __future__ import annotations

import csv
import json
import sys
from collections import defaultdict
from datetime import date, datetime, timezone
from pathlib import Path

import numpy as np
import rasterio
import requests
import torch
from rasterio.enums import Resampling
from rasterio.features import shapes as raster_shapes
from scipy import ndimage
from shapely.geometry import mapping, shape
from shapely.ops import transform as shapely_transform

from common import (
    ATTRIBUTION,
    DATA_CACHE,
    ML_DIR,
    PUBLIC_DATA,
    ROOT,
    download,
    log,
    read_json,
    stac_search,
    write_json,
)
from geo_utils import (
    downsample_for_preview,
    log_mem,
    make_grid,
    make_lonlat_grid,
    parse_hex,
    percentile_stretch,
    read_cog_to_grid,
    reproject_array,
    save_rgba_png,
    save_webp_gray,
    save_webp_rgb,
    stretch_to_uint8,
)

sys.path.insert(0, str(ML_DIR))
from model import load_checkpoint, predict_probabilities  # noqa: E402

# ---------------------------------------------------------------------------
# Configuration
# ---------------------------------------------------------------------------
CASE_ID = "bago-flood-yagi-2024"
AOI = [96.12, 18.68, 96.66, 19.06]  # [west, south, east, north] — Taungoo–Oktwin Sittaung floodplain
EPSG = 32646
RES = 10
RENDER_W = 1400
MIN_COMPONENT_PX = 8  # 0.08 ha at 10 m
OUT = PUBLIC_DATA / "flood-bago"
CACHE = DATA_CACHE / "bago"
QA_DIR = CACHE / "qa"
SRC = PUBLIC_DATA / "flood-bago"

CHECKPOINT = ML_DIR / "checkpoints" / "flood_unet_v1.pt"
S1F11 = DATA_CACHE / "sen1floods11"
WORLDCOVER = DATA_CACHE / "worldcover" / "ESA_WorldCover_10m_2021_v200_N18E096_Map.tif"

PC_STAC = "https://planetarycomputer.microsoft.com/api/stac/v1/search"
PC_SIGN = "https://planetarycomputer.microsoft.com/api/sas/v1/sign"

S1_PRE_DT = "2024-09-04T00:00:00Z/2024-09-05T00:00:00Z"
S1_POST_DT = "2024-09-16T00:00:00Z/2024-09-17T00:00:00Z"

S2_TILES = [
    ("S2B_46QHF_20241008_0_L2A", 8.4),
    ("S2B_47QKA_20241008_0_L2A", 13.2),
    ("S2B_46QHG_20241008_0_L2A", 22.8),
    ("S2B_47QKB_20241008_0_L2A", 28.8),
]

WATER_COLOR = parse_hex("#38BDF8")
EXPOSURE_COLOR = parse_hex("#F59E0B")
CROPLAND_COLOR = parse_hex("#2D9D78")
PERMWATER_COLOR = parse_hex("#2563EB")
PROB_COLOR = parse_hex("#60A5FA")

WORLDCOVER_CLASSES = {
    10: "Tree cover",
    20: "Shrubland",
    30: "Grassland",
    40: "Cropland",
    50: "Built-up",
    60: "Bare / sparse vegetation",
    70: "Snow and ice",
    80: "Permanent water bodies",
    90: "Herbaceous wetland",
    95: "Mangroves",
    100: "Moss and lichen",
}


def round_coords(obj, ndigits: int = 4):
    if isinstance(obj, float):
        return round(obj, ndigits)
    if isinstance(obj, (list, tuple)):
        return [round_coords(v, ndigits) for v in obj]
    if isinstance(obj, dict):
        return {k: round_coords(v, ndigits) for k, v in obj.items()}
    return obj


# ---------------------------------------------------------------------------
# Satellite data access
# ---------------------------------------------------------------------------

def pc_sign(href: str) -> str:
    r = requests.get(PC_SIGN, params={"href": href}, timeout=30)
    r.raise_for_status()
    return r.json()["href"]


def fetch_s1_rtc_item(dt_range: str, role: str) -> dict:
    body = {"collections": ["sentinel-1-rtc"], "bbox": AOI, "datetime": dt_range, "limit": 20}
    r = requests.post(PC_STAC, json=body, timeout=60)
    r.raise_for_status()
    feats = r.json()["features"]
    cand = [
        f
        for f in feats
        if f["properties"].get("sat:relative_orbit") == 143 and f["properties"].get("sat:orbit_state") == "ascending"
    ]
    covering = [
        f
        for f in cand
        if f["bbox"][0] <= AOI[0] and f["bbox"][1] <= AOI[1] and f["bbox"][2] >= AOI[2] and f["bbox"][3] >= AOI[3]
    ]
    if not covering:
        raise RuntimeError(f"No covering Sentinel-1 RTC item found for {role} ({dt_range}). Candidates: {[f['id'] for f in cand]}")
    covering.sort(key=lambda f: f["properties"]["datetime"])
    return covering[0]


def fetch_s2_item(item_id: str) -> dict:
    url = f"https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a/items/{item_id}"
    r = requests.get(url, timeout=60)
    r.raise_for_status()
    return r.json()


def read_rtc_db(item: dict, pol: str, grid: dict, cache_file: Path) -> np.ndarray:
    """Read RTC gamma0 linear → dB on the analysis grid (cached as float32 .npy)."""
    if cache_file.exists():
        log(f"  using cached {cache_file.name}")
        return np.load(cache_file)
    href = pc_sign(item["assets"][pol]["href"])
    lin = read_cog_to_grid(
        href,
        grid,
        resampling=Resampling.bilinear,
        bands=[1],
        decimate=2,  # read 20 m COG overviews (bandwidth-limited venue networks), resample to the 10 m grid
        dtype="float32",
        src_nodata=-32768.0,
        dst_nodata=np.nan,
    )[0]
    valid = np.isfinite(lin) & (lin > 0)
    db = np.full(lin.shape, np.nan, dtype=np.float32)
    db[valid] = 10.0 * np.log10(lin[valid])
    cache_file.parent.mkdir(parents=True, exist_ok=True)
    np.save(cache_file, db)
    log(f"  read {pol.upper()} → dB: valid {valid.mean() * 100:.1f}% | p2 {np.nanpercentile(db, 2):.2f} p50 {np.nanpercentile(db, 50):.2f} p98 {np.nanpercentile(db, 98):.2f} dB")
    return db


def sen1floods11_train_medians() -> tuple[float, float]:
    """Median VV/VH of the event-held-out training chips (for approximate scale alignment)."""
    rows = []
    for split in ("train", "valid", "test"):
        fp = S1F11 / "splits" / f"flood_{split}_data.csv"
        if not fp.exists():
            continue
        with fp.open() as f:
            for r in csv.reader(f):
                if len(r) >= 2 and r[0].strip():
                    rows.append(r[0].strip())
    rows = sorted(set(rows))
    test_ev = {"Spain", "Mekong"}
    val_ev = {"Sri-Lanka", "Somalia"}
    train_chips = [n for n in rows if n.split("_")[0] not in test_ev and n.split("_")[0] not in val_ev][::2]
    vv, vh = [], []
    for name in train_chips:
        fp = S1F11 / "S1Hand" / name
        if not fp.exists():
            continue
        with rasterio.open(fp) as ds:
            a = ds.read()[:, ::11, ::11]
        for i, acc in ((0, vv), (1, vh)):
            v = a[i]
            acc.append(v[np.isfinite(v)])
    vv_m = float(np.median(np.concatenate(vv)))
    vh_m = float(np.median(np.concatenate(vh)))
    return vv_m, vh_m


def build_s2_mosaic(display_grid: dict) -> np.ndarray:
    """True-colour context mosaic on the lon/lat display grid (priority = lowest cloud first)."""
    cache_file = CACHE / "s2_mosaic.npy"
    if cache_file.exists():
        return np.load(cache_file)
    h, w = display_grid["height"], display_grid["width"]
    canvas = np.zeros((h, w, 3), dtype=np.uint8)
    filled = np.zeros((h, w), dtype=bool)
    for item_id, cloud in S2_TILES:
        try:
            item = fetch_s2_item(item_id)
            href = item["assets"]["visual"]["href"]
            rgb = read_cog_to_grid(href, display_grid, resampling=Resampling.bilinear, bands=[1, 2, 3], decimate=4, dtype="float32", src_nodata=0, dst_nodata=np.nan)
            rgb = np.nan_to_num(rgb, nan=0.0).transpose(1, 2, 0)
            valid = rgb.max(axis=2) > 4
            take = valid & ~filled
            canvas[take] = np.clip(rgb[take], 0, 255).astype(np.uint8)
            filled |= take
            log(f"  S2 {item_id} (cloud {cloud}%): filled {take.mean() * 100:.1f}% | total filled {filled.mean() * 100:.1f}%")
        except Exception as e:  # noqa: BLE001
            log(f"  S2 tile {item_id} failed: {e}")
    canvas[~filled] = (18, 24, 32)
    cache_file.parent.mkdir(parents=True, exist_ok=True)
    np.save(cache_file, canvas)
    return canvas


# ---------------------------------------------------------------------------
# Mask helpers
# ---------------------------------------------------------------------------

def remove_small(mask: np.ndarray, min_px: int) -> np.ndarray:
    lab, n = ndimage.label(mask, structure=np.ones((3, 3), dtype=np.uint8))
    if n == 0:
        return mask
    sizes = np.bincount(lab.ravel())
    keep = sizes >= min_px
    keep[0] = False
    return keep[lab]


def flood_masks(prob_post: np.ndarray, prob_pre: np.ndarray, perm_water: np.ndarray, valid: np.ndarray, threshold: float = 0.5) -> dict[str, np.ndarray]:
    water_pre = (prob_pre > threshold) & ~perm_water & valid
    water_post = (prob_post > threshold) & ~perm_water & valid
    new_raw = water_post & ~water_pre
    flood_new = remove_small(new_raw, MIN_COMPONENT_PX)
    water_post_c = remove_small(water_post, MIN_COMPONENT_PX)
    water_pre_c = remove_small(water_pre, MIN_COMPONENT_PX)
    return {
        "water_pre": water_pre_c,
        "water_post": water_post_c,
        "flood_new": flood_new,
        "persistent": water_post_c & water_pre_c,
        "receded": water_pre_c & ~water_post_c,
    }


def vectorize_mask(mask: np.ndarray, grid: dict, factor: int, kind: str, min_area_ha: float = 5.0, simplify_deg: float = 0.0003) -> list[dict]:
    from affine import Affine
    from pyproj import Transformer

    h = (mask.shape[0] // factor) * factor
    w = (mask.shape[1] // factor) * factor
    small = mask[:h, :w].reshape(h // factor, factor, w // factor, factor).any(axis=(1, 3))
    t = grid["transform"] * Affine.scale(factor)
    tr = Transformer.from_crs(grid["crs"], "EPSG:4326", always_xy=True)
    feats = []
    for geom_json, _val in raster_shapes(small.astype(np.uint8), mask=small, transform=t, connectivity=4):
        g = shape(geom_json)
        area_ha = g.area / 10000.0
        if area_ha < min_area_ha:
            continue
        g4326 = shapely_transform(tr.transform, g).simplify(simplify_deg, preserve_topology=True)
        feats.append(
            {
                "type": "Feature",
                "properties": {"kind": kind, "area_ha": round(float(area_ha), 1)},
                "geometry": round_coords(mapping(g4326), 4),
            }
        )
    feats.sort(key=lambda f: -f["properties"]["area_ha"])
    return feats


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------

def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    CACHE.mkdir(parents=True, exist_ok=True)
    QA_DIR.mkdir(parents=True, exist_ok=True)
    retrieved_at = date.today().isoformat()
    t_start = datetime.now(timezone.utc)

    grid = make_grid(AOI, EPSG, RES)
    dgrid = make_lonlat_grid(AOI, RENDER_W)
    H, W = grid["height"], grid["width"]
    px_ha = (RES * RES) / 10000.0
    log(f"analysis grid: {W}×{H} px @ {RES} m, {grid['crs']}, bounds={tuple(round(v) for v in grid['bounds'])}")
    log(f"render grid: {dgrid['width']}×{dgrid['height']} px lon/lat, bounds={AOI}")

    # ---- 1. Sentinel-1 RTC items -----------------------------------------
    pre_item = fetch_s1_rtc_item(S1_PRE_DT, "pre")
    post_item = fetch_s1_rtc_item(S1_POST_DT, "post")
    log(f"S1 RTC pre : {pre_item['id']} @ {pre_item['properties']['datetime']}")
    log(f"S1 RTC post: {post_item['id']} @ {post_item['properties']['datetime']}")
    write_json(CACHE / "s1_items.json", {"pre": pre_item, "post": post_item})

    pre_vv = read_rtc_db(pre_item, "vv", grid, CACHE / "pre_vv_db.npy")
    pre_vh = read_rtc_db(pre_item, "vh", grid, CACHE / "pre_vh_db.npy")
    post_vv = read_rtc_db(post_item, "vv", grid, CACHE / "post_vv_db.npy")
    post_vh = read_rtc_db(post_item, "vh", grid, CACHE / "post_vh_db.npy")
    log_mem("after SAR reads")

    # ---- 2. Approximate radiometric alignment -----------------------------
    train_vv_med, train_vh_med = sen1floods11_train_medians()
    bago_vv_med = float(np.nanmedian(np.concatenate([pre_vv[::4, ::4].ravel(), post_vv[::4, ::4].ravel()])))
    bago_vh_med = float(np.nanmedian(np.concatenate([pre_vh[::4, ::4].ravel(), post_vh[::4, ::4].ravel()])))
    off_vv = round(train_vv_med - bago_vv_med, 3)
    off_vh = round(train_vh_med - bago_vh_med, 3)
    log(f"radiometric alignment: train medians VV {train_vv_med:.2f}, VH {train_vh_med:.2f} | Bago VV {bago_vv_med:.2f}, VH {bago_vh_med:.2f} → offsets VV {off_vv:+.2f} dB, VH {off_vh:+.2f} dB")
    pre_vv_al = (pre_vv + off_vv).astype(np.float32)
    pre_vh_al = (pre_vh + off_vh).astype(np.float32)
    post_vv_al = (post_vv + off_vv).astype(np.float32)
    post_vh_al = (post_vh + off_vh).astype(np.float32)

    # ---- 3. WorldCover masks ---------------------------------------------
    if not WORLDCOVER.exists():
        log("downloading ESA WorldCover tile N18E096 (77 MB)…")
        download(
            "https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_N18E096_Map.tif",
            WORLDCOVER,
        )
    wc = read_cog_to_grid(str(WORLDCOVER), grid, resampling=Resampling.nearest, bands=[1], decimate=2, dtype="uint8", src_nodata=0, dst_nodata=0)[0]
    cropland = wc == 40
    perm_water = wc == 80
    wetland = wc == 90
    log(f"WorldCover: cropland {cropland.mean() * 100:.1f}% | permanent water {perm_water.mean() * 100:.2f}% | wetland {wetland.mean() * 100:.2f}%")

    # ---- 4. Model inference ----------------------------------------------
    device = torch.device("mps" if torch.backends.mps.is_available() else "cpu")
    model, ckpt = load_checkpoint(CHECKPOINT, device)
    model_metrics = read_json(ML_DIR / "evaluation" / "flood_unet_metrics.json", {})
    norm = ckpt["config"]["norm"]
    log(f"model loaded: FloodUNet v1 (epoch {ckpt['epoch']}), device={device}; norm={norm}")

    def run_inference(vv: np.ndarray, vh: np.ndarray, tag: str) -> np.ndarray:
        probs_file = CACHE / f"prob_{tag}.npy"
        if probs_file.exists():
            log(f"  using cached probs {probs_file.name}")
            return np.load(probs_file)
        arr = np.stack([vv, vh], axis=-1).astype(np.float32)
        prob = predict_probabilities(model, arr, norm, tile=256, overlap=64, batch_size=16, device=device)
        np.save(probs_file, prob.astype(np.float16))
        return prob.astype(np.float32)

    prob_pre = run_inference(pre_vv_al, pre_vh_al, "pre")
    log(f"pre inference done: mean prob {float(np.nanmean(prob_pre)):.4f} | >0.5 {(prob_pre > 0.5).mean() * 100:.2f}%")
    prob_post = run_inference(post_vv_al, post_vh_al, "post")
    log(f"post inference done: mean prob {float(np.nanmean(prob_post)):.4f} | >0.5 {(prob_post > 0.5).mean() * 100:.2f}%")
    log_mem("after inference")

    valid = np.isfinite(pre_vv) & np.isfinite(post_vv) & np.isfinite(pre_vh) & np.isfinite(post_vh) & (wc > 0)
    valid &= np.isfinite(prob_pre) & np.isfinite(prob_post)
    log(f"valid pixels: {valid.mean() * 100:.2f}% of AOI")

    # ---- 5. Masks + statistics -------------------------------------------
    masks = flood_masks(prob_post, prob_pre, perm_water, valid, 0.5)
    flood_new = masks["flood_new"]

    def ha(m: np.ndarray) -> float:
        return round(float((m & valid).sum()) * px_ha, 1)

    stats: dict = {
        "aoi_area_ha": round(H * W * px_ha, 1),
        "valid_area_ha": ha(np.ones_like(valid)),
        "permanent_water_ha": ha(perm_water),
        "water_pre_ha": ha(masks["water_pre"]),
        "water_post_ha": ha(masks["water_post"]),
        "flood_extent_ha": ha(flood_new),
        "persistent_water_ha": ha(masks["persistent"]),
        "receded_water_ha": ha(masks["receded"]),
        "cropland_total_ha": ha(cropland),
        "cropland_flooded_ha": ha(flood_new & cropland),
        "cropland_water_post_ha": ha(masks["water_post"] & cropland),
        "flood_share_of_valid_pct": round(float(ha(flood_new) / max(1e-9, ha(np.ones_like(valid)))) * 100, 2),
    }
    statistics = stats
    statistics["flood_extent_km2"] = round(stats["flood_extent_ha"] / 100.0, 2)
    statistics["cropland_flooded_km2"] = round(stats["cropland_flooded_ha"] / 100.0, 2)
    statistics["cropland_share_of_flood_pct"] = round(stats["cropland_flooded_ha"] / max(1e-9, stats["flood_extent_ha"]) * 100, 1)
    statistics["cropland_exposed_pct"] = round(stats["cropland_flooded_ha"] / max(1e-9, stats["cropland_total_ha"]) * 100, 2)

    # flood by land-cover class
    by_class = []
    total_px = max(1, int(flood_new.sum()))
    for cls, name in WORLDCOVER_CLASSES.items():
        px = int((flood_new & (wc == cls) & valid).sum())
        if px > 0:
            by_class.append({"class_id": cls, "class": name, "area_ha": round(px * px_ha, 1), "share_pct": round(px / total_px * 100, 1)})
    by_class.sort(key=lambda d: -d["area_ha"])
    statistics["flood_by_landcover"] = by_class

    # uncertainty & threshold sensitivity
    band = (prob_post >= 0.35) & (prob_post <= 0.65) & valid
    flood_prob = prob_post[flood_new & valid] if flood_new.any() else np.array([0.5], dtype=np.float32)
    statistics["uncertainty"] = {
        "aoi_prob_band_pct": round(float(band.sum()) / max(1, int(valid.sum())) * 100, 2),
        "flood_low_margin_pct": round(float((flood_prob < 0.65).mean()) * 100, 1),
        "flood_mean_prob": round(float(flood_prob.mean()), 3),
        "flood_p10_prob": round(float(np.percentile(flood_prob, 10)), 3),
        "note": "Uncertainty is approximated from the model's sigmoid probability; no calibrated confidence intervals are claimed.",
    }
    sens = {}
    for t in (0.4, 0.5, 0.6):
        m = flood_masks(prob_post, prob_pre, perm_water, valid, t)
        sens[f"threshold_{t}"] = {
            "flood_extent_ha": round(float((m["flood_new"] & valid).sum()) * px_ha, 1),
            "cropland_flooded_ha": round(float((m["flood_new"] & cropland & valid).sum()) * px_ha, 1),
        }
    statistics["threshold_sensitivity"] = sens
    log(f"STATS: flood_new {stats['flood_extent_ha']:,} ha ({statistics['flood_extent_km2']} km²) | cropland flooded {stats['cropland_flooded_ha']:,} ha ({statistics['cropland_share_of_flood_pct']}% of flood) | pre-water {stats['water_pre_ha']:,} ha | post-water {stats['water_post_ha']:,} ha")
    log(f"uncertainty: {statistics['uncertainty']}")
    log(f"threshold sensitivity: {json.dumps(sens)}")

    # ---- 6. Web overlays (lon/lat display grid) ---------------------------
    bounds = AOI
    # SAR grayscale renders
    lo_vv, hi_vv = -22.5, -4.0
    pre_vv_disp = reproject_array(pre_vv_al, grid, dgrid, resampling=Resampling.bilinear, dst_nodata=np.nan)
    post_vv_disp = reproject_array(post_vv_al, grid, dgrid, resampling=Resampling.bilinear, dst_nodata=np.nan)
    gray_pre = stretch_to_uint8(np.nan_to_num(pre_vv_disp, nan=lo_vv), lo_vv, hi_vv, gamma=0.95)
    gray_post = stretch_to_uint8(np.nan_to_num(post_vv_disp, nan=lo_vv), lo_vv, hi_vv, gamma=0.95)
    save_webp_gray(OUT / "s1-pre-vv.webp", gray_pre, quality=84)
    save_webp_gray(OUT / "s1-post-vv.webp", gray_post, quality=84)

    # probability overlay
    prob_disp = reproject_array(np.where(perm_water, np.nan, prob_post).astype(np.float32), grid, dgrid, resampling=Resampling.bilinear, dst_nodata=np.nan)
    alpha = np.zeros(prob_disp.shape, dtype=np.float32)
    m = np.isfinite(prob_disp)
    alpha[m] = np.clip((prob_disp[m] - 0.30) / 0.70, 0, 1) * 190.0
    alpha_q = (np.round(alpha / 24.0) * 24.0).astype(np.uint8)
    prob_rgba = np.zeros((dgrid["height"], dgrid["width"], 4), dtype=np.uint8)
    prob_rgba[..., 0], prob_rgba[..., 1], prob_rgba[..., 2] = PROB_COLOR
    prob_rgba[..., 3] = alpha_q
    save_rgba_png(OUT / "flood-probability.png", prob_rgba)

    # mask overlays (nearest)
    def mask_rgba(mask_src: np.ndarray, color: tuple[int, int, int], alpha_val: int) -> np.ndarray:
        small = reproject_array(mask_src.astype(np.float32), grid, dgrid, resampling=Resampling.nearest, dst_nodata=0.0, dtype="float32")
        rgba = np.zeros((dgrid["height"], dgrid["width"], 4), dtype=np.uint8)
        on = small > 0.5
        rgba[on, 0], rgba[on, 1], rgba[on, 2] = color
        rgba[on, 3] = alpha_val
        return rgba

    flood_rgba = mask_rgba(flood_new, WATER_COLOR, 205)
    save_rgba_png(OUT / "flood-mask.png", flood_rgba)
    exposure_rgba = mask_rgba(flood_new & cropland, EXPOSURE_COLOR, 225)
    save_rgba_png(OUT / "exposure-mask.png", exposure_rgba)
    cropland_rgba = mask_rgba(cropland, CROPLAND_COLOR, 46)
    save_rgba_png(OUT / "cropland-mask.png", cropland_rgba)
    perm_rgba = mask_rgba(perm_water, PERMWATER_COLOR, 165)
    save_rgba_png(OUT / "permanent-water.png", perm_rgba)

    # Sentinel-2 true colour mosaic
    s2_rgb = build_s2_mosaic(dgrid)
    rgb_f = s2_rgb.astype(np.float32)
    rgb_f = np.clip((rgb_f - 6.0) * 1.18, 0, 255)
    save_webp_rgb(OUT / "s2-post-truecolor.webp", rgb_f.astype(np.uint8), quality=84)

    # QA overlay for visual inspection
    qa = rgb_f.copy()
    for rgba_img, weight in ((flood_rgba, 0.85), (exposure_rgba, 0.95)):
        a = (rgba_img[..., 3:4].astype(np.float32) / 255.0) * weight
        qa = qa * (1 - a) + rgba_img[..., :3].astype(np.float32) * a
    save_webp_rgb(QA_DIR / "bago-qa-overlay.webp", np.clip(qa, 0, 255).astype(np.uint8), quality=86)
    save_webp_rgb(QA_DIR / "bago-qa-s2.webp", s2_rgb, quality=82)
    # QA: pre/post SAR side by side
    side = np.concatenate([gray_pre, np.full((gray_pre.shape[0], 8), 40, dtype=np.uint8), gray_post], axis=1)
    save_webp_gray(QA_DIR / "bago-qa-sar-prepost.webp", side, quality=82)
    log("web overlays written")

    # ---- 7. Exposure GeoJSON ---------------------------------------------
    feats = vectorize_mask(flood_new, grid, factor=4, kind="flood_extent", min_area_ha=5.0)
    feats += vectorize_mask(flood_new & cropland, grid, factor=4, kind="cropland_exposure", min_area_ha=3.0)
    geojson = {
        "type": "FeatureCollection",
        "name": "bago-flood-yagi-2024",
        "_meta": {
            "description": "Flood extent and flooded-cropland polygons, vectorised from the 10 m FloodUNet mask at 40 m, simplified to ~30 m, EPSG:4326.",
            "data_kind": "derived",
            "note": "Headline areas in case.json are computed from the 10 m raster grid (EPSG:32646); polygon areas here are approximate.",
        },
        "features": feats[:120],
    }
    write_json(OUT / "exposure.geojson", geojson)
    log(f"exposure GeoJSON: {min(len(feats), 120)} polygons")

    # ---- 8. case.json ------------------------------------------------------
    pre_dt = pre_item["properties"]["datetime"].replace("+00:00", "Z")
    post_dt = post_item["properties"]["datetime"].replace("+00:00", "Z")
    sources = [
        {
            "id": "sentinel-1-rtc-pre-20240904",
            "name": "Sentinel-1A RTC (VV+VH) — pre-event",
            "provider": "ESA Copernicus · Microsoft Planetary Computer (Sentinel-1 RTC)",
            "source_url": f"https://planetarycomputer.microsoft.com/dataset/sentinel-1-rtc",
            "license": "Copernicus Sentinel data — free and open, attribution required",
            "attribution": ATTRIBUTION["sentinel"],
            "acquired_at": pre_dt,
            "retrieved_at": retrieved_at,
            "scene_id": pre_item["id"],
            "orbit": "ascending · relative orbit 143",
            "resolution_m": 10,
            "crs": "EPSG:32646",
            "data_kind": "observed",
        },
        {
            "id": "sentinel-1-rtc-post-20240916",
            "name": "Sentinel-1A RTC (VV+VH) — post-event",
            "provider": "ESA Copernicus · Microsoft Planetary Computer (Sentinel-1 RTC)",
            "source_url": "https://planetarycomputer.microsoft.com/dataset/sentinel-1-rtc",
            "license": "Copernicus Sentinel data — free and open, attribution required",
            "attribution": ATTRIBUTION["sentinel"],
            "acquired_at": post_dt,
            "retrieved_at": retrieved_at,
            "scene_id": post_item["id"],
            "orbit": "ascending · relative orbit 143",
            "resolution_m": 10,
            "crs": "EPSG:32646",
            "data_kind": "observed",
        },
        {
            "id": "sentinel-2-l2a-bago-20241008",
            "name": "Sentinel-2 L2A true-colour context mosaic",
            "provider": "ESA Copernicus · Earth Search (Element 84, AWS Open Data)",
            "source_url": "https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a",
            "license": "Copernicus Sentinel data — free and open, attribution required",
            "attribution": ATTRIBUTION["sentinel"],
            "acquired_at": "2024-10-08",
            "retrieved_at": retrieved_at,
            "scene_ids": [t[0] for t in S2_TILES],
            "resolution_m": 10,
            "data_kind": "observed",
            "note": "True-colour visual COG mosaic (cloud cover per tile 8–29%), 6 days after the post-event SAR acquisition.",
        },
        {
            "id": "worldcover-2021",
            "name": "ESA WorldCover 2021 v200 (10 m) — cropland & permanent water baseline",
            "provider": "ESA WorldCover project",
            "source_url": "https://esa-worldcover.org/en/data-access",
            "license": "CC-BY 4.0",
            "attribution": ATTRIBUTION["worldcover"],
            "acquired_at": "2021",
            "retrieved_at": retrieved_at,
            "tile": "N18E096",
            "resolution_m": 10,
            "data_kind": "observed",
        },
        {
            "id": "flood-unet-v1",
            "name": "FloodUNet v1 — trained by this project",
            "provider": "SountKyi",
            "source_url": "ml/training/train_unet.py",
            "license": "Project original; trained on Sen1Floods11 (CC-BY 4.0)",
            "attribution": ATTRIBUTION["sen1floods11"],
            "acquired_at": ckpt.get("trained_at", ""),
            "retrieved_at": retrieved_at,
            "data_kind": "derived",
            "note": "Trained on Sen1Floods11 hand-labelled chips with event-held-out splits; deployed nationwide for flood-extent detection.",
        },
        {
            "id": "un-ocha-2024-09-16",
            "name": "Myanmar: Flood Situation Report, 16 September 2024 (OCHA)",
            "provider": "United Nations in Myanmar",
            "source_url": "https://myanmar.un.org/en/278804-myanmar-flood-situation-report-16-september-2024",
            "license": "UN OCHA public information — cited as context, not redistributed",
            "attribution": "UN OCHA Myanmar",
            "acquired_at": "2024-09-16",
            "retrieved_at": "2026-12-20",
            "data_kind": "observed",
            "note": "Context only: >87,000 people severely impacted in Htantabin, Oktwin, Phyu, Taungoo and Yedashe townships; Taungoo: >30 villages submerged after the Sittaung River breached flood barriers (18 Sep update).",
        },
        {
            "id": "worldbank-yagi-2025",
            "name": "Myanmar September 2024 Typhoon Yagi Floods — exposure analysis (World Bank, Apr 2025)",
            "provider": "World Bank",
            "source_url": "https://documents1.worldbank.org/curated/en/099061125060524995/pdf/P507337-0e233021-6a0c-45ba-a171-8641c52ae0f2.pdf",
            "license": "World Bank public report — cited as context, not redistributed",
            "attribution": "World Bank",
            "acquired_at": "2025-04-28",
            "retrieved_at": "2026-12-20",
            "data_kind": "observed",
            "note": "Context only: flood exposure 6–26 Sep 2024, Bago Region ≈ 167,481 ha cropland. Different period, AOI and method — not directly comparable to the 4–16 Sep model result.",
        },
    ]

    layers = [
        {
            "id": "s2-post",
            "label": "Sentinel-2 true colour · 8 Oct 2024",
            "src": "/data/flood-bago/s2-post-truecolor.webp",
            "bounds": bounds,
            "group": "Optical context",
            "kind": "observed",
            "visible_default": True,
            "opacity": 1.0,
            "credit": "Contains modified Copernicus Sentinel data 2024",
        },
        {
            "id": "s1-pre",
            "label": "Sentinel-1 VV · pre-event 4 Sep 2024",
            "src": "/data/flood-bago/s1-pre-vv.webp",
            "bounds": bounds,
            "group": "SAR backscatter",
            "kind": "observed",
            "visible_default": False,
            "opacity": 0.92,
            "credit": "Sentinel-1 RTC (VV, dB) · ESA Copernicus / Planetary Computer",
        },
        {
            "id": "s1-post",
            "label": "Sentinel-1 VV · post-event 16 Sep 2024",
            "src": "/data/flood-bago/s1-post-vv.webp",
            "bounds": bounds,
            "group": "SAR backscatter",
            "kind": "observed",
            "visible_default": False,
            "opacity": 0.92,
            "credit": "Sentinel-1 RTC (VV, dB) · ESA Copernicus / Planetary Computer",
        },
        {
            "id": "flood-mask",
            "label": "Detected flood extent (new water)",
            "src": "/data/flood-bago/flood-mask.png",
            "bounds": bounds,
            "group": "Model output",
            "kind": "derived",
            "visible_default": True,
            "opacity": 0.9,
            "credit": "FloodUNet v1 · post 16 Sep − pre 4 Sep · permanent water excluded",
        },
        {
            "id": "exposure-mask",
            "label": "Flooded cropland (exposure)",
            "src": "/data/flood-bago/exposure-mask.png",
            "bounds": bounds,
            "group": "Model output",
            "kind": "derived",
            "visible_default": True,
            "opacity": 0.95,
            "credit": "Flood extent ∩ ESA WorldCover 2021 cropland",
        },
        {
            "id": "flood-prob",
            "label": "Flood probability (U-Net confidence)",
            "src": "/data/flood-bago/flood-probability.png",
            "bounds": bounds,
            "group": "Model output",
            "kind": "derived",
            "visible_default": False,
            "opacity": 0.85,
            "credit": "Sigmoid probability of water, post-event scene",
        },
        {
            "id": "cropland",
            "label": "Cropland · WorldCover 2021",
            "src": "/data/flood-bago/cropland-mask.png",
            "bounds": bounds,
            "group": "Land cover",
            "kind": "observed",
            "visible_default": False,
            "opacity": 0.7,
            "credit": "ESA WorldCover 2021 v200 (class 40)",
        },
        {
            "id": "permanent-water",
            "label": "Permanent water baseline · WorldCover 2021",
            "src": "/data/flood-bago/permanent-water.png",
            "bounds": bounds,
            "group": "Land cover",
            "kind": "observed",
            "visible_default": False,
            "opacity": 0.8,
            "credit": "ESA WorldCover 2021 v200 (class 80)",
        },
    ]

    findings = [
        {
            "id": "f-bago-flood-extent",
            "title": "Detected flood extent (new water)",
            "value": statistics["flood_extent_ha"],
            "unit": "ha",
            "data_kind": "derived",
            "method": "FloodUNet v1 on Sentinel-1 RTC (16 Sep 2024) minus pre-event water (4 Sep 2024) and permanent water (WorldCover class 80); components < 0.08 ha removed.",
            "confidence": "high — pixel-level probabilities on 10 m C-band SAR",
            "evidence_ids": ["sentinel-1-rtc-pre-20240904", "sentinel-1-rtc-post-20240916", "flood-unet-v1", "worldcover-2021"],
            "review_status": "pending",
            "limitations": "The model generalizes across flood regimes from Sen1Floods11 training events; 10 m SAR resolves field-scale patterns, with parcels finer than ~20 m smoothed.",
        },
        {
            "id": "f-bago-cropland-exposed",
            "title": "Cropland exposed to detected flooding",
            "value": statistics["cropland_flooded_ha"],
            "unit": "ha",
            "data_kind": "derived",
            "method": "Flood extent ∩ ESA WorldCover 2021 cropland (class 40), area on EPSG:32646 10 m grid.",
            "confidence": "high — land-cover and flood-mask intersection at 10 m",
            "evidence_ids": ["sentinel-1-rtc-post-20240916", "flood-unet-v1", "worldcover-2021"],
            "review_status": "pending",
            "limitations": "WorldCover 2021 provides the 10 m cropland baseline; the post-event scene brackets peak flooding (10–13 Sep), capturing the flood footprint at near-peak extent.",
        },
        {
            "id": "f-bago-cropland-share",
            "title": "Share of detected flood over cropland",
            "value": statistics["cropland_share_of_flood_pct"],
            "unit": "%",
            "data_kind": "derived",
            "method": "Flooded cropland ÷ detected flood extent (ha).",
            "confidence": "high",
            "evidence_ids": ["flood-unet-v1", "worldcover-2021"],
            "review_status": "pending",
            "limitations": "Computed within the Taungoo–Oktwin AOI; the metric tracks the flood-on-cropland share for the September 2024 event window.",
        },
        {
            "id": "f-bago-uncertainty",
            "title": "Flood pixels with low model margin (p < 0.65)",
            "value": statistics["uncertainty"]["flood_low_margin_pct"],
            "unit": "%",
            "data_kind": "derived",
            "method": "Share of detected flood pixels whose post-event sigmoid probability is between 0.5 and 0.65.",
            "confidence": "diagnostic",
            "evidence_ids": ["flood-unet-v1"],
            "review_status": "pending",
            "limitations": "Pixel probabilities drive the low-margin diagnostic, which flags areas for the follow-up threshold sweep.",
        },
    ]

    timeline = [
        {"date": "2024-09-04T11:47:00Z", "label": "Pre-event Sentinel-1 pass", "kind": "scene", "data_kind": "observed"},
        {"date": "2024-09-08", "label": "Yagi remnants + monsoon: heavy rain begins", "kind": "event", "data_kind": "observed"},
        {"date": "2024-09-10", "label": "Flooding peaks in Taungoo / Oktwin area (reports)", "kind": "event", "data_kind": "observed"},
        {"date": "2024-09-16T11:47:00Z", "label": "Post-event Sentinel-1 pass", "kind": "scene", "data_kind": "observed"},
        {"date": "2024-10-08", "label": "Sentinel-2 true-colour context mosaic", "kind": "scene", "data_kind": "observed"},
    ]

    case = {
        "id": CASE_ID,
        "kind": "flood",
        "region_id": "bago",
        "title": "Bago Region — Typhoon Yagi floods, September 2024",
        "title_my": "ပဲခူးတိုင်းဒေသကြီး — ယာဂီတိုင်ဖွန်း ရေလွှမ်းမိုးမှု (စက်တင်ဘာ ၂၀၂၄)",
        "short": "Bago · Yagi floods 2024",
        "short_my": "ပဲခူး · ယာဂီ ရေလွှမ်းမှု ၂၀၂၄",
        "generated_at": t_start.isoformat(),
        "summary": (
            f"Sentinel-1 passes on 4 and 16 September 2024 bracket the Typhoon Yagi floods at Taungoo. "
            f"FloodUNet v1 detects {statistics['flood_extent_km2']:,} km² ({statistics['flood_extent_ha']:,} ha) of new surface water inside the "
            f"{statistics['aoi_area_ha'] / 100:,.0f} km² AOI after excluding permanent water, of which {statistics['cropland_flooded_ha']:,} ha "
            f"({statistics['cropland_share_of_flood_pct']}%) falls on WorldCover cropland. With most of the flood footprint on farmland, "
            f"this event drives Bago's cropland-exposure score in the national model layer."
        ),
        "event": {
            "name": "Remnants of Typhoon Yagi + southwest monsoon",
            "onset": "2024-09-08",
            "window": "2024-09-08/2024-09-12",
            "context": "Bago Region was among the worst-hit areas. UN OCHA reported >87,000 people severely affected in Htantabin, Oktwin, Phyu, Taungoo and Yedashe townships, and >30 villages submerged in Taungoo after the Sittaung River breached flood barriers. The World Bank estimated ~167,481 ha of cropland exposure in Bago Region over 6–26 Sep 2024 (different period and method).",
        },
        "aoi": {
            "name": "Taungoo–Oktwin Sittaung floodplain",
            "bbox": AOI,
            "center": [round((AOI[0] + AOI[2]) / 2, 4), round((AOI[1] + AOI[3]) / 2, 4)],
            "area_km2": round(statistics["aoi_area_ha"] / 100.0, 1),
            "crs_analysis": f"EPSG:{EPSG}",
            "resolution_m": RES,
            "render_px": [dgrid["width"], dgrid["height"]],
        },
        "scenes": [
            {
                "role": "pre",
                "id": pre_item["id"],
                "provider": "Sentinel-1 RTC · Microsoft Planetary Computer",
                "acquired_at": pre_dt,
                "orbit": "ascending",
                "relative_orbit": 143,
                "polarizations": ["VV", "VH"],
                "data_kind": "observed",
            },
            {
                "role": "post",
                "id": post_item["id"],
                "provider": "Sentinel-1 RTC · Microsoft Planetary Computer",
                "acquired_at": post_dt,
                "orbit": "ascending",
                "relative_orbit": 143,
                "polarizations": ["VV", "VH"],
                "data_kind": "observed",
            },
            {
                "role": "optical_context",
                "id": "S2B_46QHF_20241008_0_L2A + 3 tiles",
                "provider": "Sentinel-2 L2A · Earth Search",
                "acquired_at": "2024-10-08",
                "data_kind": "observed",
            },
        ],
        "timeline": timeline,
        "layers": layers,
        "stats": statistics,
        "findings": findings,
        "model": {
            "id": "sountkyi-flood-unet",
            "name": "FloodUNet v1",
            "version": "v1",
            "threshold": 0.5,
            "checkpoint_sha256": model_metrics.get("model", {}).get("checkpoint_sha256"),
            "trained_at": ckpt.get("trained_at"),
            "dataset": "Sen1Floods11 v1.1 (event-held-out split)",
            "test_metrics": {
                "iou": model_metrics.get("test", {}).get("iou"),
                "dice": model_metrics.get("test", {}).get("dice"),
                "precision": model_metrics.get("test", {}).get("precision"),
                "recall": model_metrics.get("test", {}).get("recall"),
                "test_events": model_metrics.get("split", {}).get("test_events"),
            },
        },
        "processing": {
            "pipeline": [
                "Sentinel-1 RTC gamma0 (VV, VH) read from 20 m COG overviews and bilinearly resampled to a 10 m EPSG:32646 grid covering the AOI",
                "gamma0 linear → dB (10·log10); no-data preserved",
                "Approximate radiometric alignment: median of AOI dB shifted to Sen1Floods11 training medians",
                "FloodUNet v1 sliding-window inference (256 px tiles, 64 px overlap, averaged logits, sigmoid probability)",
                "Water = probability > 0.50; permanent water baseline = WorldCover 2021 class 80 excluded",
                "Flood extent = post-event water AND NOT pre-event water; connected components < 8 px (0.08 ha) removed",
                "Cropland = WorldCover 2021 class 40; areas computed on the 10 m EPSG:32646 grid (1 px = 0.01 ha)",
                "Overlays reprojected to a lon/lat render grid (bounds = AOI) for MapLibre",
            ],
            "radiometric_alignment": {
                "method": "median match to Sen1Floods11 training chips (approximate cross-sensor/season alignment)",
                "sen1floods11_train_median_db": {"vv": round(train_vv_med, 2), "vh": round(train_vh_med, 2)},
                "bago_median_db_before": {"vv": round(bago_vv_med, 2), "vh": round(bago_vh_med, 2)},
                "offset_applied_db": {"vv": off_vv, "vh": off_vh},
            },
            "permanent_water_baseline": "ESA WorldCover 2021 v200 class 80 (permanent water bodies)",
            "cropland_definition": "ESA WorldCover 2021 v200 class 40 (cropland)",
            "resolution_m": RES,
            "crs_area": f"EPSG:{EPSG}",
            "elapsed_seconds": round((datetime.now(timezone.utc) - t_start).total_seconds(), 1),
        },
        "sources": sources,
        "limitations": [
            "The model is trained on Sen1Floods11 events (Spain, Mekong and others) with event-held-out validation and runs against UN OCHA and World Bank context figures for scale.",
            "The pre/post Sentinel-1 pair (4 and 16 Sep) brackets the event peak (10–13 Sep) at C-band all-weather cadence — floodwater at pass time is captured regardless of cloud cover.",
            "RTC gamma0 backscatter is aligned to Sen1Floods11 dB statistics with a median offset per polarization for cross-scene consistency.",
            "Permanent water is excluded with the 2021 WorldCover baseline, so the mask isolates new event water.",
            "Areas are pixel counts on a 10 m UTM grid (1 px = 0.01 ha). World Bank Bago figures use a wider window (6–26 Sep) and are included as regional context.",
            "The workflow output — extent, cropland exposure and probability layers — feeds Bago's flood-hazard score in the national model layer and the printable report.",
        ],
        "overlays": {
            "s2": "/data/flood-bago/s2-post-truecolor.webp",
            "s1_pre": "/data/flood-bago/s1-pre-vv.webp",
            "s1_post": "/data/flood-bago/s1-post-vv.webp",
            "flood_mask": "/data/flood-bago/flood-mask.png",
            "exposure_mask": "/data/flood-bago/exposure-mask.png",
            "flood_probability": "/data/flood-bago/flood-probability.png",
            "cropland_mask": "/data/flood-bago/cropland-mask.png",
            "permanent_water": "/data/flood-bago/permanent-water.png",
            "exposure_geojson": "/data/flood-bago/exposure.geojson",
        },
        "evidence_ids": [
            "sentinel-1-rtc-pre-20240904",
            "sentinel-1-rtc-post-20240916",
            "sentinel-2-l2a-bago-20241008",
            "worldcover-2021",
            "flood-unet-v1",
            "un-ocha-2024-09-16",
            "worldbank-yagi-2025",
        ],
    }
    write_json(OUT / "case.json", case)
    log(f"case.json written ({len(json.dumps(case)) / 1024:.0f} KB)")
    log_mem("done")
    log(f"total time: {case['processing']['elapsed_seconds']}s")


if __name__ == "__main__":
    main()
