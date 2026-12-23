"""Runtime configuration for the optional local EarthNet service."""
from __future__ import annotations

import os

from dotenv import load_dotenv

from . import API_DIR, DATA_DIR, REPO_ROOT

ROOT = REPO_ROOT

load_dotenv(API_DIR / ".env")
load_dotenv(ROOT / ".env.local")
load_dotenv(ROOT / ".env")

PUBLIC_DATA = DATA_DIR
MODELS_JSON = PUBLIC_DATA / "models.json"
EARTHNET_ARTIFACT = PUBLIC_DATA / "earthnet.json"
INVESTIGATIONS = PUBLIC_DATA / "investigations.json"
CORS_ORIGINS = [
    origin.strip()
    for origin in os.getenv(
        "SOUNTKYI_CORS_ORIGINS",
        "http://localhost:3100,http://127.0.0.1:3100,http://localhost:3000,http://127.0.0.1:3000",
    ).split(",")
    if origin.strip()
]

try:
    import certifi

    _ca = certifi.where()
    os.environ.setdefault("SSL_CERT_FILE", _ca)
    os.environ.setdefault("REQUESTS_CA_BUNDLE", _ca)
    os.environ.setdefault("GDAL_CURL_CA_BUNDLE", _ca)
except Exception:  # noqa: BLE001
    pass
os.environ.setdefault("GDAL_DISABLE_READDIR_ON_OPEN", "EMPTY_DIR")
