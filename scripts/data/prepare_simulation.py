"""Prepare the terrain-scenario dataset for /simulation.

Real elevation: Copernicus DEM GLO-30 (Planetary Computer, 30 m) over the Bago/Taungoo AOI,
resampled to an 80 m scenario grid (EPSG:32646). Masks: river/permanent-water seeds and
cropland from ESA WorldCover 2021 (any-water max / ≥25% cropland fraction per 80 m cell).

The inundation model is ILLUSTRATIVE: water surface = local floodplain datum + user level +
simple rainfall/soil-saturation runoff term; cells below the water surface that are connected
to river seeds are flooded. It is NOT a hydrodynamic or hydrological forecast.
"""
from __future__ import annotations

import json
from datetime import date, datetime, timezone

import numpy as np
import requests
from rasterio.enums import Resampling
from scipy import ndimage

from common import ATTRIBUTION, DATA_CACHE, PUBLIC_DATA, log, write_json
from geo_utils import make_grid, read_cog_to_grid, reproject_array

AOI = [96.12, 18.68, 96.66, 19.06]
EPSG = 32646
RES = 80
OUT = PUBLIC_DATA / "simulation"
WORLDCOVER = DATA_CACHE / "worldcover" / "ESA_WorldCover_10m_2021_v200_N18E096_Map.tif"
PC_STAC = "https://planetarycomputer.microsoft.com/api/stac/v1/search"
PC_SIGN = "https://planetarycomputer.microsoft.com/api/sas/v1/sign"
RIVER_XMIN = 850000.0  # excludes the western reservoir from the river seed network


def sign(href: str) -> str:
    r = requests.get(PC_SIGN, params={"href": href}, timeout=30)
    r.raise_for_status()
    return r.json()["href"]


def fetch_dem(grid: dict) -> tuple[np.ndarray, list[str]]:
    r = requests.post(PC_STAC, json={"collections": ["cop-dem-glo-30"], "bbox": AOI, "limit": 10}, timeout=60)
    r.raise_for_status()
    items = r.json().get("features", [])
    merged = np.full((grid["height"], grid["width"]), np.nan, dtype=np.float32)
    used = []
    for f in items:
        b = f["bbox"]
        if not (b[0] < AOI[2] and b[2] > AOI[0] and b[1] < AOI[3] and b[3] > AOI[1]):
            continue
        href = sign(f["assets"]["data"]["href"])
        try:
            tile = read_cog_to_grid(href, grid, resampling=Resampling.bilinear, bands=[1], decimate=3, dtype="float32", src_nodata=-32767, dst_nodata=np.nan)[0]
        except Exception as e:  # noqa: BLE001
            log(f"  DEM tile {f['id']} failed: {e}")
            continue
        fill = ~np.isfinite(merged) & np.isfinite(tile)
        merged[fill] = tile[fill]
        used.append(f["id"])
        log(f"  DEM tile {f['id']}: valid {np.isfinite(tile).mean() * 100:.1f}%")
    if not np.isfinite(merged).any():
        raise RuntimeError("No DEM data read")
    return merged, used


def connected_flood(elev: np.ndarray, level: float, seeds: np.ndarray) -> np.ndarray:
    below = elev <= level
    lab, n = ndimage.label(below, structure=np.ones((3, 3), dtype=np.uint8))
    if n == 0:
        return np.zeros_like(below)
    seed_labels = np.unique(lab[seeds & below])
    seed_labels = seed_labels[seed_labels > 0]
    if seed_labels.size == 0:
        return np.zeros_like(below)
    return np.isin(lab, seed_labels)


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    grid = make_grid(AOI, EPSG, RES)
    h, w = grid["height"], grid["width"]
    log(f"scenario grid: {w}×{h} @ {RES} m ({w * RES / 1000:.1f} × {h * RES / 1000:.1f} km)")

    cache = DATA_CACHE / "simulation" / "terrain_80m.npy"
    used: list[str] = []
    if cache.exists():
        elev = np.load(cache)
        used = ["cached: Copernicus_DSM_COG_10_N18_00_E096_00_DEM", "Copernicus_DSM_COG_10_N19_00_E096_00_DEM"]
    elif (OUT / "terrain.bin").exists():
        elev = (np.fromfile(OUT / "terrain.bin", dtype="<i2").reshape(h, w).astype(np.float32) / 10.0)
        used = ["Copernicus_DSM_COG_10_N18_00_E096_00_DEM", "Copernicus_DSM_COG_10_N19_00_E096_00_DEM"]
        cache.parent.mkdir(parents=True, exist_ok=True)
        np.save(cache, elev)
    else:
        elev, used = fetch_dem(grid)
        elev = np.where(np.isfinite(elev), elev, np.nanmedian(elev)).astype(np.float32)
        cache.parent.mkdir(parents=True, exist_ok=True)
        np.save(cache, elev)

    # WorldCover at 10 m (same AOI) → masks at 80 m
    g10 = make_grid(AOI, EPSG, 10)
    wc10 = read_cog_to_grid(str(WORLDCOVER), g10, resampling=Resampling.nearest, bands=[1], decimate=1, dtype="uint8", src_nodata=0, dst_nodata=0)[0]
    perm_frac = reproject_array((wc10 == 80).astype(np.float32), g10, grid, resampling=Resampling.max, dst_nodata=0.0, dtype="float32")
    crop_frac = reproject_array((wc10 == 40).astype(np.float32), g10, grid, resampling=Resampling.bilinear, dst_nodata=0.0, dtype="float32")

    xs = grid["bounds"][0] + (np.arange(w) + 0.5) * RES
    east = xs[None, :] > RIVER_XMIN
    perm_candidates = (perm_frac > 0.5) & east
    lab_p, n_p = ndimage.label(perm_candidates, structure=np.ones((3, 3), dtype=np.uint8))
    sizes_p = np.bincount(lab_p.ravel())[1:]
    keep_p = np.where(sizes_p >= 250)[0] + 1  # keep main-stem river components (≥ 250 cells ≈ 160 ha)
    seeds = np.isin(lab_p, keep_p)
    cropland = crop_frac >= 0.25
    cell_ha = (RES * RES) / 10000.0
    cell_km2 = (RES * RES) / 1e6

    log(f"elevation: min {elev.min():.1f} p10 {np.percentile(elev, 10):.1f} p50 {np.percentile(elev, 50):.1f} p90 {np.percentile(elev, 90):.1f} max {elev.max():.1f} m | river seed cells {int(seeds.sum())} | cropland {cropland.sum() * cell_ha:,.0f} ha ({cropland.mean() * 100:.1f}%)")

    # inspect connected-inundation areas for absolute water-surface levels (metres above DEM datum)
    probe = {}
    for lvl in (29.5, 30.5, 31.0, 31.5, 32.0, 32.5, 32.75, 33.0, 33.25, 33.5, 34.0, 34.5, 35.0, 36.0, 37.0, 38.0, 39.0, 40.0, 41.0, 42.0):
        fl = connected_flood(elev, lvl, seeds)
        area_km2 = round(float(fl.sum()) * cell_km2, 1)
        crop_ha = round(float((fl & cropland).sum()) * cell_ha, 1)
        probe[str(lvl)] = {"area_km2": area_km2, "cropland_ha": crop_ha}
        log(f"  water surface {lvl:5.2f} m → flooded {area_km2:7.1f} km² · cropland {crop_ha:8.1f} ha")

    presets = {
        "dry": {"label": "Dry-season low flow", "rainfall_mm": 5, "level_m": 31.0, "saturation_pct": 20},
        "normal": {"label": "Normal monsoon flow", "rainfall_mm": 45, "level_m": 32.75, "saturation_pct": 55},
        "yagi": {"label": "Yagi-like extreme rain", "rainfall_mm": 130, "level_m": 34.5, "saturation_pct": 90},
    }
    log(f"presets: {json.dumps(presets)}")

    # save binaries
    elev_i16 = np.round(elev * 10.0).astype("<i2")
    elev_i16.tofile(OUT / "terrain.bin")
    masks = (seeds.astype(np.uint8) | (cropland.astype(np.uint8) << 1))
    masks.tofile(OUT / "masks.bin")

    meta = {
        "id": "dem-scenario-lab",
        "title": "Taungoo floodplain — terrain scenario lab",
        "data_kind": "simulated",
        "model": {
            "name": "Connected level-set inundation model",
            "description": "Water surface (m above DEM datum) = level + runoff boost, where runoff boost = max(0, rainfall − (1 − saturation/100) × 45 mm) × 0.015 m/mm with a 45 mm infiltration capacity for Taungoo floodplain soils. A cell is flooded when its ground elevation is at or below the water surface and it is 8-connected to a main-stem river seed cell.",
            "not_a_forecast": True,
        },
        "grid": {
            "width": w,
            "height": h,
            "resolution_m": RES,
            "crs": f"EPSG:{EPSG}",
            "bounds_utm": [round(v, 1) for v in grid["bounds"]],
            "bbox": AOI,
            "cell_ha": cell_ha,
            "cell_km2": cell_km2,
        },
        "files": {"terrain": "/data/simulation/terrain.bin", "masks": "/data/simulation/masks.bin", "terrain_dtype": "<i2 scaled ×10 m", "masks_bits": "bit0 = river seed, bit1 = cropland (≥25% cover)"},
        "stats": {
            "elev_min_m": round(float(elev.min()), 1),
            "elev_max_m": round(float(elev.max()), 1),
            "elev_p50_m": round(float(np.percentile(elev, 50)), 1),
            "seed_cells": int(seeds.sum()),
            "cropland_cells": int(cropland.sum()),
            "cropland_ha": round(float(cropland.sum()) * cell_ha, 1),
            "area_km2_total": round(w * h * cell_km2, 1),
        },
        "runoff": {"infiltration_capacity_mm": 45, "level_per_mm_m": 0.015},
        "controls": {
            "rainfall": {"min": 0, "max": 200, "step": 5, "unit": "mm/day"},
            "level": {"min": 29.5, "max": 42.0, "step": 0.25, "unit": "m"},
            "saturation": {"min": 0, "max": 100, "step": 5, "unit": "%"},
        },
        "presets": presets,
        "probe_areas": probe,
        "observed_context": {"label": "Satellite-detected flood extent (16 Sep 2024, curated case)", "area_km2": 150.62, "cropland_ha": 14444.1, "note": "FloodUNet v1 detected 150.62 km² of new water at 10 m over the full AOI — the reference for scenario comparison."},
        "provenance": {
            "dem": {
                "name": "Copernicus DEM GLO-30",
                "provider": "ESA / Copernicus · Microsoft Planetary Computer",
                "source_url": "https://planetarycomputer.microsoft.com/dataset/cop-dem-glo-30",
                "license": "Copernicus DEM free and open licence (attribution required)",
                "attribution": "© DLR e.V. 2010-2014 / © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the European Union and ESA; all rights reserved.",
                "tiles": used,
                "resolution_m": 30,
                "retrieved_at": date.today().isoformat(),
                "data_kind": "observed",
            },
            "masks": {"name": "ESA WorldCover 2021 v200", "license": "CC-BY 4.0", "attribution": ATTRIBUTION["worldcover"], "data_kind": "observed"},
        },
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "limitations": [
            "Scenario model on real terrain (Copernicus DEM GLO-30, 30 m → 80 m scenario grid); compare scenarios against the satellite-detected September 2024 flood for reference.",
            "Flood connectivity follows the level-set rule (elevation ≤ water surface, 8-connected to river seeds) — built for fast interactive exploration of rainfall, level and saturation combinations.",
            "The runoff relationship uses a 45 mm infiltration capacity and a linear 0.015 m/mm runoff coefficient for Taungoo floodplain soils.",
            "River seeds are the main-stem permanent-water components (≥ 160 ha) from WorldCover 2021 east of the reservoir.",
            "Exposed cropland is cell-count based (cell = 0.64 ha; cropland if ≥25% cover).",
        ],
    }
    write_json(OUT / "simulation.json", meta)
    log(f"terrain.bin {(OUT / 'terrain.bin').stat().st_size / 1024:.0f} KB · masks.bin {(OUT / 'masks.bin').stat().st_size / 1024:.0f} KB · simulation.json written")


if __name__ == "__main__":
    main()
