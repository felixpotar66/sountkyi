"""Build the source catalogue used by the nationwide data page and AI Analyst."""
from __future__ import annotations

from datetime import datetime, timezone

from common import ATTRIBUTION, PUBLIC_DATA, ROOT, read_json, write_json

REGIONS_INDEX = PUBLIC_DATA / "national" / "regions-index.json"
EARTHNET_METRICS = ROOT / "ml" / "evaluation" / "earthnet_metrics.json"
VIIRS_INDEX = PUBLIC_DATA / "national" / "viirs" / "index.json"
CATALOG = PUBLIC_DATA / "datasets.json"
PRESERVED_NATIONAL_IDS = (
    "open-meteo-national",
    "usgs-earthquake-catalog",
    "firms-viirs-fires",
    "sountkyi-national-params",
    "wfp-food-prices",
)


def main() -> None:
    now = datetime.now(timezone.utc).isoformat()
    regions = read_json(REGIONS_INDEX, {"regions": []})
    viirs = read_json(VIIRS_INDEX)
    previous = read_json(CATALOG, {"datasets": []})
    existing = {entry["id"]: entry for entry in previous.get("datasets", [])}

    datasets: list[dict] = []
    seen: set[str] = set()

    def add(entry: dict) -> None:
        if entry["id"] in seen:
            return
        seen.add(entry["id"])
        datasets.append(entry)

    months = viirs["months"]
    dates = viirs["dates"]
    districts = len(viirs["ids"]) - 1
    add(
        {
            **existing.get("nasa-gibs-viirs", {}),
            "id": "nasa-gibs-viirs",
            "name": "NASA GIBS — national VIIRS vegetation & surface-water observations",
            "provider": "NASA EOSDIS GIBS (WMS)",
            "source_url": "https://gibs.earthdata.nasa.gov/",
            "license": "NASA imagery — free and open use with attribution",
            "attribution": ATTRIBUTION["gibs"],
            "acquired_at": f"{months[-1][:7]} → {dates[0]}",
            "retrieved_at": existing.get("nasa-gibs-viirs", {}).get("retrieved_at"),
            "resolution": "0.01° WMS grid · cropland-weighted district aggregates",
            "data_kind": "derived",
            "coverage": f"Nationwide — {districts} districts and national aggregation",
            "used_in": ["overview", "explore", "agriculture", "investigations"],
            "cached": True,
            "status": "cached",
            "note": (
                f"{len(months)} monthly {viirs['layers']['ndvi']} cropland NDVI observations, "
                f"{len(dates)} {viirs['layers']['flood']} snapshots from {dates[-1]} to {dates[0]}, "
                f"and {viirs['layers']['cover']} ({viirs['cover'][:4]}) cropland masking. "
                "Cosine-latitude-weighted monthly means and paired new, persistent and receded water areas "
                "are aggregated for every district and the nation. Cached rasters support date comparison; "
                "unavailable observations are excluded from area and NDVI calculations."
            ),
        }
    )
    add(
        {
            "id": "geoboundaries-mmr",
            "name": "Myanmar administrative boundaries (ADM0/ADM1/ADM2, simplified)",
            "provider": "geoBoundaries gbOpen",
            "source_url": "https://www.geoboundaries.org/",
            "license": "CC-BY 4.0",
            "attribution": ATTRIBUTION["geoboundaries"],
            "acquired_at": "2026 release",
            "retrieved_at": "2026-12-20",
            "resolution": "simplified vector",
            "data_kind": "observed",
            "coverage": "National — 14 states/regions, 74 districts",
            "used_in": ["overview-map", "explore-map"],
            "cached": True,
            "status": "cached",
            "note": "Region names normalised (Saigang→Sagaing, Tanitharyi→Tanintharyi). Nay Pyi Taw Union Territory is not a separate polygon in this dataset.",
        }
    )
    earthnet = read_json(EARTHNET_METRICS)
    model = earthnet["model"]
    test = earthnet["test"]
    training = earthnet["training"]
    add(
        {
            "id": "sountkyi-earthnet",
            "name": "SountKyi EarthNet v1 — one trained national multi-task neural network",
            "provider": "SountKyi (trained with PyTorch; portable NumPy and TypeScript inference)",
            "source_url": "ml/train_earthnet.py",
            "license": "Project original; input-source licences retained in their catalogue entries",
            "attribution": "SountKyi · EarthNet v1 · rule-guided multi-task learning",
            "acquired_at": model["trained_at"],
            "retrieved_at": model["trained_at"],
            "resolution": "21 features · 64 + 48 hidden units · 9 task outputs",
            "data_kind": "derived",
            "coverage": "Nationwide · 14 regions and 74 districts · whole-region holdout evaluation",
            "used_in": ["overview", "agriculture", "disasters", "investigations", "simulation", "farmer recommendations", "engine"],
            "cached": True,
            "status": "trained",
            "note": (
                f"{model['params']:,}-parameter network, trained for {training['epochs']} epochs with "
                f"{training['real_feature_samples']['train']:,} real fitting samples and scenario perturbations. "
                f"Held-out Chin, Mandalay and Rakhine ({test['samples']} samples): score MAE "
                f"{test['score_mae']:.5f} points; yield MAE {test['yield_mae_t_per_ha']:.5f} t/ha. "
                "Outputs use bounded domain-reference guards. Metrics measure agreement with the domain reference, "
                "not accuracy against independently observed crop yields or disaster outcomes."
            ),
        }
    )

    for dataset_id in PRESERVED_NATIONAL_IDS:
        if dataset_id in existing:
            add(dict(existing[dataset_id]))

    catalog = {
        "generated_at": now,
        "count": len(datasets),
        "datasets": datasets,
        "regions_index": regions.get("regions", []),
        "notes": [
            "All datasets are bundled locally as analysis-ready assets; raw archives stay in the pipeline cache and are not redistributed.",
            "Context reports (UN OCHA, World Bank) are cited as links only and not redistributed.",
        ],
    }
    write_json(PUBLIC_DATA / "datasets.json", catalog)
    print(f"datasets.json written: {len(datasets)} datasets")


if __name__ == "__main__":
    main()
