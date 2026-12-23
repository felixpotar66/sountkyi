"""Shared helpers for SountKyi data preparation scripts.

All scripts are deterministic, network-tolerant and write provenance alongside
every asset. Run with the project venv: services/api/.venv/bin/python
"""
from __future__ import annotations

import hashlib
import json
import os
import sys
import time
from pathlib import Path
from typing import Any, Iterable

import requests

# ---------------------------------------------------------------------------
# Paths
# ---------------------------------------------------------------------------
ROOT = Path(__file__).resolve().parents[2]
WEB = ROOT / "apps" / "web"
PUBLIC_DATA = WEB / "public" / "data"
DATA_CACHE = ROOT / "data" / "cache"
ML_DIR = ROOT / "ml"

for _p in (PUBLIC_DATA, DATA_CACHE, ML_DIR):
    _p.mkdir(parents=True, exist_ok=True)

STAC_URL = "https://earth-search.aws.element84.com/v1/search"
STAC_ITEM_URL = "https://earth-search.aws.element84.com/v1/collections/{collection}/items/{item_id}"

S1_HTTPS_BASE = "https://sentinel-s1-l1c.s3.eu-central-1.amazonaws.com/"

ATTRIBUTION = {
    "sentinel": "Contains modified Copernicus Sentinel data 2024-2026, processed by SountKyi",
    "worldcover": "ESA WorldCover 2021 v200 (10 m), © ESA WorldCover project / Contains modified Copernicus Sentinel data",
    "gibs": "NASA EOSDIS GIBS / Blue Marble / VIIRS imagery",
    "geoboundaries": "geoBoundaries gbOpen (www.geoboundaries.org), CC-BY 4.0",
    "openmeteo": "Open-Meteo ERA5 / ERA5-Land reanalysis (contains modified Copernicus Climate Change Service information)",
    "sen1floods11": "Sen1Floods11 (Bonafilia et al., CVPRW 2020), CC-BY-4.0",
}


def log(msg: str) -> None:
    print(f"[{time.strftime('%H:%M:%S')}] {msg}", flush=True)


def ensure_dir(path: Path) -> Path:
    path.mkdir(parents=True, exist_ok=True)
    return path


def write_json(path: Path, obj: Any) -> None:
    ensure_dir(path.parent)
    path.write_text(json.dumps(obj, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def read_json(path: Path, default: Any = None) -> Any:
    if not path.exists():
        return default
    return json.loads(path.read_text(encoding="utf-8"))


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def download(url: str, dest: Path, *, headers: dict[str, str] | None = None, retries: int = 3, skip_existing: bool = True) -> Path:
    """Download a URL to dest with simple retries. Returns dest."""
    dest.parent.mkdir(parents=True, exist_ok=True)
    if skip_existing and dest.exists() and dest.stat().st_size > 0:
        return dest
    last_err: Exception | None = None
    for attempt in range(retries):
        try:
            with requests.get(url, stream=True, timeout=(20, 180), headers=headers or {}) as r:
                r.raise_for_status()
                tmp = dest.with_suffix(dest.suffix + ".part")
                with tmp.open("wb") as f:
                    for chunk in r.iter_content(chunk_size=1 << 20):
                        if chunk:
                            f.write(chunk)
                tmp.replace(dest)
                return dest
        except Exception as e:  # noqa: BLE001
            last_err = e
            log(f"download failed ({attempt + 1}/{retries}) {url}: {e}")
            time.sleep(1.5 * (attempt + 1))
    raise RuntimeError(f"Failed to download {url}") from last_err


def stac_search(
    collection: str,
    *,
    bbox: Iterable[float] | None = None,
    datetime: str | None = None,
    query: dict[str, Any] | None = None,
    limit: int = 100,
    sortby: list[dict[str, str]] | None = None,
) -> list[dict[str, Any]]:
    """Search the Element 84 Earth Search STAC API (no authentication)."""
    body: dict[str, Any] = {"collections": [collection], "limit": limit}
    if bbox is not None:
        body["bbox"] = list(bbox)
    if datetime is not None:
        body["datetime"] = datetime
    if query is not None:
        body["query"] = query
    if sortby is not None:
        body["sortby"] = sortby
    last_err: Exception | None = None
    for attempt in range(4):
        try:
            r = requests.post(STAC_URL, json=body, timeout=60)
            if r.status_code >= 500:
                raise RuntimeError(f"STAC {r.status_code}")
            r.raise_for_status()
            return r.json().get("features", [])
        except Exception as e:  # noqa: BLE001
            last_err = e
            time.sleep(1.5 * (attempt + 1))
    raise RuntimeError(f"STAC search failed after retries: {last_err}")


def s1_https(href: str) -> str:
    """Convert an s3://sentinel-s1-l1c/... href into a public HTTPS URL."""
    if href.startswith("s3://sentinel-s1-l1c/"):
        return S1_HTTPS_BASE + href[len("s3://sentinel-s1-l1c/") :]
    return href


def set_ssl_env() -> None:
    """Make GDAL / requests pick up certifi's CA bundle on python.org builds, and
    configure GDAL's /vsicurl COG access for efficient range reads over HTTPS."""
    try:
        import certifi

        ca = certifi.where()
        os.environ.setdefault("SSL_CERT_FILE", ca)
        os.environ.setdefault("CURL_CA_BUNDLE", ca)
        os.environ.setdefault("GDAL_CURL_CA_BUNDLE", ca)
        os.environ.setdefault("REQUESTS_CA_BUNDLE", ca)
    except Exception:  # noqa: BLE001
        pass
    os.environ.setdefault("GDAL_DISABLE_READDIR_ON_OPEN", "EMPTY_DIR")
    os.environ.setdefault("CPL_VSIL_CURL_ALLOWED_EXTENSIONS", ".tiff,.tif,.vrt")
    os.environ.setdefault("GDAL_HTTP_TIMEOUT", "120")
    os.environ.setdefault("GDAL_HTTP_MAX_RETRY", "3")
    os.environ.setdefault("VSI_CACHE", "TRUE")
    os.environ.setdefault("VSI_CACHE_SIZE", "536870912")
    os.environ.setdefault("GDAL_CACHEMAX", "1024")


set_ssl_env()
