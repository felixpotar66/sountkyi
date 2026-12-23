"""Build data/manifest.json - provenance + checksums for the cached assets.

Every public data asset gets: asset_id, provider, source_url, license, attribution,
acquired_at, retrieved_at, bbox (when applicable), crs, resolution, checksum (sha256),
data_kind, local_path. The manifest complements the dataset catalog (public/data/datasets.json).
"""
from __future__ import annotations

from datetime import date, datetime, timezone
from pathlib import Path

from common import ATTRIBUTION, DATA_CACHE, PUBLIC_DATA, ROOT, log, read_json, sha256_file, write_json

MANIFEST = ROOT / "data" / "manifest.json"


def main() -> None:
    flood = read_json(PUBLIC_DATA / "flood-bago" / "case.json", {})
    agri = read_json(PUBLIC_DATA / "agri-magway" / "case.json", {})
    backdrop = read_json(PUBLIC_DATA / "national" / "national-backdrop.json", {})
    sim = read_json(PUBLIC_DATA / "simulation" / "simulation.json", {})

    assets: list[dict] = []

    def add(asset_id: str, rel_path: str, *, title: str, provider: str, source_url: str, license: str, attribution: str, acquired_at, retrieved_at, data_kind: str, bbox=None, crs=None, resolution=None, processing: str = "") -> None:
        fp = ROOT / rel_path
        if not fp.exists():
            log(f"skip missing asset {rel_path}")
            return
        assets.append(
            {
                "asset_id": asset_id,
                "title": title,
                "provider": provider,
                "source_url": source_url,
                "license": license,
                "attribution": attribution,
                "acquired_at": acquired_at,
                "retrieved_at": retrieved_at,
                "bbox": bbox,
                "crs": crs,
                "resolution": resolution,
                "checksum_sha256": sha256_file(fp),
                "bytes": fp.stat().st_size,
                "data_kind": data_kind,
                "local_path": rel_path,
                "processing": processing,
            }
        )

    # --- boundaries --------------------------------------------------------
    for lvl, name, res in (("ADM0", "myanmar-outline.geojson", "national outline"), ("ADM1", "myanmar-regions.geojson", "14 states/regions"), ("ADM2", "myanmar-districts.geojson", "74 districts")):
        add(
            f"geoboundaries-mmr-{lvl.lower()}",
            f"apps/web/public/data/national/{name}",
            title=f"Myanmar {name} ({lvl}) — simplified",
            provider="geoBoundaries gbOpen",
            source_url="https://github.com/wmgeolab/geoBoundaries/tree/main/releaseData/gbOpen/MMR",
            license="CC-BY 4.0",
            attribution=ATTRIBUTION["geoboundaries"],
            acquired_at="2026 release",
            retrieved_at=date.today().isoformat(),
            data_kind="observed",
            bbox=[92.0, 9.3, 103.0, 28.8],
            crs="EPSG:4326",
            resolution=res,
            processing="simplified (0.008–0.012°), coordinates rounded to 3–4 decimals, region names normalised",
        )
    # --- national backdrop ---------------------------------------------------
    add(
        "nasa-gibs-viirs-backdrop",
        "apps/web/public/data/national/national-backdrop.webp",
        title=backdrop.get("title", "VIIRS true-colour national backdrop"),
        provider="NASA EOSDIS GIBS (WMTS)",
        source_url="https://gibs.earthdata.nasa.gov/",
        license="NASA imagery — free and open use with attribution",
        attribution=ATTRIBUTION["gibs"],
        acquired_at=backdrop.get("acquired_at", "2026-02-15"),
        retrieved_at=backdrop.get("retrieved_at"),
        data_kind="observed",
        bbox=backdrop.get("bounds", [92.0, 9.3, 103.0, 28.8]),
        crs="EPSG:4326 bounds (Web Mercator tiles)",
        resolution="250 m",
        processing="GIBS WMTS z7 tiles stitched, cropped, resized to 1400 px, WebP q84",
    )

    # --- flood case overlays ---------------------------------------------------
    f_aoi = flood.get("aoi", {}).get("bbox")
    f_ret = date.today().isoformat()
    for key, fname, title, kind, proc in (
        ("s2-post", "s2-post-truecolor.webp", "Bago — Sentinel-2 L2A true-colour context mosaic (8 Oct 2024)", "observed", "4-tile visual COG mosaic, 1400 px render grid (EPSG:4326 bounds = AOI)"),
        ("s1-pre", "s1-pre-vv.webp", "Bago — Sentinel-1 RTC VV, pre-event 4 Sep 2024 (dB)", "observed", "gamma0 → dB, median-aligned (−2.18 dB), VV stretch [−22.5, −4] dB"),
        ("s1-post", "s1-post-vv.webp", "Bago — Sentinel-1 RTC VV, post-event 16 Sep 2024 (dB)", "observed", "gamma0 → dB, median-aligned (−2.18 dB), VV stretch [−22.5, −4] dB"),
        ("flood-mask", "flood-mask.png", "Bago — FloodUNet v1 detected flood extent (new water)", "derived", "post p>0.5 − pre p>0.5 − WorldCover permanent water; components <0.08 ha removed"),
        ("exposure-mask", "exposure-mask.png", "Bago — flooded cropland (flood ∩ WorldCover cropland)", "derived", "flood extent ∩ WorldCover 2021 class 40"),
        ("flood-prob", "flood-probability.png", "Bago — FloodUNet v1 flood probability overlay", "derived", "sigmoid probability, alpha scaled above 0.30, permanent water masked"),
        ("cropland", "cropland-mask.png", "Bago — WorldCover 2021 cropland overlay", "observed", "class 40"),
        ("permanent-water", "permanent-water.png", "Bago — WorldCover 2021 permanent-water baseline overlay", "observed", "class 80"),
    ):
        add(
            f"bago-{key}",
            f"apps/web/public/data/flood-bago/{fname}",
            title=title,
            provider="ESA Copernicus / Earth Search · Planetary Computer · WorldCover 2021 · SountKyi FloodUNet v1",
            source_url="https://planetarycomputer.microsoft.com/dataset/sentinel-1-rtc",
            license="Copernicus Sentinel data (free, attribution) · CC-BY 4.0 (WorldCover) · project model",
            attribution=ATTRIBUTION["sentinel"],
            acquired_at="2024-09-04 / 2024-09-16 / 2024-10-08",
            retrieved_at=f_ret,
            data_kind=kind,
            bbox=f_aoi,
            crs="EPSG:4326 render bounds; area computed in EPSG:32646",
            resolution="10 m analysis grid (SAR read from 20 m overviews)",
            processing=proc,
        )
    add(
        "bago-exposure-geojson",
        "apps/web/public/data/flood-bago/exposure.geojson",
        title="Bago — flood extent & flooded-cropland polygons (120 features)",
        provider="SountKyi FloodUNet v1",
        source_url="ml/training/train_unet.py",
        license="Project original (model derived from Sen1Floods11, CC-BY 4.0)",
        attribution=ATTRIBUTION["sen1floods11"],
        acquired_at="2024-09-16",
        retrieved_at=f_ret,
        data_kind="derived",
        bbox=f_aoi,
        crs="EPSG:4326",
        resolution="vectorised at 40 m, simplified ~30 m",
        processing="10 m raster mask → 40 m block-any → polygons ≥3–5 ha → simplified",
    )

    # --- agriculture case overlays ------------------------------------------------
    a_aoi = agri.get("aoi", {}).get("bbox")
    a_dates = agri.get("dates", {})
    for key, fname, title, kind, proc in (
        ("truecolor-dry", "truecolor-2026-03-15.webp", "Magway — Sentinel-2 L2A true colour, 15 Mar 2026 (dry season)", "observed", "visual COG decimate 4 → 1200 px lon/lat render grid"),
        ("truecolor-post", "truecolor-2026-11-30.webp", "Magway — Sentinel-2 L2A true colour, 30 Nov 2026 (post-monsoon)", "observed", "visual COG decimate 4 → 1200 px lon/lat render grid"),
        ("anomaly-dry", "anomaly-2026-03-cropland.png", "Magway — NDVI anomaly, Mar 2026 vs 2024–25 March baseline (cropland)", "derived", "NDVI current − mean(NDVI 2024-03-20, 2025-03-25), SCL cloud masked, WorldCover cropland only"),
        ("anomaly-post", "anomaly-2026-11-cropland.png", "Magway — NDVI anomaly, Nov 2026 vs 2024–25 November baseline (cropland)", "derived", "NDVI current − mean(NDVI 2024-11-15, 2025-11-30), SCL cloud masked, WorldCover cropland only"),
        ("ndvi-dry", "ndvi-2026-03-15-cropland.png", "Magway — NDVI classes, 15 Mar 2026 (cropland)", "observed", "NDVI = (NIR − Red)/(NIR + Red), L2A BOA reflectance, classed palette"),
        ("ndvi-post", "ndvi-2026-11-30-cropland.png", "Magway — NDVI classes, 30 Nov 2026 (cropland)", "observed", "NDVI = (NIR − Red)/(NIR + Red), L2A BOA reflectance, classed palette"),
        ("ndvi-baseline-mar", "ndvi-baseline-2024-2025-03-cropland.png", "Magway — baseline NDVI mean, Mar 2024 & Mar 2025 (cropland)", "derived", "pixel-wise mean of two same-season scenes"),
    ):
        add(
            f"magway-{key}",
            f"apps/web/public/data/agri-magway/{fname}",
            title=title,
            provider="ESA Copernicus Sentinel-2 L2A (Earth Search) · ESA WorldCover 2021",
            source_url="https://earth-search.aws.element84.com/v1/collections/sentinel-2-l2a",
            license="Copernicus Sentinel data (free, attribution) · CC-BY 4.0 (WorldCover)",
            attribution=ATTRIBUTION["sentinel"],
            acquired_at=f"{a_dates.get('current_dry', '2026-03-15')} / {a_dates.get('current_post', '2026-11-30')}",
            retrieved_at=f_ret,
            data_kind=kind,
            bbox=a_aoi,
            crs="EPSG:4326 render bounds; area computed in EPSG:32646 (20 m)",
            resolution="20 m analysis grid",
            processing=proc,
        )
    add(
        "magway-aoi",
        "apps/web/public/data/agri-magway/aoi.geojson",
        title="Magway case-study AOI boundary",
        provider="SountKyi",
        source_url="scripts/data/prepare_magway_agri.py",
        license="Project original",
        attribution="SountKyi",
        acquired_at=None,
        retrieved_at=f_ret,
        data_kind="derived",
        bbox=a_aoi,
        crs="EPSG:4326",
        resolution="bbox polygon",
    )

    # --- weather, simulation, model, catalog -------------------------------------
    for key, title in (("bago", "Open-Meteo ERA5/ERA5-Land daily series — Taungoo (Bago)"), ("magway", "Open-Meteo ERA5/ERA5-Land daily series — Magway")):
        add(
            f"weather-{key}-daily",
            f"apps/web/public/data/weather/{key}-daily.json",
            title=title,
            provider="Open-Meteo archive API (Copernicus C3S / ECMWF reanalysis)",
            source_url="https://open-meteo.com/en/docs/historical-weather-api",
            license="CC BY 4.0 (Open-Meteo)",
            attribution=ATTRIBUTION["openmeteo"],
            acquired_at="2024–2026 daily series; 2015–2023 climatology",
            retrieved_at=f_ret,
            data_kind="derived",
            crs="point / nearest reanalysis grid cell",
            resolution="ERA5 ~25 km · ERA5-Land ~11 km",
            processing="daily aggregation, monthly sums, 2015–2023 same-month climatology and anomaly %",
        )
    if sim:
        add(
            "simulation-terrain",
            "apps/web/public/data/simulation/terrain.bin",
            title="Taungoo AOI elevation grid (80 m, int16 ×10 m) — Copernicus DEM GLO-30",
            provider="ESA / Copernicus · Microsoft Planetary Computer",
            source_url="https://planetarycomputer.microsoft.com/dataset/cop-dem-glo-30",
            license="Copernicus DEM free and open licence",
            attribution="© DLR e.V. 2010-2014 / © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the EU and ESA",
            acquired_at=None,
            retrieved_at=sim.get("provenance", {}).get("dem", {}).get("retrieved_at"),
            data_kind="observed",
            bbox=sim.get("grid", {}).get("bbox"),
            crs="EPSG:32646",
            resolution="80 m scenario grid (from 30 m DEM)",
            processing="two GLO-30 COG tiles (N18E096, N19E096) read at 90 m overviews, bilinear to 80 m grid, int16 ×10 m",
        )
        add(
            "simulation-masks",
            "apps/web/public/data/simulation/masks.bin",
            title="Taungoo scenario masks: main-stem river seeds + cropland (80 m)",
            provider="ESA WorldCover 2021 v200 · SountKyi",
            source_url="https://esa-worldcover.org/en/data-access",
            license="CC-BY 4.0",
            attribution=ATTRIBUTION["worldcover"],
            acquired_at="2021",
            retrieved_at=sim.get("provenance", {}).get("masks", {}).get("retrieved_at", f_ret),
            data_kind="derived",
            bbox=sim.get("grid", {}).get("bbox"),
            crs="EPSG:32646",
            resolution="80 m",
            processing="permanent-water max / cropland fraction ≥25% per 80 m cell; seeds = components ≥250 cells east of x=850000",
        )
    earthnet = read_json(ROOT / "ml" / "evaluation" / "earthnet_metrics.json")
    model = earthnet["model"]
    add(
        "sountkyi-earthnet",
        "apps/web/public/data/earthnet.json",
        title="SountKyi EarthNet v1 — trained nine-task national checkpoint",
        provider="SountKyi (PyTorch training · NumPy and TypeScript inference)",
        source_url="ml/train_earthnet.py",
        license="Project original; input-source licences retained in their catalogue entries",
        attribution="SountKyi · EarthNet v1 · rule-guided multi-task learning",
        acquired_at=model["trained_at"],
        retrieved_at=model["trained_at"],
        data_kind="derived",
        resolution="21 inputs → 64 SiLU → 48 SiLU → 9 outputs",
        processing="Whole-region holdout evaluation; bounded domain-reference residuals. Fidelity metrics measure agreement with the domain reference, not observed-outcome accuracy.",
    )
    add(
        "sountkyi-earthnet-metrics",
        "ml/evaluation/earthnet_metrics.json",
        title="EarthNet v1 spatial-holdout fidelity metrics and training history",
        provider="SountKyi",
        source_url="ml/train_earthnet.py",
        license="Project original",
        attribution="SountKyi",
        acquired_at=model["trained_at"],
        retrieved_at=model["trained_at"],
        data_kind="derived",
    )

    manifest = {
        "name": "SountKyi asset manifest",
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "note": "Analysis-ready assets are bundled for offline use; raw satellite archives and Sen1Floods11 training chips stay in the pipeline cache (gitignored, not redistributed). All paths are relative to the repository root.",
        "assets": assets,
    }
    write_json(MANIFEST, manifest)
    # compact copy for the web app (without checksums of huge files is unnecessary; include all)
    write_json(PUBLIC_DATA / "manifest.json", manifest)
    log(f"manifest written: {len(assets)} assets, total {sum(a['bytes'] for a in assets) / 1e6:.1f} MB")


if __name__ == "__main__":
    main()
