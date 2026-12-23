"""Shared geospatial helpers (grids, COG windowed reads, reprojection, rendering)."""
from __future__ import annotations

import math
from pathlib import Path
from typing import Any

import numpy as np
import rasterio
from affine import Affine
from PIL import Image
from pyproj import Transformer
from rasterio.enums import Resampling
from rasterio.transform import from_bounds, from_origin
from rasterio.warp import reproject, transform_bounds
from rasterio.windows import Window, from_bounds as win_from_bounds, intersection as win_intersection

from common import log


# ---------------------------------------------------------------------------
# Grids
# ---------------------------------------------------------------------------

def make_grid(aoi: list[float], epsg: int, res: float) -> dict[str, Any]:
    """Build a north-up analysis grid in a projected CRS covering a lon/lat AOI bbox."""
    tr = Transformer.from_crs("EPSG:4326", f"EPSG:{epsg}", always_xy=True)
    xs, ys = [], []
    for lon in (aoi[0], aoi[2]):
        for lat in (aoi[1], aoi[3]):
            x, y = tr.transform(lon, lat)
            xs.append(x)
            ys.append(y)
    xmin = math.floor(min(xs) / res) * res
    xmax = math.ceil(max(xs) / res) * res
    ymin = math.floor(min(ys) / res) * res
    ymax = math.ceil(max(ys) / res) * res
    width = int(round((xmax - xmin) / res))
    height = int(round((ymax - ymin) / res))
    return {
        "crs": f"EPSG:{epsg}",
        "res": res,
        "transform": from_origin(xmin, ymax, res, res),
        "width": width,
        "height": height,
        "bounds": (xmin, ymin, xmax, ymax),
    }


def make_lonlat_grid(aoi: list[float], width: int) -> dict[str, Any]:
    """Regular lon/lat grid used only for rendering web overlays (bounds == AOI)."""
    lon_span = aoi[2] - aoi[0]
    lat_span = aoi[3] - aoi[1]
    height = int(round(width * lat_span / lon_span))
    return {
        "crs": "EPSG:4326",
        "res": lon_span / width,
        "transform": from_bounds(aoi[0], aoi[1], aoi[2], aoi[3], width, height),
        "width": width,
        "height": height,
        "bounds": tuple(aoi),
    }


def _window_in_crs(grid: dict[str, Any], other_crs: Any) -> tuple[float, float, float, float]:
    xmin, ymin, xmax, ymax = grid["bounds"]
    return transform_bounds(grid["crs"], other_crs, xmin, ymin, xmax, ymax, densify_pts=21)


# ---------------------------------------------------------------------------
# Windowed COG reads + reprojection
# ---------------------------------------------------------------------------

def read_cog_to_grid(
    href: str,
    grid: dict[str, Any],
    *,
    resampling: Resampling = Resampling.bilinear,
    bands: list[int] | None = None,
    decimate: int = 1,
    dtype: str = "float32",
    src_nodata: Any = None,
    dst_nodata: float = np.nan,
    env: rasterio.Env | None = None,
) -> np.ndarray:
    """Read only the AOI window of a (remote) COG and reproject it onto `grid`.

    Returns array [n_bands, height, width] of `dtype`.
    `decimate` > 1 reads a decimated window (uses COG overviews when available).
    """
    ctx = env or rasterio.Env()
    with ctx:
        with rasterio.open(href) as ds:
            src_crs = ds.crs
            if src_crs is None:
                raise ValueError(f"COG has no CRS: {href}")
            sb = _window_in_crs(grid, src_crs)
            full = win_from_bounds(*sb, transform=ds.transform)
            full = win_intersection(full, Window(0, 0, ds.width, ds.height))
            if full.width <= 0 or full.height <= 0:
                raise ValueError(f"AOI does not intersect {href}")
            band_ids = bands or list(range(1, ds.count + 1))
            if decimate > 1:
                out_w = max(1, int(round(full.width / decimate)))
                out_h = max(1, int(round(full.height / decimate)))
                data = ds.read(band_ids, window=full, out_shape=(len(band_ids), out_h, out_w), boundless=False)
                wt = ds.window_transform(full) * Affine.scale(full.width / out_w, full.height / out_h)
            else:
                data = ds.read(band_ids, window=full)
                wt = ds.window_transform(full)
            if src_nodata is None:
                src_nodata = ds.nodata
    n = len(band_ids)
    dest = np.full((n, grid["height"], grid["width"]), dst_nodata, dtype=dtype)
    for i in range(n):
        reproject(
            source=data[i],
            destination=dest[i],
            src_transform=wt,
            src_crs=src_crs,
            src_nodata=src_nodata,
            dst_transform=grid["transform"],
            dst_crs=grid["crs"],
            dst_nodata=dst_nodata,
            resampling=resampling,
        )
    return dest


def reproject_array(
    arr: np.ndarray,
    src_grid: dict[str, Any],
    dst_grid: dict[str, Any],
    *,
    resampling: Resampling = Resampling.bilinear,
    dst_nodata: float = np.nan,
    dtype: str = "float32",
    src_nodata: float | None = None,
) -> np.ndarray:
    """Reproject a 2-D array from src_grid to dst_grid."""
    dest = np.full((dst_grid["height"], dst_grid["width"]), dst_nodata, dtype=dtype)
    reproject(
        source=arr.astype(dtype, copy=False),
        destination=dest,
        src_transform=src_grid["transform"],
        src_crs=src_grid["crs"],
        src_nodata=src_nodata,
        dst_transform=dst_grid["transform"],
        dst_crs=dst_grid["crs"],
        dst_nodata=dst_nodata,
        resampling=resampling,
    )
    return dest


# ---------------------------------------------------------------------------
# Rendering helpers
# ---------------------------------------------------------------------------

def stretch_to_uint8(arr: np.ndarray, lo: float, hi: float, gamma: float = 1.0) -> np.ndarray:
    x = (arr - lo) / max(1e-9, (hi - lo))
    x = np.clip(x, 0.0, 1.0)
    if gamma != 1.0:
        x = x ** gamma
    return (x * 255.0 + 0.5).astype(np.uint8)


def percentile_stretch(arr: np.ndarray, valid: np.ndarray | None = None, p_lo: float = 2.0, p_hi: float = 98.0) -> tuple[float, float]:
    v = arr[valid] if valid is not None else arr
    v = v[np.isfinite(v)]
    if v.size == 0:
        return 0.0, 1.0
    return float(np.percentile(v, p_lo)), float(np.percentile(v, p_hi))


def save_webp_rgb(path: Path, rgb: np.ndarray, quality: int = 84) -> None:
    """rgb: uint8 [H, W, 3]."""
    path.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(rgb, mode="RGB").save(path, "WEBP", quality=quality, method=5)


def save_webp_gray(path: Path, gray: np.ndarray, quality: int = 82) -> None:
    """gray: uint8 [H, W] → single-channel WebP."""
    path.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(gray, mode="L").save(path, "WEBP", quality=quality, method=5)


def save_rgba_png(path: Path, rgba: np.ndarray, optimize: bool = True) -> None:
    """rgba: uint8 [H, W, 4]."""
    path.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(rgba, mode="RGBA").save(path, "PNG", optimize=optimize)


def parse_hex(color: str) -> tuple[int, int, int]:
    c = color.lstrip("#")
    return int(c[0:2], 16), int(c[2:4], 16), int(c[4:6], 16)


def downsample_for_preview(arr: np.ndarray, max_width: int = 1400) -> np.ndarray:
    """Nearest/area downsample 2-D/3-D array for quick QA images (keeps aspect)."""
    h, w = arr.shape[:2]
    if w <= max_width:
        return arr
    factor = int(math.ceil(w / max_width))
    hh, ww = h // factor, w // factor
    return arr[: hh * factor, : ww * factor].reshape(hh, factor, ww, factor, *arr.shape[2:]).mean(axis=(1, 3))


def log_mem(label: str) -> None:
    try:
        import resource

        import sys

        raw = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
        rss = raw / (1024**3) if sys.platform == "darwin" else raw / (1024 * 1024)
        log(f"{label}: peak RSS {rss:.2f} GB")
    except Exception:  # noqa: BLE001
        pass
