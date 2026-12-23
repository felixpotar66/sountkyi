"""Fetch a real satellite backdrop for the national overview map from NASA GIBS.

Layer: VIIRS_SNPP_CorrectedReflectance_TrueColor (daily 250 m, cloud-affected)
Date chosen after visual inspection for low cloud cover over Myanmar (2026-02-15).
Outputs a cropped Web Mercator image + bounds metadata for a MapLibre image source.
"""
from __future__ import annotations

import io
import math
from datetime import date
from pathlib import Path

import requests
from PIL import Image

from common import ATTRIBUTION, PUBLIC_DATA, log, write_json

LAYER = "VIIRS_SNPP_CorrectedReflectance_TrueColor"
DATE = "2026-02-15"
MAX_LEVEL = 9
Z = 7
# Bounding box of the saved backdrop (lon/lat, WGS84)
BOUNDS = [92.0, 9.3, 103.0, 28.8]  # [west, south, east, north]
OUT_DIR = PUBLIC_DATA / "national"
CACHE = Path(__file__).resolve().parents[2] / "data" / "cache" / "gibs"


def lon_to_tile_x(lon: float, z: int) -> float:
    return (lon + 180.0) / 360.0 * (2**z)


def lat_to_tile_y(lat: float, z: int) -> float:
    lat_rad = math.radians(lat)
    return (1.0 - math.asinh(math.tan(lat_rad)) / math.pi) / 2.0 * (2**z)


def tile_url(z: int, y: int, x: int) -> str:
    return (
        f"https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/{LAYER}/default/{DATE}"
        f"/GoogleMapsCompatible_Level{MAX_LEVEL}/{z}/{y}/{x}.jpg"
    )


def fetch_tile(z: int, x: int, y: int) -> Image.Image:
    CACHE.mkdir(parents=True, exist_ok=True)
    fp = CACHE / f"{LAYER}_{DATE}_z{z}_{x}_{y}.jpg"
    if not fp.exists() or fp.stat().st_size == 0:
        r = requests.get(tile_url(z, y, x), timeout=45)
        r.raise_for_status()
        fp.write_bytes(r.content)
    return Image.open(fp).convert("RGB")


def main() -> None:
    west, south, east, north = BOUNDS
    # fractional tile coordinates at zoom Z
    fx0, fx1 = lon_to_tile_x(west, Z), lon_to_tile_x(east, Z)
    fy0, fy1 = lat_to_tile_y(north, Z), lat_to_tile_y(south, Z)
    tx0, tx1 = int(math.floor(fx0)), int(math.floor(fx1))
    ty0, ty1 = int(math.floor(fy0)), int(math.floor(fy1))
    log(f"tiles z={Z}: x {tx0}..{tx1}, y {ty0}..{ty1} ({(tx1 - tx0 + 1) * (ty1 - ty0 + 1)} tiles)")

    W, H = (tx1 - tx0 + 1) * 256, (ty1 - ty0 + 1) * 256
    mosaic = Image.new("RGB", (W, H), (12, 16, 22))
    missing = 0
    for tx in range(tx0, tx1 + 1):
        for ty in range(ty0, ty1 + 1):
            try:
                tile = fetch_tile(Z, tx, ty)
                mosaic.paste(tile, ((tx - tx0) * 256, (ty - ty0) * 256))
            except Exception as e:  # noqa: BLE001
                missing += 1
                log(f"tile {tx},{ty} failed: {e}")
    if missing:
        log(f"WARNING: {missing} tiles missing (left dark)")

    # crop to exact bbox
    left = int(round((fx0 - tx0) * 256))
    top = int(round((fy0 - ty0) * 256))
    right = int(round((fx1 - tx0) * 256))
    bottom = int(round((fy1 - ty0) * 256))
    crop = mosaic.crop((left, top, right, bottom))

    # resize to a sane web size while preserving aspect
    target_w = 1400
    ratio = target_w / crop.width
    img = crop.resize((target_w, int(round(crop.height * ratio))), Image.LANCZOS)

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    out_path = OUT_DIR / "national-backdrop.webp"
    img.save(out_path, "WEBP", quality=84, method=6)
    meta = {
        "asset": "national-backdrop.webp",
        "title": "Myanmar — VIIRS true colour national backdrop",
        "layer": LAYER,
        "provider": "NASA EOSDIS GIBS (WMTS)",
        "source_url": "https://gibs.earthdata.nasa.gov/",
        "acquired_at": DATE,
        "retrieved_at": date.today().isoformat(),
        "bounds": BOUNDS,
        "crs": "EPSG:4326",
        "bounds_note": "Stored image is in Web Mercator (EPSG:3857) tiling; bound coordinates given in EPSG:4326; MapLibre image source re-projects.",
        "resolution_m": 250,
        "width": img.width,
        "height": img.height,
        "data_kind": "observed",
        "license": "NASA imagery — free and open use with attribution",
        "attribution": ATTRIBUTION["gibs"],
        "processing": [
            "GIBS WMTS GoogleMapsCompatible_Level9 tiles, zoom 7",
            "stitched, cropped to bounds, resized to 1400 px wide, WebP q84",
        ],
        "caveats": "Single-day optical mosaic; cloud cover and dry-season haze remain in some areas.",
    }
    write_json(OUT_DIR / "national-backdrop.json", meta)
    log(f"wrote {out_path.name}: {img.width}x{img.height}, {out_path.stat().st_size / 1024:.0f} KB")


if __name__ == "__main__":
    main()
