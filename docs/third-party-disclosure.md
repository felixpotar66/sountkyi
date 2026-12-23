# Third-party software, data, models & AI-tool disclosure

Required by the AI Innovation Challenge & Technology Showcase 2027 proposal rules: state dataset sources and usage rights; identify third-party software, open-source software and AI tools used, including names and manner of use. **Update the team/AI-tool rows to match what the team actually uses before submission.**

## 1. Open-source software & frameworks (used as tools; not modified and redistributed)

| Component | Version | Licence | How it is used |
|---|---|---|---|
| Next.js | 16.5.3 | MIT | Web application framework (App Router, route handlers, production server) |
| React / React DOM | 19.3.1 | MIT | UI runtime |
| TypeScript | 5.9.3 | Apache-2.0 | Type checking (strict) |
| Tailwind CSS + @tailwindcss/postcss | 4.3.5 | MIT | Styling utilities; design tokens in `globals.css` |
| MapLibre GL JS | 5.24.2 | BSD-3-Clause | 2D vector/raster map rendering, image overlays, swipe map, markers |
| Apache ECharts (`echarts/core`) | 6.1.0 | Apache-2.0 | Trend, training-curve and mini charts |
| Zustand | 5.1.0 | MIT | Client UI/preference state |
| TanStack Query | 5.108.9 | MIT | Client data fetching/caching |
| Radix UI primitives (dialog, tabs, tooltip, dropdown-menu, popover, slider, switch) | 1.x–2.x | MIT | Accessible dialogs, tabs, menus, sliders, switches, tooltips |
| lucide-react | 1.94.0 | ISC | Icons |
| clsx / tailwind-merge | 2.1.1 / 3.7.3 | MIT | Class name utilities |
| Fonts: Inter, IBM Plex Mono, Noto Sans Myanmar | via `next/font` (Google Fonts) | SIL Open Font License 1.1 | Self-hosted at build time (offline) |
| FastAPI / Starlette / Pydantic | ≥0.115 / ≥0.30 / ≥2.7 | MIT / BSD-3-Clause / MIT | Local model API service |
| Uvicorn | ≥0.30 | BSD-3-Clause | ASGI server for the local API |
| PyTorch | 2.16.0 | BSD-3-Clause | Project training of EarthNet v1; deployed inference uses NumPy and TypeScript |
| NumPy / SciPy / Pillow | ≥1.26 / ≥1.11 / ≥10 | BSD-3-Clause / HPND | Arrays, connected components, PNG artifacts |
| rasterio (GDAL) / pyproj (PROJ) | ≥1.3 / ≥3.6 | BSD-3-Clause / MIT | Cloud-optimized GeoTIFF reads, reprojection, area CRS |
| requests / httpx / python-dotenv / certifi | current | Apache-2.0 / BSD / BSD / MPL-2.0 | HTTP, env loading, certificates |
| pytest | current | MIT | Automated tests |
| Node.js | 24.24.0 LTS | MIT | Runtime (installed locally under `~/.local/opt/node`) |
| pnpm | 10.34.10 | MIT | Workspace package manager |
| Python | 3.13.9 | PSF-2.0 | Service + pipeline runtime |

Node/Python dependencies are pinned in `pnpm-lock.yaml`, `apps/web/package.json` and `services/api/requirements.txt`.

## 2. Datasets, imagery & models (all open, no-login; provenance in `data/manifest.json`)

| Source | Provider | Licence / terms | How used |
|---|---|---|---|
| **Sentinel-1 RTC (γ0, VV+VH)** — pre 2024-09-04, post 2024-09-16 | ESA Copernicus via Microsoft Planetary Computer | Copernicus Sentinel data — free, attribution required | Bago flood inputs, model inference, overlays |
| **Sentinel-2 L2A** — Bago 2024-10-08 (4 tiles); Magway 18 scenes 2024-03 → 2026-12 (tile 46QFH) | ESA Copernicus via Earth Search (Element 84 / AWS Open Data) | Copernicus Sentinel data — free, attribution required | True-colour context, NDVI / anomaly analysis |
| **ESA WorldCover 2021 v200** (10 m) tiles N18E096, N18E093 | ESA WorldCover project | CC-BY 4.0 | Cropland mask, permanent-water baseline, scenario masks |
| **Copernicus DEM GLO-30** tiles N18E096, N19E096 | ESA / Copernicus via Microsoft Planetary Computer | Copernicus DEM free and open licence (attribution) | Scenario Lab elevation |
| **SountKyi EarthNet v1** — 4,969 parameters + spatial-holdout metrics | SountKyi | Project original; source-data licences retained in their entries | One trained multi-task network for crop condition, yield, pest and six hazards across 14 regions and 74 districts |
| **VIIRS SNPP true colour** 2026-02-15 (GIBS WMTS) | NASA EOSDIS GIBS | NASA imagery — free/open with attribution | National backdrop |
| **geoBoundaries gbOpen MMR** ADM0/1/2 | geoBoundaries (wmgeolab) | CC-BY 4.0 | Region/district boundaries, labels |
| **Open-Meteo ERA5 / ERA5-Land** archive | Open-Meteo (Copernicus C3S / ECMWF reanalysis) | CC BY 4.0 (Open-Meteo) | Rainfall, ET0, soil-moisture context |
| **UN OCHA** Myanmar Flood Situation Report, 16 Sep 2024 | United Nations in Myanmar | Public information — cited link only | Event context (not redistributed) |
| **World Bank** Myanmar Sep 2024 Typhoon Yagi Floods (Apr 2025) | World Bank | Public report — cited link only | Context only (different period/method) |

No pre-trained model weights were used; **SountKyi EarthNet v1 is trained by this project** with PyTorch on cached ERA5/USGS/geographic features and transparent domain-reference targets. The 21 → 64 SiLU → 48 SiLU → 9 multi-task network is implemented in `ml/train_earthnet.py`, with portable NumPy and TypeScript inference in `ml/earthnet.py` and `apps/web/lib/ai/earthnet.ts`. Evaluation measures agreement with the domain reference, not independently observed forecast accuracy.

Attribution lines displayed in the app: *“Contains modified Copernicus Sentinel data 2024–2026, processed by SountKyi”*, *“ESA WorldCover 2021 v200 (10 m), © ESA WorldCover project / Contains modified Copernicus Sentinel data”*, *“NASA EOSDIS GIBS / VIIRS imagery”*, *“geoBoundaries gbOpen (www.geoboundaries.org), CC-BY 4.0”*, *“Open-Meteo ERA5 / ERA5-Land reanalysis”*, *“Sen1Floods11 (Bonafilia et al., CVPRW 2020), CC-BY-4.0”*, *“© DLR e.V. 2010-2014 / © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the EU and ESA”*.

## 3. AI tools & generative AI (to be confirmed/updated by the team)

The prototype implementation was produced with AI coding assistance. Disclose all tools actually used by the team:

| Tool / model | Where used | Team review |
|---|---|---|
| OpenCode coding agent (model: `opencode-go/deepseek-v4.1-flash`) | Code generation and editing for the web app, FastAPI service, data pipeline, tests, documentation drafts, Burmese translation drafts | Team must review and own the submitted code; verify final list |
| DeepSeek API (`deepseek-flash`) | **Inside the product**: Professional Analyst, Farmer Advisor, crop guidance, investigation reports and simulation copilot. Uses system-computed evidence; it does not perform EarthNet numerical inference or alter scores | Next.js server routes only; requires `DEEPSEEK_API_KEY` and connectivity |
| (Add any other AI assistants used, e.g. ChatGPT, Claude, Codex, Antigravity, Kimi…) | | |

Burmese strings in `lib/i18n/dictionary.ts` were drafted with AI assistance and are flagged **pending native-speaker review**.

## 4. Originality & ownership
- Original branding (SountKyi name, logo, palette), original UI code, original EarthNet training script/checkpoint and data pipeline were created for this project. No proprietary code, logos or screenshots from AUREUM or ANYAR were copied; those sites were used only as high-level design inspiration.
- Third-party material is limited to the open-source libraries, datasets and cited context reports above.
- The project is not a resubmission of an earlier international-award-winning project; confirm eligibility with the organisers if any component is reused from prior work.
