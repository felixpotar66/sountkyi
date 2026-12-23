# Limitations & responsible use

SountKyi is a **decision-support prototype** built for a student competition. It must never be presented as an operational service. This page lists the limitations shown (or embedded) in the product.

## 1. Scope
- **Two curated case studies only** — Bago Region (Taungoo–Oktwin, Sep 2024) and Magway Region (Magway–Minbu–Yenangyaung, 2026). All other states/regions are shown as **“Not analyzed”**; no national coverage is implied or estimated.
- The prototype does **not** issue flood warnings, evacuation orders, emergency routing, resource allocation, compensation or crop-disease diagnoses. All findings are marked **pending human review** and carry a local-only “reviewed” toggle for demonstration.
- No real-time or forecast feed is ingested. Imagery is historical; weather is reanalysis.

## 2. Flood case (Bago / Typhoon Yagi, Sep 2024)
- **Zero-shot model transfer:** FloodUNet v1 was trained on Sen1Floods11 events outside Myanmar; accuracy on Bago is **not validated against field or independent reference data**. Reported test metrics (IoU 0.77, Dice 0.87 on held-out Mekong/Spain) do not transfer automatically.
- **Timing:** pre-event Sentinel-1 is 4 Sep 2024 11:47 UTC; post-event is 16 Sep 2024 11:47 UTC — 4–8 days after peak flooding (10–13 Sep). Some floodwater may have receded; later flooding is not captured.
- **Radiometric alignment:** RTC gamma0 was read from 20 m overviews and aligned with a single median offset per polarisation (VV −2.18 dB, VH −2.40 dB) — an approximation, not a full cross-sensor calibration. Features finer than ~20 m are smoothed.
- **Permanent water / paddy:** excluded with the static WorldCover 2021 class 80 baseline (5,575 ha in AOI), not a dynamic water baseline. Seasonal/flooded paddy and wetlands are not separated from floodwater; “new water” = post water AND NOT pre water.
- **Area uncertainty:** areas are pixel counts on a 10 m UTM grid (1 px = 0.01 ha). Probability-threshold sensitivity: 0.40 → 16,696 ha; 0.50 → 15,062 ha; 0.60 → 13,435 ha. 15.8 % of detected flood pixels have p < 0.65. The sigmoid probability is **not** a calibrated confidence interval. 10 m SAR cannot resolve field-scale boundaries.
- **Context numbers are not validation:** UN OCHA (16/18 Sep 2024) and World Bank (Apr 2025) figures cover different periods, areas and methods and are cited as context only.
- **Live Engine jobs** run real inference on a centred **24 km × 24 km window** using cached inputs; results (e.g., Standard 69.7 km², Fast 102.7 km²) are verification runs and differ from the full-AOI curated result. Fast/Precision/Custom profiles change backend parameters and outputs; no accuracy improvement is claimed for untested profiles. GPU utilisation/memory are not instrumented and are shown as **N/A**.
- Optical context mosaic (8 Oct 2024) has 8–29 % cloud per tile and is decorative context only.

## 3. Vegetation case (Magway, 2026)
- **Greenness ≠ crop health:** NDVI is a screening indicator, not a disease diagnosis, yield forecast or official drought declaration. A near-baseline regional mean does not rule out localized negative anomalies, and vice versa (March 2026: mean anomaly +0.024 while 15.9 % of compared cropland is below −0.10 and 8.4 % below −0.20).
- **Two-year baseline only** (2024 & 2025 same-season scenes); interannual rainfall, planting calendars, crop choice, harvesting and irrigation are not controlled.
- **Coverage gaps:** 18 low-cloud months out of 36 (tile 46QFH, cloud < 30 %); monsoon months are missing. No interpolation or gap-filling.
- **Cloud masking:** Sen2Cor SCL classes 0,1,3,8,9,10,11 masked; thin cloud edges can bias NDVI low. 20 m analysis grid from 10 m bands via overviews.
- **WorldCover cropland** is a static 2021 mask (class 40, 235,105 ha in AOI, 38 %); fallow/harvested fields remain “cropland”. Screening thresholds (−0.05, −0.10, −0.20 NDVI) are conventions, not agronomic standards.
- **Weather context** is ERA5/ERA5-Land reanalysis at the nearest grid cell (not station data); −23.6 % Nov–Apr rainfall anomaly is context, not attribution.

## 4. Scenario Lab (simulation)
- **Illustrative only — not a hydrodynamic or hydrological forecast.** Real Copernicus DEM GLO-30 elevation (30 m → 80 m grid) but the inundation model is a connected level-set approximation: flooded = ground elevation ≤ water surface AND 8-connected to main-stem river seeds. No flow direction, hydraulics, roughness, flood defences, infiltration dynamics or timing.
- The runoff term (infiltration capacity 45 mm, 0.015 m per mm excess) is a transparent placeholder, not a calibrated rainfall–runoff model. Response is step-like around 33 m because the valley floor is very flat.
- River seeds are WorldCover 2021 permanent-water components ≥ 250 cells east of the reservoir — narrow channels and culverts are unresolved. Cropland fraction ≥ 25 % per cell (0.64 ha cells).
- Shown beside the observed satellite flood extent (150.6 km² / 14,444 ha, different AOI/method/resolution) **for scale only — not a validation target**.

## 5. Data, platform & UI
- Weather: CHIRPS was rate-limited during preparation and not used; ERA5 reanalysis instead. No raster elevation/soil-moisture layers are offered in Explore (soil moisture is a point series on the Agriculture page).
- Boundaries: geoBoundaries MMR ADM1 has 14 states/regions; Nay Pyi Taw Union Territory is not a separate polygon; names normalised.
- AI Analyst: deterministic answers are template-based over retrieved evidence; when Gemini is enabled, answers are grounded only in retrieved evidence but an LLM can still mis-state or omit facts — the evidence list is always shown next to the answer. No arbitrary SQL/code execution; expensive jobs require explicit confirmation. Without the local API the Analyst and Engine are unavailable (Cached mode still works for everything else).
- Local persistence (investigations, notes, review flags) is stored in the browser only; nothing is sent to a server. “Reviewed” marks are a demo aid, not an audit trail.
- Burmese translations were drafted with AI assistance and **require native-speaker review** before the final showcase.
- Accessibility: keyboard focus styles, reduced-motion support, text + colour status carriers, UI scale 100/115/130 %. Mobile is simplified (desktop-first exhibition target 1440×900 / 1920×1080).

## 6. Responsible-use statement
Outputs are screening aids for qualified reviewers. Decisions about evacuations, relief allocation, compensation, agricultural advice or land use remain with humans and responsible authorities. Where data is missing, SountKyi says so and shows nothing rather than an estimate.
