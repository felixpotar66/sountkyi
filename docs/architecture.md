# Architecture

SountKyi is a pnpm monorepo with a Next.js frontend, one trained EarthNet multi-task neural network, a reproducible Python training/data pipeline and an optional synchronous FastAPI inference service. Numerical inference runs locally in TypeScript in the web app. DeepSeek provides language and explanation services through Next.js server routes.

## 1. Numerical intelligence flow

```text
ERA5 daily climate · USGS earthquake history · VIIRS/fire · Myanmar geography
                                  │
                    scripts/data/build_national.py
                    21 aligned features per location
                                  │
                ┌─────────────────┴─────────────────┐
                │                                   │
       ml/train_earthnet.py                 cached national inputs
       PyTorch training                       14 regions + 74 districts
       whole-region holdout                           │
                │                                     │
       SountKyi EarthNet v1                            │
       21 → 64 SiLU → 48 SiLU → 9                     │
       4,969 learned parameters                        │
                │                                     │
       public/data/earthnet.json                       │
       lib/ai/earthnet-weights.ts                      │
                │                                     │
       NumPy / TypeScript forward pass ◄───────────────┘
       + bounded domain-reference residual
                │
       crop condition · yield · pest · six hazards
                │
       Overview · Explore · Agriculture · Disasters · Investigations
       Simulation · Engine · farmer outlooks · crop recommendations
```

One checkpoint supplies all nine outputs. The per-task domain formulas are guardrails and training targets, not separately deployed AI models. The published value is the domain reference plus the neural residual, limited to ±1 point for 0–100 tasks and ±0.05 t/ha for yield.

Every region and district in `public/data/national/predictions.json` stores:

- `model_input`: exactly 21 finite environmental/geographic features.
- `model_trace`: model identity, raw neural outputs, residuals and guarded-output names.
- Published crop, yield, pest and hazard values, with source, units and methods.

The root `model` block ties the predictions to the same model identity and SHA-256 recorded in `/data/models.json` and `ml/evaluation/earthnet_metrics.json`. TypeScript and Python consume the same feature vector; no driver text is parsed to reconstruct numerical inputs.

## 2. Frontend

`apps/web` uses Next.js 16 App Router, React 19, strict TypeScript and Tailwind 4. `app/(workspace)` contains the Professional shell and `app/(farmer)` contains the Farmer shell. The mode chooser is always available at `/`.

| Area | Implementation |
|---|---|
| Overview, Explore, Agriculture, Disasters | `features/national/NationalExperience` with shared selection from `features/national/Scope` |
| National maps | `NationalMapPanel`, district choropleths and ranking; `MyanmarScene`/`Myanmar3D` lazily render extruded region geometries with React Three Fiber/Three.js and a MapLibre fallback |
| VIIRS | `ViirsExplorer` provides 12/24/36-month series, month controls, satellite raster comparisons and CSV export |
| Investigations | `InvestigationsClient` accepts region, district or coordinate areas; generated reports save locally, export and print |
| Simulation | `SimulationClient` calls `lib/scenarios.ts`, which modifies stored EarthNet features and immediately runs the exported network; explicit hazard adjustments are separate user controls |
| Engine | `EngineClient` renders actual activations and learned connections, nine task heads, raw/guarded/published outputs, loss history, spatial-holdout metrics and a real browser benchmark |
| Data | `DataClient` filters eight nationwide datasets and exposes cached JSON/GeoJSON/checkpoint manifests |
| Farmer | Region preview then confirmation, field drawing, district EarthNet outlooks, crop planning, WFP price evidence and DeepSeek Advisor |

Shared preferences persist theme, language and UI scale. Investigations save at most 30 reports in browser storage. No conversations or plant photos are persisted server-side.

## 3. Local inference contracts

### TypeScript — default deployed path

`apps/web/lib/ai/earthnet.ts` loads the generated `earthnet-weights.ts` artifact, normalizes all 21 inputs, performs the three learned linear transformations with SiLU hidden activations, and applies the domain-reference guards. `benchmarkEarthNet()` times actual national batches using `performance.now()`.

This path powers live Simulation and the Engine without HTTP requests. National cached scores retain their published rounded precision; scenarios recompute from the modified input vector. DeepSeek is not called for the neural forward pass.

### Optional FastAPI service — port 8787

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/v1/health` | Service status, model identity, parameter count, checkpoint presence/hash and system information |
| GET | `/api/v1/models` | EarthNet model card and national task registry |
| POST | `/api/v1/earthnet/infer` | Synchronous NumPy inference with exact 21-feature validation |
| GET | `/api/v1/investigations` | Bundled investigation seed data |
| GET | `/api/v1` | Service root; documentation is at `/api/docs` |

Inference request:

```json
{
  "features": {
    "rain30_pct": 50,
    "rain90_pct": 50,
    "api_pct": 50,
    "soil_sat": 0.5,
    "tmean30_c": 27,
    "dry30_share": 0.5,
    "humid30_share": 0.5,
    "hot30_share": 0.2,
    "et0_deficit": 0.4,
    "flood_prone": 0.5,
    "slope": 0.3,
    "coastal": 0.2,
    "fire_prone": 0.4,
    "cyclone_season": 0.5,
    "fire_detect_norm": 0,
    "fault_proximity": 0.4,
    "catalog_density": 0.4,
    "y_pot": 4,
    "calendar_factor": 0.7,
    "landslide_gate": 0.7,
    "cyclone_gate": 0.5
  }
}
```

The service returns only JSON-serializable fields: `model_id`, `outputs`, `raw_outputs`, `residual_outputs`, `guarded_outputs` and `elapsed_ms`. Invalid, missing, additional or out-of-range features receive the common `{code, message, details, request_id}` validation response. `/api/engine/[...path]` is the optional same-origin Next.js proxy to this service.

## 4. DeepSeek language layer

DeepSeek runs only in Next.js server handlers using the existing `ai` and `@ai-sdk/deepseek` packages. `DEEPSEEK_API_KEY` stays server-side.

| Route | Role |
|---|---|
| `/api/chat` | Professional analyst with nationwide data/model tools |
| `/api/public/advisor` | Farmer advisor with field observations and plant-photo understanding |
| `/api/recommendations` | Explanations for system-ranked crop options; no added crops or changed numerical scores |
| `/api/investigations` | Structured report language grounded in system-computed area evidence |
| `/api/simulation` | Interpret a request into bounded scenario controls; server-side EarthNet computes outcomes |

Local computed results remain available when the provider is not configured or cannot be reached. Model and dataset tools read the generated national registry and eight-entry connected catalogue. The model evidence ID is `sountkyi-earthnet-v1`.

## 5. Training, evaluation and regeneration

`ml/train_earthnet.py` extracts real monthly feature rows from the cached ERA5/USGS inputs, assigns whole regions to fitting, validation or test partitions, adds bounded scenario perturbations to fitting data and trains the network with weighted multi-task Smooth L1 loss.

- Fitting: 2,541 real samples from nine regions, plus 10,164 scenario perturbations.
- Validation: 378 samples from Kayah and Mon.
- Test: 831 samples from the entirely held-out Chin, Mandalay and Rakhine regions.
- Latest snapshot: all 88 locations, excluded from fitting.
- Output artifact: 4,969 parameters, one shared checkpoint, normalization and domain tolerances.

Metrics compare neural outputs with the documented domain reference. They are fidelity metrics, not independently observed forecast accuracy. The generated JSON and TypeScript weights are produced by the same training command.

```bash
services/api/.venv/Scripts/python.exe scripts/data/fetch_national.py
services/api/.venv/Scripts/python.exe -u ml/train_earthnet.py
services/api/.venv/Scripts/python.exe scripts/data/build_national.py
services/api/.venv/Scripts/python.exe scripts/data/build_catalog.py
services/api/.venv/Scripts/python.exe scripts/data/build_manifest.py
```

Use `services/api/.venv/bin/python` on macOS/Linux. `build_national.py` regenerates predictions and the national model registry. `build_catalog.py` builds eight connected entries without legacy segmentation-model datasets. `build_manifest.py` records hashes for the actual checkpoint and metrics.

## 6. Offline, security and verification

The service worker caches core pages, national data, `/data/models.json`, `/data/datasets.json` and `/data/earthnet.json`. Its cache version follows the production script filename, so a new build refreshes the warm cache. Map labels are HTML, fonts are self-hosted and no glyph server is needed. External AI language requests and new observations require connectivity.

No secrets enter the client bundle. Numerical inputs are validated; server-side AI outputs use schemas and do not override system-owned scores. External source titles and text are treated as untrusted evidence.

```bash
pnpm typecheck && pnpm lint && pnpm test && pnpm build
```

Tests cover real model forward passes, all 88 locations, all nine guards, Python↔TypeScript parity, checkpoint hashes, spatial-holdout metric recomputation, scenario outcomes, API validation and measured TypeScript inference time.
