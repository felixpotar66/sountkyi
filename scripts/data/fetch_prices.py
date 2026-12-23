"""Fetch the live WFP Myanmar Food Prices CSV from HDX (CC BY-IGO).

The dataset covers retail market prices (MMK) for rice, maize, pulses and more,
per market and admin1/admin2, updated monthly. Cached under
data/cache/farmer/wfp_food_prices_mmr.csv. If the download fails the existing
cache is kept; the app falls back to whatever snapshot is already bundled.
"""
from __future__ import annotations

import sys
from pathlib import Path

from common import DATA_CACHE, log, requests

CSV_URL = (
    "https://data.humdata.org/dataset/4d052db4-0fb8-47b5-a56a-633fdcf0e55c/"
    "resource/4f188cc5-7f6a-4354-95d7-15bd45bb8587/download/wfp_food_prices_mmr.csv"
)

CACHE = DATA_CACHE / "farmer"


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")  # type: ignore[attr-defined]
    CACHE.mkdir(parents=True, exist_ok=True)
    dest = CACHE / "wfp_food_prices_mmr.csv"
    try:
        with requests.get(CSV_URL, stream=True, timeout=300) as r:
            r.raise_for_status()
            total = 0
            with dest.open("wb") as f:
                for chunk in r.iter_content(chunk_size=1 << 20):
                    f.write(chunk)
                    total += len(chunk)
        log(f"WFP price CSV cached ({total / 1e6:.1f} MB)")
    except Exception as e:  # noqa: BLE001
        if dest.exists():
            log(f"WFP price fetch failed ({e}) — keeping existing cache ({dest.stat().st_size / 1e6:.1f} MB)")
        else:
            log(f"WFP price fetch failed ({e}) — no cache; prices fall back to any bundled snapshot")


if __name__ == "__main__":
    main()
