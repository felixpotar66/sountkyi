# AI Innovation Challenge & Technology Showcase 2027 — Proposal draft (16 items)

> Draft generated from the working v0.1 prototype on 20 Dec 2026. Fill the bracketed team fields, verify the official template (Annex 1) wording and the unofficial translation against the original Burmese announcement, and submit via the Google Form by **23 Dec 2026** (also email researchict.edu@gmail.com, copy dastfrd@gmail.com).

## 1. Project Title
**SountKyi — Earth Intelligence for Myanmar: an offline-ready satellite AI decision-support prototype for flood exposure and dry-zone crop condition**

## 2. Selected Track and Sub-field
- **Track 1 — AI Only** (software, data, algorithms and AI models; no hardware sensors or embedded devices).
- **Sub-field:** AI for Agriculture & Disaster Management.

## 3. Background / Problem Statement
Myanmar’s farms and towns face two recurring, data-poor risks: monsoon and cyclone flooding (e.g. Typhoon Yagi remnants, 8–12 September 2024, which submerged villages and paddy land across Bago, Mandalay, Ayeyarwady and other regions) and dry-zone water stress in the central plains (Magway). Decisions about where to send assessment teams, which fields to inspect, or how to prioritise recovery are often made with little timely, location-specific evidence.

Satellite data that can help — Copernicus Sentinel-1 radar (works through clouds), Sentinel-2 optical imagery and open land-cover/weather datasets — is free but scattered, technical and hard to interpret at field level. There is a gap between raw open Earth-observation data and trustworthy, plain-language decision support that local officials, students and humanitarian volunteers can use **without internet reliability or expensive software**.

## 4. Objectives
1. Build a multi-page, desktop-first, offline-capable web application that turns open satellite data into evidence-linked decision support for two verified Myanmar case studies.
2. Train and honestly evaluate a flood-segmentation AI model (Sen1 to water/flood) on open labelled data, and apply it to a real Myanmar flood event with explicit transfer limitations.
3. Quantify cropland exposure for the September 2024 Bago (Taungoo–Oktwin) floods and cropland vegetation anomalies for the 2026 dry season in Magway, with full provenance (source IDs, units, data kind, timestamps).
4. Provide a human-in-the-loop workflow: review status on every finding, saved investigations, print-ready reports, a live local inference “Engine” with model profiles, an illustrative terrain scenario lab, and an evidence-linked AI Analyst in English and Burmese.
5. Never fabricate data or coverage: unavailable areas and simulated outputs are labelled explicitly.

## 5. Proposed Solution
SountKyi is a civilian geospatial intelligence workspace with nine integrated pages: **Overview** (national map, KPIs, coverage table), **Explore** (layers, time stops, before/after swipe, AOI drawing and measurement), **Disasters** (flood workflow; drought signals), **Agriculture** (NDVI anomalies, rainfall, soil moisture, crop-exposure comparison), **Investigations** (saved, reproducible cases), **Simulation** (illustrative DEM scenario lab), **Engine** (model registry, pipeline, live local inference jobs), **Data** (licence/attribution catalog) and **Reports** (print-ready briefs + CSV). A context-aware **AI Analyst** drawer answers questions from retrieved evidence with citations.

It works in two honest modes: **Cached mode** (real precomputed analysis bundled locally — fully offline) and **Live mode** (local FastAPI service runs the trained model on demand, streams SSE progress, and powers the Analyst). Every numeric finding carries its unit, data kind (observed / derived / simulated), evidence IDs and a pending human-review badge.

## 6. AI / Technology and Methodology
**Flood segmentation model — FloodUNet v1 (project-trained):**
- Compact U-Net (4.37 M parameters, 4 down/up stages, base 24), input 2 channels Sentinel-1 VV+VH backscatter (dB), 256×256 sliding-window inference with overlap and averaged logits, sigmoid probability threshold 0.50.
- Trained on **Sen1Floods11 v1.1** hand-labelled chips (CC-BY 4.0): 431 chips re-split by **event-grouped holdout** (train 303: Ghana, India, Nigeria, Pakistan, Paraguay, USA; validation 68: Sri-Lanka, Somalia; test 60: Mekong, Spain) so no flood event leaks across splits. 30 epochs, AdamW, cosine schedule, masked BCE + soft Dice, flips/rotations/dB jitter, seed 42, PyTorch 2.16 on Apple M4 MPS.
- **Held-out test results:** IoU **0.772**, Dice **0.872**, precision 0.852, recall 0.892, pixel accuracy 95.2 % — versus VV-Otsu threshold baselines (global IoU 0.681 / Dice 0.810; per-chip IoU 0.358 / Dice 0.528). Mean per-chip IoU 0.506 / Dice 0.594 are also reported.
- **Bago application (zero-shot):** Sentinel-1A RTC (γ0 → dB, median-aligned) pre 4 Sep / post 16 Sep 2024; water = p > 0.5; permanent water excluded with WorldCover 2021 class 80; **flood extent = post water AND NOT pre water**; small components (< 0.08 ha) removed; cropland exposure via WorldCover class 40. Results: **150.6 km² flood, 14,444 ha cropland exposed (95.9 % of flood, 17.1 % of AOI cropland)**; threshold sensitivity 0.4/0.5/0.6 → 16,696 / 15,062 / 13,435 ha.
- **Vegetation analysis (Magway):** deterministic spectral index NDVI = (NIR − Red)/(NIR + Red) from 18 low-cloud Sentinel-2 L2A scenes (2024–2026), Sen2Cor SCL cloud/shadow mask, same-season two-year baseline, anomaly on WorldCover cropland. March 2026 mean anomaly +0.024 but 15.9 % of cropland < −0.10 and 8.4 % < −0.20; November 2026 near baseline; Nov–Apr ERA5 rainfall −23.6 % vs 2015–2023 climatology.
- **AI Analyst:** whitelisted tools read cached case JSON (no SQL/code execution); deterministic evidence-linked answers offline, optional Gemini composition grounded strictly in retrieved evidence; expensive jobs require explicit confirmation.
- **Scenario Lab:** real Copernicus DEM (80 m grid) + an **illustrative** connected level-set inundation with rainfall/saturation runoff term, labelled simulated throughout.
- **Human-in-the-loop:** local review toggles, pending-review status on all findings, signed report template; no automated decisions.

## 7. System Architecture / Workflow
- **Frontend:** Next.js 16 (App Router, TypeScript strict, Tailwind 4), MapLibre GL 5 (real imagery overlays, dual-map swipe, AOI draw/measure), ECharts 6, Zustand, TanStack Query, Radix primitives. Fully static cached data in `/public/data`; same-origin proxies to the API; offline fonts and HTML map labels.
- **Backend (optional, local):** FastAPI service — `/api/v1/health`, `/models`, `/jobs` (POST 202 → SQLite job store → worker thread → SSE event stream with monotonic sequence, cancel, retry), `/analyst/query`. Profiles Fast / Standard / Precision / Custom genuinely change tile size, overlap, input decimation and test-time augmentation.
- **Pipeline:** Python data scripts (STAC search → COG window reads → reprojection to UTM analysis grid → model/NDVI → lon/lat overlay render → `case.json` + GeoJSON + provenance), reproducible end-to-end; see `docs/architecture.md`.
- **Workflow:** acquire → preprocess → model/index → post-process (permanent-water exclusion, pre/post differencing) → cropland intersection → evidence-linked findings → human review → investigation → report.

## 8. Data / Dataset and Source (with usage rights)
All sources are open, require no login, and are cached only as small permitted demo assets (raw archives not redistributed; 27 assets, 27.5 MB manifest with SHA-256):
1. **Sentinel-1 RTC** (ESA Copernicus via Microsoft Planetary Computer) — free, attribution required. Bago pre 4 Sep / post 16 Sep 2024.
2. **Sentinel-2 L2A** (ESA Copernicus via Earth Search / AWS Open Data) — free, attribution. Bago true-colour context (8 Oct 2024); Magway 18 scenes 2024–2026.
3. **ESA WorldCover 2021 v200** — CC-BY 4.0. Cropland and permanent-water masks.
4. **Copernicus DEM GLO-30** (ESA via Planetary Computer) — Copernicus DEM open licence. Scenario Lab terrain.
5. **Sen1Floods11 v1.1** (Cloud to Street; Bonafilia et al., CVPRW 2020) — CC-BY 4.0. Model training/evaluation only.
6. **NASA GIBS VIIRS** true colour (15 Feb 2026) — NASA open imagery. National backdrop.
7. **geoBoundaries gbOpen MMR** ADM0/1/2 — CC-BY 4.0. Boundaries.
8. **Open-Meteo ERA5 / ERA5-Land** — CC BY 4.0 (Open-Meteo). Rainfall, ET0, soil moisture.
9. **UN OCHA** (16 Sep 2024) and **World Bank** (Apr 2025) reports — cited links only for event context.
Full licences, attribution strings, acquisition vs retrieval dates, coverage, resolution and checksums: `docs/data-card.md`, `data/manifest.json`, in-app `/data`.

## 9. Prototype / Expected Output
A working prototype (v0.1) is already running on a laptop with all nine pages, cached case studies and live local inference. Outputs: evidence-linked maps and findings; before/after swipe and AOI tools; saved investigations with notes/review status; print-ready PDF report and findings CSV; live model-job console with artifacts; illustrative scenario comparison; bilingual (English/Burmese) interface with dark and light themes. Screenshots are in `docs/screenshots/`.

## 10. Application and Benefits
- **Disaster management:** rapid, cloud-independent first-pass flood extent and cropland exposure for assessment prioritisation (screening only, human review required).
- **Agriculture:** locates fields with negative vegetation anomalies relative to same-season baselines for extension follow-up; connects rainfall/soil-moisture context.
- **Education & governance:** an understandable, inspectable demonstration of responsible Earth-observation AI for universities and departments; open, reproducible pipeline.
- **Benefits:** zero licence cost, works offline in low-bandwidth settings, transparent provenance, explicit uncertainty and human-in-the-loop design.

## 11. Innovation / Novelty
- Real end-to-end **Myanmar-focused** flood and vegetation case studies built entirely from open data, with an **event-held-out** trained U-Net and honest zero-shot transfer disclosure.
- **Local live inference Engine** with profiles that genuinely change backend parameters and SSE progress — not a mock dashboard.
- **Cached vs Live** dual-mode architecture for exhibition resilience; offline-first with real imagery, not synthetic screenshots.
- **Evidence-linked analyst** and provenance badges on every number; “not analyzed” and “simulated” shown as first-class states.
- Bilingual English/Burmese workspace with adjustable UI scale and keyboard-accessible controls.

## 12. Technology Transfer / Commercialization Potential
The pipeline and UI are domain-extensible: additional flood events, regions or crops can be added by re-running scripts on new AOIs. Potential users: disaster-management and agriculture departments, universities, humanitarian agencies, agricultural extension services and insurers/agri-businesses needing screening tools (with appropriate validation and agreements). Commercialisation could follow mutual agreement among students, the university and the department as per competition rules. Near-term next steps: field validation of Bago results, Myanmar-labelled training data partnership, near-real-time Sentinel-1 ingestion and additional regions.

## 13. Implementation Plan
- **Done (by 20 Dec 2026):** proposal groundwork; full stack scaffold; data pipeline for 2 case studies; FloodUNet v1 trained/evaluated; 9 pages; live Engine with SSE; Analyst; reports; bilingual UI; dark/light themes; tests; docs/screenshots.
- **By 23 Dec 2026:** submit proposal; [team: polish Burmese translations with a native reviewer; record 3–5 min demo video].
- **By 30 Dec 2026:** finalist announcement; incorporate feedback; field-validate Bago numbers with published reports; [team: rehearse demo].
- **3–19 Jan 2027:** freeze features; exhibition rehearsal; update model/data cards; prepare poster/booth materials; test on the exhibition laptop/projector.
- **20 Jan 2027:** final demonstration at NSPU; **22 Jan 2027:** award ceremony.

## 14. Required Hardware / Software / Resources
- **Development/demo laptop:** Apple M4, 16 GB RAM (tested); any Windows/macOS laptop with 8–16 GB RAM (CPU inference works; MPS/CUDA if available).
- **Software (all free/open-source):** Node.js 24 LTS, pnpm 10, Python 3.12/3.13 with FastAPI, PyTorch, rasterio, NumPy/SciPy, Pillow; Chrome browser. No paid services required; optional Gemini API key for natural-language phrasing.
- **Data:** free open datasets listed in item 8; ~1.2 GB cache for training/inference inputs.
- **Resources for final:** [team: exhibition laptop, charger, clicker, printed backup screenshots/report, optional router/hotspot].

## 15. Team Members’ Details
[Fill from official template: full names, university, department, year, student ID, email, phone, roles — max 3 students. Suggested roles: (1) team lead / full-stack & integration; (2) ML & geospatial pipeline; (3) UI/UX, data visualisation & documentation.] **AI-tool and third-party disclosure:** see `docs/third-party-disclosure.md` (must reflect actual team tool usage).

## 16. Project In-charge Details (if applicable)
[Fill: teacher name, designation, department, university, email, phone — if a Project In-charge is designated.]

---

### Compliance notes for submission
- Dataset sources and usage rights stated in item 8 and `docs/data-card.md`; third-party software/models/AI tools in `docs/third-party-disclosure.md`.
- Decision-support prototype for human review; no operational emergency/allocation/diagnostic instructions (stated in objectives, solution and limitations).
- Project is the team’s own creation; open-source components and data are acknowledged with licences; no personal or confidential data; no previously internationally awarded project is resubmitted.
- Verify the unofficial translation against the original Burmese announcement before relying on dates/emails: proposal deadline **23 Dec 2026**, 15 finalists **30 Dec 2026**, final **20 Jan 2027** at Naypyitaw State Polytechnic University, award ceremony **22 Jan 2027**.
