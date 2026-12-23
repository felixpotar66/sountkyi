"""Aggregate case-study outputs into overview.json, investigations.json and models.json.

Run after prepare_bago_flood.py, prepare_magway_agri.py, prepare_weather.py and train_unet.py.
"""
from __future__ import annotations

import json
from datetime import datetime, timezone
from pathlib import Path

from common import ML_DIR, PUBLIC_DATA, log, read_json, write_json

FLOOD_CASE = PUBLIC_DATA / "flood-bago" / "case.json"
AGRI_CASE = PUBLIC_DATA / "agri-magway" / "case.json"
REGIONS_INDEX = PUBLIC_DATA / "national" / "regions-index.json"
FLOOD_METRICS = ML_DIR / "evaluation" / "flood_unet_metrics.json"


def main() -> None:
    now = datetime.now(timezone.utc).isoformat()
    flood = read_json(FLOOD_CASE)
    agri = read_json(AGRI_CASE)
    regions_idx = read_json(REGIONS_INDEX, {"regions": []})
    metrics = read_json(FLOOD_METRICS)

    if not flood or not agri:
        raise SystemExit("case.json files missing — run the case-study pipelines first")
    if not metrics:
        raise SystemExit("flood metrics missing — run ml/training/train_unet.py first")

    pending_flood = [f for f in flood["findings"] if f.get("review_status") == "pending"]
    pending_agri = [f for f in agri["findings"] if f.get("review_status") == "pending"]
    total_findings = len(flood["findings"]) + len(agri["findings"])

    newest_series = max(agri["series"], key=lambda s: s["date"]) if agri.get("series") else None
    latest_date = newest_series["date"] if newest_series else agri["dates"]["current_post"]

    fs = flood["stats"]
    ag = agri["stats"]["dry_march_2026"]

    overview = {
        "generated_at": now,
        "latest_acquisition": {
            "date": latest_date,
            "label": "Sentinel-2 L2A · Magway dry zone",
            "region": "magway",
            "scene_id": newest_series["scene_id"] if newest_series else None,
        },
        "kpis": {
            "crop": {
                "ndvi": ag["ndvi_current_mean"],
                "baseline": ag["ndvi_baseline_mean"],
                "anomaly": ag["anomaly_mean"],
                "series_date": agri["dates"]["current_dry"],
                "negative_share_pct": ag["share_negative_pct"],
                "area_negative_ha": ag["area_negative_ha"],
                "post_ndvi": agri["stats"]["post_november_2026"]["ndvi_current_mean"],
                "post_date": agri["dates"]["current_post"],
            },
            "flood": {
                "extent_km2": fs["flood_extent_km2"],
                "extent_ha": fs["flood_extent_ha"],
                "cropland_ha": fs["cropland_flooded_ha"],
                "cropland_share_pct": fs["cropland_share_of_flood_pct"],
                "pre_date": "2024-09-04",
                "post_date": "2024-09-16",
            },
            "pending_findings": len(pending_flood) + len(pending_agri),
            "total_findings": total_findings,
        },
        "regions": [],
    }

    coverage_map = {
        "bago": {
            "coverage": "flood",
            "findings_pending": len(pending_flood),
            "case_id": flood["id"],
            "headline": f"{fs['flood_extent_km2']:g} km² flood extent · {fs['cropland_flooded_ha']:,.0f} ha cropland",
        },
        "magway": {
            "coverage": "vegetation",
            "findings_pending": len(pending_agri),
            "case_id": agri["id"],
            "headline": f"NDVI {ag['ndvi_current_mean']:.2f} vs {ag['ndvi_baseline_mean']:.2f} baseline · {ag['share_negative_pct']}% cropland below −0.10",
        },
    }
    for r in regions_idx.get("regions", []):
        cov = coverage_map.get(r["id"], {})
        overview["regions"].append(
            {
                "id": r["id"],
                "name": r["name"],
                "name_my": r.get("name_my", ""),
                "coverage": cov.get("coverage"),
                "findings_pending": cov.get("findings_pending", 0),
                "case_id": cov.get("case_id"),
                "headline": cov.get("headline"),
            }
        )
    write_json(PUBLIC_DATA / "overview.json", overview)
    log(f"overview.json written: {len(overview['regions'])} regions, pending findings {overview['kpis']['pending_findings']}")

    # ---- seed investigations ------------------------------------------------
    investigations = [
        {
            "id": "inv-bago-yagi-2024",
            "title": "Bago — Taungoo flood extent after Typhoon Yagi (Sep 2024)",
            "case_id": "bago-flood-yagi-2024",
            "region_id": "bago",
            "kind": "flood",
            "created_at": "2026-12-20T08:00:00Z",
            "updated_at": "2026-12-20T08:00:00Z",
            "status": "in_review",
            "aoi": {"bbox": flood["aoi"]["bbox"], "name": flood["aoi"]["name"]},
            "scene_ids": [s["id"] for s in flood["scenes"]],
            "layers": ["s1-pre", "s1-post", "flood-mask", "exposure-mask", "s2-post"],
            "model_version": "FloodUNet v1",
            "notes": (
                "Curated investigation. Sentinel-1 RTC pre (4 Sep 2024) and post (16 Sep 2024) scenes bracket the Yagi floods at Taungoo. "
                "Detected new water is intersected with WorldCover cropland; the exposure figures feed the national flood-hazard layer. "
                "Next step: review low-margin pixels and compare with descending-orbit passes."
            ),
            "findings": [
                {"id": f["id"], "title": f["title"], "value": f["value"], "unit": f["unit"], "review_status": f["review_status"]} for f in flood["findings"]
            ],
            "evidence_ids": flood["evidence_ids"],
            "curated": True,
        },
        {
            "id": "inv-magway-veg-2026",
            "title": "Magway — dry-zone cropland vegetation anomalies (2026 dry season)",
            "case_id": "magway-vegetation-2026",
            "region_id": "magway",
            "kind": "vegetation",
            "created_at": "2026-12-20T08:10:00Z",
            "updated_at": "2026-12-20T08:10:00Z",
            "status": "in_review",
            "aoi": {"bbox": agri["aoi"]["bbox"], "name": agri["aoi"]["name"]},
            "scene_ids": [s.get("id") or (s.get("ids") or [""])[0] for s in agri["scenes"]],
            "layers": ["s2-mar", "anomaly-mar", "s2-nov", "anomaly-nov"],
            "notes": (
                "Curated investigation. March 2026 cropland NDVI is close to the 2024–2025 March baseline in aggregate, but a notable share of cropland "
                "shows negative anomalies below −0.10 NDVI. Dry-season (Nov–Apr) ERA5 rainfall was below climatology. "
                "Next step: field follow-up on the strongest negative clusters and comparison with irrigation and crop calendars."
            ),
            "findings": [
                {"id": f["id"], "title": f["title"], "value": f["value"], "unit": f["unit"], "review_status": f["review_status"]} for f in agri["findings"]
            ],
            "evidence_ids": agri["evidence_ids"],
            "curated": True,
        },
    ]
    write_json(PUBLIC_DATA / "investigations.json", investigations)
    log("investigations.json written (2 curated)")

    # ---- model registry -----------------------------------------------------
    m = metrics["model"]
    t = metrics["training"]
    test = metrics["test"]
    base = metrics["baselines"]
    models = {
        "updated_at": now,
        "flood": {
            "id": m["id"],
            "name": m["name"],
            "version": "v1",
            "status": "trained",
            "task": "Sentinel-1 (VV + VH, dB) → water / flood segmentation",
            "framework": f"PyTorch {t['torch']}",
            "params": m["params"],
            "checkpoint": m["checkpoint"],
            "checkpoint_sha256": m["checkpoint_sha256"],
            "trained_at": t["trained_at"],
            "dataset": t["dataset"],
            "input": m["input"],
            "threshold": m["threshold"],
            "profiles": {
                "fast": {
                    "label": "Fast",
                    "description": "Coarser pass: 256 px tiles with no overlap, half-resolution input (≈4× fewer pixels). Faster, lower boundary fidelity.",
                    "tile": 256,
                    "overlap": 0,
                    "decimate": 2,
                    "tta": 1,
                    "threshold": 0.5,
                },
                "standard": {
                    "label": "Standard",
                    "description": "Default: 256 px tiles, 64 px overlap, full 10 m grid, averaged logits.",
                    "tile": 256,
                    "overlap": 64,
                    "decimate": 1,
                    "tta": 1,
                    "threshold": 0.5,
                },
                "precision": {
                    "label": "Precision",
                    "description": "Four-way flip test-time augmentation with 96 px overlap and full 10 m grid. Slowest; smoother boundaries.",
                    "tile": 256,
                    "overlap": 96,
                    "decimate": 1,
                    "tta": 4,
                    "threshold": 0.5,
                },
                "custom": {
                    "label": "Custom",
                    "description": "Explicit tile size, overlap, decimation and probability threshold supplied with the job.",
                    "tile": 256,
                    "overlap": 48,
                    "decimate": 1,
                    "tta": 1,
                    "threshold": 0.5,
                },
            },
            "test_metrics": {
                "iou": test["iou"],
                "dice": test["dice"],
                "precision": test["precision"],
                "recall": test["recall"],
                "accuracy": test["accuracy"],
                "mean_chip_iou": test["mean_chip_iou"],
                "mean_chip_dice": test["mean_chip_dice"],
                "chips": test["chips"],
                "events": metrics["split"]["test_events"],
                "per_event": test["per_event"],
            },
            "baselines": base,
            "split": metrics["split"],
            "caveats": metrics["caveats"],
            "metrics_full": metrics,
        },
        "analyst": {
            "provider": "DeepSeek via the web chat handler (apps/web /api/chat)",
            "default_model": "deepseek-flash",
            "fallback": "bilingual unavailable message when no key is configured",
        },
        "simulation": {
            "id": "dem-scenario-lab",
            "name": "DEM scenario lab",
            "status": "active",
            "note": "Terrain-based inundation scenarios on the real Copernicus DEM of the Taungoo floodplain.",
        },
    }
    write_json(PUBLIC_DATA / "models.json", models)
    log("models.json written")


if __name__ == "__main__":
    main()
