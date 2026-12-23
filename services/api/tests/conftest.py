"""Pytest fixtures: make the API package, ml helpers and data helpers importable."""
from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
for p in (ROOT / "services" / "api", ROOT / "ml", ROOT / "scripts" / "data"):
    sp = str(p)
    if sp not in sys.path:
        sys.path.insert(0, sp)
