"""Download the hand-labeled Sen1Floods11 v1.1 chips used for flood-model training.

Source: gs://sen1floods11 (public GCS bucket) → https://storage.googleapis.com/sen1floods11/
Only S1 (VV+VH dB) chips and hand labels for the official train/valid/test splits
are fetched (~0.7 GB), plus split CSVs and event metadata. Everything else is skipped.
"""
from __future__ import annotations

import csv
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

import requests

from common import DATA_CACHE, log, download

BASE = "https://storage.googleapis.com/sen1floods11/v1.1"
OUT = DATA_CACHE / "sen1floods11"
SPLIT_DIR = OUT / "splits"
S1_DIR = OUT / "S1Hand"
LABEL_DIR = OUT / "LabelHand"

SPLITS = ["train", "valid", "test"]


def fetch_splits() -> dict[str, list[tuple[str, str]]]:
    SPLIT_DIR.mkdir(parents=True, exist_ok=True)
    out: dict[str, list[tuple[str, str]]] = {}
    for split in SPLITS:
        fp = SPLIT_DIR / f"flood_{split}_data.csv"
        if not fp.exists():
            download(f"{BASE}/splits/flood_handlabeled/flood_{split}_data.csv", fp)
        rows = []
        with fp.open() as f:
            for row in csv.reader(f):
                if len(row) >= 2 and row[0].strip():
                    rows.append((row[0].strip(), row[1].strip()))
        out[split] = rows
    meta = OUT / "Sen1Floods11_Metadata.geojson"
    if not meta.exists():
        download(f"{BASE}/Sen1Floods11_Metadata.geojson", meta)
    return out


def dl_one(url: str, dest: Path) -> str:
    if dest.exists() and dest.stat().st_size > 0:
        return "skip"
    download(url, dest, skip_existing=True, retries=4)
    return "ok"


def main() -> None:
    splits = fetch_splits()
    S1_DIR.mkdir(parents=True, exist_ok=True)
    LABEL_DIR.mkdir(parents=True, exist_ok=True)

    jobs: list[tuple[str, Path]] = []
    seen: set[str] = set()
    for split, rows in splits.items():
        log(f"{split}: {len(rows)} chips")
        for s1_name, label_name in rows:
            if s1_name in seen:
                continue
            seen.add(s1_name)
            jobs.append((f"{BASE}/data/flood_events/HandLabeled/S1Hand/{s1_name}", S1_DIR / s1_name))
            jobs.append((f"{BASE}/data/flood_events/HandLabeled/LabelHand/{label_name}", LABEL_DIR / label_name))

    log(f"downloading {len(jobs)} files ({len(seen)} chips) → {OUT}")
    done = 0
    failed: list[str] = []
    with ThreadPoolExecutor(max_workers=10) as ex:
        futs = {ex.submit(dl_one, url, dest): url for url, dest in jobs}
        for fut in as_completed(futs):
            done += 1
            try:
                fut.result()
            except Exception as e:  # noqa: BLE001
                failed.append(f"{futs[fut]} ({e})")
            if done % 100 == 0 or done == len(jobs):
                log(f"  {done}/{len(jobs)} files")
    if failed:
        log("FAILED:")
        for f in failed[:20]:
            log("  " + f)
    total = sum(p.stat().st_size for p in S1_DIR.glob("*.tif")) + sum(p.stat().st_size for p in LABEL_DIR.glob("*.tif"))
    log(f"local dataset size: {total / 1e6:.1f} MB, S1 chips: {len(list(S1_DIR.glob('*.tif')))}, labels: {len(list(LABEL_DIR.glob('*.tif')))}")


if __name__ == "__main__":
    main()
