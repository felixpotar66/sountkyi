"""SountKyi API package bootstrap (local monorepo and self-contained Vercel bundle)."""
from __future__ import annotations

import os
import sys
from pathlib import Path

API_DIR = Path(__file__).resolve().parents[1]
REPO_ROOT = API_DIR.parents[1]
REPO_DATA_DIR = REPO_ROOT / "apps" / "web" / "public" / "data"
BUNDLED_DATA_DIR = Path(__file__).resolve().parent / "_data"

# Locally use the shared monorepo sources; on Vercel `prepare_vercel.py` copies
# `ml/earthnet.py` into `API_DIR / "ml"` and the JSON files into `BUNDLED_DATA_DIR`.
if (REPO_DATA_DIR / "earthnet.json").is_file():
    DATA_DIR = REPO_DATA_DIR
    for entry in (str(API_DIR), str(REPO_ROOT)):
        if entry in sys.path:
            sys.path.remove(entry)
    sys.path.insert(0, str(API_DIR))
    sys.path.insert(0, str(REPO_ROOT))
else:
    DATA_DIR = BUNDLED_DATA_DIR
    if str(API_DIR) not in sys.path:
        sys.path.insert(0, str(API_DIR))

os.environ.setdefault("SOUNTKYI_EARTHNET_ARTIFACT", str(DATA_DIR / "earthnet.json"))

__all__ = ["API_DIR", "DATA_DIR", "REPO_ROOT"]
