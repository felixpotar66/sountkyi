# SountKyi — Earth Intelligence for Myanmar

SountKyi connects agricultural and disaster intelligence across Myanmar through two workspaces: a nationwide Professional command centre and a Burmese-first Farmer planning experience.

**SountKyi EarthNet v1**, one project-trained multi-task neural network, supplies crop condition, yield, pest risk and six hazard outputs throughout the app. It covers **14 states/regions and 74 districts**. DeepSeek provides the language and explanation layer through Next.js server routes; numerical inference stays local.

## Quick start

Requirements: Node.js 24 LTS, pnpm 10, and optionally Python 3.11+ for training and the FastAPI parity service.

```bash
pnpm install
pnpm build
pnpm demo
```

Open `http://localhost:3100`. The optional local API listens at `http://127.0.0.1:8787` when `services/api/.venv` is installed.

```bash
pnpm dev           # web development server + optional local API
pnpm start         # production Next.js server only
pnpm api           # synchronous NumPy EarthNet service
pnpm typecheck
pnpm lint
pnpm test          # browser-side TypeScript tests + Python API/ML tests
pnpm build
```

The production app bundles national data, boundaries, model weights, maps and self-hosted fonts. Core analysis and Simulation work without internet. DeepSeek explanations require a connection and a server-only key in `apps/web/.env.local`:

```text
DEEPSEEK_API_KEY=…
```

Do not expose the key in client code or commit environment files. `SOUNTKYI_API_URL`, `SOUNTKYI_API_PORT`, `SOUNTKYI_WEB_PORT` and `SOUNTKYI_CORS_ORIGINS` are optional service settings.

For a fresh local Python environment with model-training and geospatial extras, install `services/api/requirements-dev.txt`; `services/api/requirements.txt` holds only the lightweight NumPy runtime dependencies used on Vercel.

## Deploying to Vercel (Services)

`vercel.json` at the repository root defines two services (keep Vercel's **Root Directory** at the repository root and select the Services framework preset):

- `web` (`apps/web`, Next.js): public catch-all `/(.*)`. Declares a service binding to `api` that injects `SOUNTKYI_API_URL` at runtime — do **not** set `SOUNTKYI_API_URL` manually in project environment variables.
- `api` (`services/api`, FastAPI, entrypoint `app.main:app`): runs `python prepare_vercel.py` at build time to bundle `ml/earthnet.py` and its three JSON data artifacts, since Vercel only bundles files inside the service root. Its `/api/v1/*` endpoints are exposed publicly via a `/api/v1/(.*)` rewrite, while all other `/api/*` paths stay on Next.js route handlers. Browser calls reach FastAPI through the existing same-origin `/api/engine/*` proxy and `/api/system` probe using the private binding.

Set `DEEPSEEK_API_KEY` in Vercel Project Settings → Environment Variables (Production and Preview) for AI chat. Run services together locally with `vercel dev` (on Windows, Developer Mode or symlink privileges are needed for the Vercel CLI builder cache).

## Workspaces

| Route | Experience |
|---|---|
| `/` | Animated mode chooser, illustrated workflow, national intelligence and persistent mode links |
| `/overview` | Interactive Three.js/WebGL Myanmar scene, region/district rankings and national signals |
| `/explore` | Nationwide map exploration and 12/24/36-month VIIRS analysis with date controls and exports |
| `/agriculture` | EarthNet crop condition, yield, pest and three-month outlooks across the country |
| `/disasters` | Flood, drought, cyclone, earthquake, wildfire and landslide intelligence with visible comparisons |
| `/investigations` | Arbitrary region/district/coordinate investigations, integrated DeepSeek reports and local saves/exports |
| `/simulation` | Immediate EarthNet climate scenarios, explicit hazard sensitivities, national outcomes and an AI copilot |
| `/engine` | Live neural activations, all nine task heads, domain guards, training evidence and browser benchmarks |
| `/data` | Eight connected national datasets/model artifacts with source, coverage, licence and cached manifests |
| `/farmer` | Two-tap region selection, field drawing, district outlooks, crop planning, market evidence and AI Advisor |

Reports are integrated into Investigations. Bago and Magway are ordinary regions in the national data, not special case-study workflows.

## EarthNet v1

```text
ERA5 climate + USGS history + VIIRS/fire + Myanmar geography
  → 21 aligned features
  → 64 SiLU units → 48 SiLU units
  → 9 task outputs
  → bounded domain-reference residual
  → published scores, maps, reports and crop guidance
```

- **4,969 learned parameters**, trained by this project in PyTorch; no pre-trained weights.
- Outputs: crop condition, flood, drought, cyclone, earthquake, wildfire, landslide, pest risk and yield.
- One shared hidden representation feeds every output and every app experience.
- Published scores stay within **±1 point** of their domain reference; yield stays within **±0.05 t/ha**.
- Cached predictions are generated in Python with portable NumPy inference. Live scenarios use the exported TypeScript weights. The optional FastAPI endpoint uses the same NumPy implementation.

### Training and evaluation

The trainer uses actual cached ERA5 daily series, USGS earthquake history and Myanmar geographic parameters. Region histories cover 4,373 days and district histories cover 807 days, ending on 2026-12-21.

| Partition | Regions | Real samples |
|---|---|---:|
| Fitting | Nine regions | 2,541 |
| Validation | Kayah, Mon | 378 |
| Spatial-holdout test | Chin, Mandalay, Rakhine | 831 |

An additional 10,164 scenario perturbations bring the fitting set to 12,705 samples. Training uses weighted multi-task Smooth L1 loss, AdamW, cosine learning-rate scheduling and 650 epochs. The selected checkpoint is epoch 645. The complete loss history and split metadata are in `ml/evaluation/earthnet_metrics.json`.

| Held-out fidelity measure | Result |
|---|---:|
| Score MAE, eight 0–100 tasks | **0.25035 points** |
| Score RMSE | **0.38240 points** |
| Guarded score MAE | **0.24161 points** |
| Yield MAE | **0.01381 t/ha** |
| Guarded yield MAE | **0.01357 t/ha** |
| Latest 88-location score MAE | **0.14122 points** |
| Latest 88-location yield MAE | **0.00816 t/ha** |

Every held-out task-level R² exceeds 0.998. These are **agreement with the documented domain reference**, not independently observed crop-yield or disaster-outcome accuracy. Training targets are rule-derived; the learned network approximates those targets while bounded guards preserve established behavior.

The training-host NumPy benchmark for 88 locations × 201 iterations measured **2.6025 ms median** and **3.9767 ms p95**. `/engine` runs a real TypeScript benchmark on the current browser and reports its measurements separately.

See [`docs/model-card.md`](docs/model-card.md) for architecture, features, per-task metrics, limitations and reproduction.

## Application architecture

```text
apps/web (Next.js 16 · React 19 · TypeScript · Tailwind 4)
  app/(workspace)/          Professional routes and shared shell
  app/(farmer)/             Farmer routes and scoped theme
  app/api/                  DeepSeek language routes, observations and service proxies
  features/                 National maps, investigations, simulation, Engine, farmer tools
  lib/ai/earthnet.ts         Local neural inference + transparent domain guards
  lib/ai/earthnet-weights.ts Generated checkpoint and normalization constants
  lib/scenarios.ts          Climate controls → 21 features → live EarthNet outcomes
  public/data/              National predictions, model metadata, boundaries, VIIRS, prices

ml/
  earthnet.py               Domain reference, feature contract and NumPy inference
  train_earthnet.py         Data extraction, spatial split, training, evaluation and export
  evaluation/               Generated training history and measured fidelity metrics

scripts/data/
  fetch_national.py         Cached ERA5, USGS and available fire/forecast inputs
  build_national.py         88 location feature vectors and cached EarthNet predictions
  build_catalog.py          Eight-entry connected national catalogue
  build_manifest.py         Hashed model/data asset registry

services/api/
  app/main.py               Health, model metadata and synchronous EarthNet inference
  app/schemas.py            Exact 21-feature validation and serializable prediction response
```

### API endpoints

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/v1/health` | EarthNet identity, checkpoint hash, runtime and system information |
| `GET` | `/api/v1/models` | Model card and nine national task heads |
| `POST` | `/api/v1/earthnet/infer` | `{features: {…21 numeric features…}}` → nine outputs, raw outputs, residuals, guards and elapsed time |
| `GET` | `/api/system` | Web health probe; cached predictions and local inference remain available without FastAPI |
| `POST` | `/api/recommendations` | EarthNet-aware crop ranking with validated DeepSeek explanations |
| `POST` | `/api/investigations` | System-computed area evidence with structured AI report language |
| `POST` | `/api/simulation` | Copilot-proposed controls with server-computed EarthNet outcomes |
| `POST` | `/api/chat`, `/api/public/advisor` | Professional and farmer conversational language layers |

The browser does not need FastAPI for numerical inference. It uses the same checkpoint directly in TypeScript. The Next.js `/api/engine/[...path]` route can proxy the optional service.

## Data and regeneration

The active national catalogue includes Open-Meteo ERA5, USGS earthquake history, NASA VIIRS observations/fire detections, geoBoundaries administrative boundaries, Myanmar geographic parameters, WFP food prices and the trained EarthNet artifact. Provider licences and processing notes stay in the generated catalogue.

Run training and regeneration from the repository root on Windows:

```bash
services/api/.venv/Scripts/python.exe scripts/data/fetch_national.py
services/api/.venv/Scripts/python.exe -u ml/train_earthnet.py
services/api/.venv/Scripts/python.exe scripts/data/build_national.py
services/api/.venv/Scripts/python.exe scripts/data/build_catalog.py
services/api/.venv/Scripts/python.exe scripts/data/build_manifest.py
```

On macOS/Linux, use `services/api/.venv/bin/python`. Fetching new observations needs internet; training and regeneration can use the existing cache. Never manually edit generated weights, prediction values or evaluation metrics.

## Verification

```bash
pnpm typecheck && pnpm lint && pnpm test && pnpm build
```

The tests cover geography, forecasts, crop rankings, investigations, scenario behavior, all 88 location feature vectors, Python↔TypeScript prediction parity, every output's domain guard, checkpoint identity, spatial-holdout metric recomputation and actual TypeScript inference timing. API tests exercise model metadata, validation and real synchronous inference.

For an offline exhibition, build once, open the production app and allow the service worker to warm its caches. Engine and Data include their model metadata and checkpoint in that offline warm-up.

## Project documents

- [Architecture](docs/architecture.md)
- [EarthNet model card](docs/model-card.md)
- [Data card](docs/data-card.md)
- [Nationwide data and release checks](docs/nationwide-rollout.md)
- [Third-party disclosure](docs/third-party-disclosure.md)
- [Working agreement](AGENTS.md)
