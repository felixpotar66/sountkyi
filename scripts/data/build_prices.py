"""Build the farmer price layer from the cached WFP Myanmar Food Prices CSV.

Real retail prices (HDX, CC BY-IGO) normalized to MMK/tonne, aggregated per
crop x region (monthly median across markets, last 36 months), with a
3-month trend and a supply-adjusted outlook that draws on the national crop
condition index. Output: apps/web/public/data/farmer/prices.json.
"""
from __future__ import annotations

import csv
import statistics
import sys
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from common import DATA_CACHE, PUBLIC_DATA, ROOT, log, read_json, write_json

CACHE = DATA_CACHE / "farmer"
OUT = PUBLIC_DATA / "farmer"
CSV_PATH = CACHE / "wfp_food_prices_mmr.csv"
PREDICTIONS = PUBLIC_DATA / "national" / "predictions.json"
MONTHS_KEEP = 36
SNAPSHOT_OUT = ROOT / "apps" / "web" / "features" / "agromind" / "data" / "real" / "wfpMyanmarPriceSnapshot.json"

# live crop id -> Nasa2 price-page CropId (weight-priced crops only; eggs are
# quoted per 10 pieces and are excluded from the per-kg price forecast page)
NASA_CROP_IDS = {"rice": "rice", "pulses": "pulses", "onions": "onion", "tomatoes": "tomato", "palm-oil": "palmOil"}

# WFP commodity -> price-series entry. `match` links a series to the crops the
# recommendation engine ranks (for price-trend bonuses). Only series with
# current coverage (through autumn 2026) are mapped; stale WFP series
# (maize, chickpea, soybeans) are deliberately excluded.
COMMODITY_MAP: list[dict[str, Any]] = [
    {"id": "rice", "label": "Rice (low quality)", "label_my": "စပါး (အရည်အသွေးနိမ့်)", "wfp": ["Rice (low quality)"], "unit": "KG", "match": ["paddy"], "img": None, "unit_label": "MMK/tonne", "factor": 1000.0},
    {"id": "pulses", "label": "Pulses (mixed)", "label_my": "ပဲအမျိုးမျိုး", "wfp": ["Pulses"], "unit": "KG", "match": ["green-gram", "black-gram", "pigeon-pea"], "img": None, "unit_label": "MMK/tonne", "factor": 1000.0},
    {"id": "onions", "label": "Onions (local)", "label_my": "ကြက်သွန်နီ", "wfp": ["Onions (local)", "Onions"], "unit": "KG", "match": [], "img": None, "unit_label": "MMK/tonne", "factor": 1000.0},
    {"id": "tomatoes", "label": "Tomatoes (local)", "label_my": "ခရမ်း", "wfp": ["Tomatoes (local)", "Tomatoes"], "unit": "KG", "match": [], "img": None, "unit_label": "MMK/tonne", "factor": 1000.0},
    {"id": "palm-oil", "label": "Palm oil", "label_my": "အုန်းဆီ", "wfp": ["Oil (palm)"], "unit": "L", "match": [], "img": None, "unit_label": "MMK/tonne (≈0.92 kg/L)", "factor": 1087.0},
    {"id": "eggs", "label": "Eggs (local)", "label_my": "ကြက်ဥ", "wfp": ["Eggs (local)"], "unit": "10 pcs", "match": [], "img": None, "unit_label": "MMK per 10 eggs", "factor": 1.0},
]

REGION_MAP = {
    "Bago (East)": ("bago", "Bago"),
    "Chin": ("chin", "Chin"),
    "Kachin": ("kachin", "Kachin"),
    "Kayah": ("kayah", "Kayah"),
    "Kayin": ("kayin", "Kayin"),
    "Magway": ("magway", "Magway"),
    "Mandalay": ("mandalay", "Mandalay"),
    "Mon": ("mon", "Mon"),
    "Rakhine": ("rakhine", "Rakhine"),
    "Sagaing": ("sagaing", "Sagaing"),
    "Shan (East)": ("shan", "Shan"),
    "Shan (North)": ("shan", "Shan"),
    "Shan (South)": ("shan", "Shan"),
    "Tanintharyi": ("tanintharyi", "Tanintharyi"),
    "Yangon": ("yangon", "Yangon"),
}

WFP_META = {
    "publisher": "WFP - World Food Programme (via Humanitarian Data Exchange, UN OCHA)",
    "source_url": "https://data.humdata.org/dataset/wfp-food-prices-for-myanmar",
    "license": "Creative Commons Attribution for Intergovernmental Organisations (CC BY-IGO)",
    "price_type": "Retail",
    "unit": "MMK per tonne (normalized from KG quotations; monthly median across markets)",
}


def month_key(date_str: str) -> str | None:
    try:
        d = datetime.strptime(date_str.strip(), "%Y-%m-%d")
        return f"{d.year:04d}-{d.month:02d}"
    except (ValueError, AttributeError):
        return None


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")  # type: ignore[attr-defined]
    if not CSV_PATH.exists():
        log("no WFP price cache — run fetch_prices.py first")
        return

    wfp_to_series = {c: entry for entry in COMMODITY_MAP for c in entry["wfp"]}
    buckets: dict[tuple[str, str, str], list[float]] = defaultdict(list)
    bucket_markets: dict[tuple[str, str, str], set[str]] = defaultdict(set)
    rows = 0
    used = 0
    with CSV_PATH.open(encoding="utf-8-sig", newline="") as f:
        for row in csv.DictReader(f):
            rows += 1
            if row["priceflag"].strip().lower() != "actual":
                continue
            if row["pricetype"].strip().lower() != "retail":
                continue
            if row["currency"].strip() != "MMK":
                continue
            entry = wfp_to_series.get(row["commodity"].strip())
            if not entry:
                continue
            if row["unit"].strip() != entry["unit"]:
                continue
            region = REGION_MAP.get(row["admin1"].strip())
            if not region:
                continue
            month = month_key(row["date"])
            if not month:
                continue
            try:
                price = float(row["price"])
            except (TypeError, ValueError):
                continue
            if price <= 0:
                continue
            key = (entry["id"], region[0], month)
            buckets[key].append(price * float(entry["factor"]))
            bucket_markets[key].add(row["market"].strip())
            used += 1

    # monthly medians
    series: dict[tuple[str, str], dict[str, float]] = defaultdict(dict)
    for (crop, region, month), prices in buckets.items():
        series[(crop, region)][month] = round(statistics.median(prices), 0)

    all_months = sorted({m for by_region in series.values() for m in by_region})
    window = all_months[-MONTHS_KEEP:]
    latest_month = all_months[-1] if all_months else None

    # national crop-condition supply term
    predictions = read_json(PREDICTIONS) or {}
    mean_cci = (predictions.get("national") or {}).get("mean_cci") or 50.0
    supply_term = max(-8.0, min(8.0, (50.0 - mean_cci) / 50.0 * 8.0))  # good condition -> softer prices

    crops_out = []
    for entry in COMMODITY_MAP:
        regions_out = []
        for region_id in sorted({r for (c, r) in series if c == entry["id"]}):
            months = series[(entry["id"], region_id)]
            pts = sorted(months.items())[-MONTHS_KEEP:]
            if len(pts) < 6:
                continue
            prices_last3 = [p for _, p in pts[-3:]]
            prices_prev3 = [p for _, p in pts[-6:-3]] or prices_last3
            trend = (sum(prices_last3) / len(prices_last3)) / (sum(prices_prev3) / len(prices_prev3)) - 1.0
            trend_pct = round(trend * 100, 1)
            outlook_pct = round(0.75 * trend_pct + 0.25 * supply_term, 1)
            level = "rising" if trend_pct > 3 else "falling" if trend_pct < -3 else "stable"
            regions_out.append(
                {
                    "region_id": region_id,
                    "region": REGION_MAP_NAMES[region_id],
                    "latest_month": pts[-1][0],
                    "latest_price": pts[-1][1],
                    "trend_pct": trend_pct,
                    "outlook_pct": outlook_pct,
                    "level": level,
                    "months": [{"month": m, "price": p} for m, p in pts],
                }
            )
        if regions_out:
            crops_out.append(
                {k: entry[k] for k in ("id", "label", "label_my", "img", "match", "unit_label")}
                | {"regions": regions_out}
            )

    payload = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "meta": WFP_META
        | {
            "coverage_start": window[0] if window else None,
            "coverage_end": latest_month,
            "rows_in_source": rows,
            "rows_used": used,
            "note": "Prices are market retail observations, not farm-gate quotes; use them as a market-direction signal.",
        },
        "supply_term_cci": mean_cci,
        "crops": crops_out,
    }
    OUT.mkdir(parents=True, exist_ok=True)
    write_json(OUT / "prices.json", payload)
    log(f"prices.json written: {len(crops_out)} crops, coverage {window[0]} → {latest_month}, {used:,} usable rows")

    # ---- Nasa2 (AgroMind) price-page snapshot: live WFP series in FieldWise shape ----
    snapshot_records: list[dict[str, Any]] = []
    snap_first = None
    for entry in COMMODITY_MAP:
        nasa_id = NASA_CROP_IDS.get(entry["id"])
        if not nasa_id:
            continue
        for region_id in sorted({r for (c, r) in series if c == entry["id"]}):
            months = series[(entry["id"], region_id)]
            pts = sorted(months.items())[-MONTHS_KEEP:]
            for m, price in pts:
                key = (entry["id"], region_id, m)
                if snap_first is None or m < snap_first:
                    snap_first = m
                snapshot_records.append(
                    {
                        "cropId": nasa_id,
                        "regionId": region_id,
                        "month": m,
                        "price": price,
                        "originalPrice": round(price / float(entry["factor"]), 2),
                        "dataStatus": "actual",
                        "priceType": "Retail",
                        "sourceId": "wfp-mmr-food-prices",
                        "sourceCommodity": entry["label"],
                        "observationCount": len(buckets[key]),
                        "marketCount": len(bucket_markets[key]),
                    }
                )
    snapshot = {
        "meta": {
            "sourceId": "wfp-mmr-food-prices",
            "sourceName": "WFP Myanmar Food Prices",
            "publisher": "World Food Programme",
            "sourceUrl": WFP_META["source_url"],
            "downloadUrl": "https://data.humdata.org/dataset/4d052db4-0fb8-47b5-a56a-633fdcf0e55c/resource/4f188cc5-7f6a-4354-95d7-15bd45bb8587/download/wfp_food_prices_mmr.csv",
            "license": "CC BY-IGO",
            "datasetLastModified": datetime.now(timezone.utc).date().isoformat(),
            "coverageStart": snap_first,
            "coverageEnd": latest_month,
            "currency": "MMK",
            "priceType": "Retail",
            "originalUnit": "KG",
            "normalizedUnit": "MMK/tonne",
            "dataStatus": "actual",
            "notes": "Monthly medians of actual WFP retail market price observations, normalized from MMK/KG to MMK/tonne.",
        },
        "records": snapshot_records,
    }
    SNAPSHOT_OUT.parent.mkdir(parents=True, exist_ok=True)
    write_json(SNAPSHOT_OUT, snapshot)
    log(f"agromind live snapshot written: {len(snapshot_records):,} records ({snap_first} → {latest_month})")

    # register the dataset in the catalog
    d_path = PUBLIC_DATA / "datasets.json"
    cat = read_json(d_path)
    if cat is not None:
        have = {d["id"] for d in cat.get("datasets", [])}
        entry_ds = {
            "id": "wfp-food-prices",
            "name": "WFP Food Prices for Myanmar — retail market series (HDX)",
            "provider": WFP_META["publisher"],
            "source_url": WFP_META["source_url"],
            "license": WFP_META["license"],
            "attribution": "WFP Price Database via UN OCHA HDX",
            "acquired_at": f"{window[0]} → {latest_month}" if window else "",
            "retrieved_at": datetime.now(timezone.utc).date().isoformat(),
            "resolution": "Monthly, per market",
            "data_kind": "observed",
            "coverage": "Nationwide markets by state/region",
            "used_in": ["farmer-prices", "crop recommendations price bonus", "farmer advisor"],
            "cached": True,
            "status": "cached",
            "note": "Retail prices normalized to MMK/tonne; trend + supply-adjusted outlook in farmer mode.",
        }
        if entry_ds["id"] not in have:
            cat.setdefault("datasets", []).append(entry_ds)
        cat["count"] = len(cat.get("datasets", []))
        write_json(d_path, cat)
        log("datasets.json patched (wfp-food-prices registered)")


REGION_MAP_NAMES = {rid: name for rid, name in REGION_MAP.values()}

if __name__ == "__main__":
    main()
