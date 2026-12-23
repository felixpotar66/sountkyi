# Model card — SountKyi EarthNet v1

**Model ID:** `sountkyi-earthnet-v1` · **Version:** v1 · **Status:** trained, evaluated and deployed throughout SountKyi  
**Task:** shared multi-task prediction of crop condition, yield, pest risk and six hazards for Myanmar's 14 regions and 74 districts.  
**Artifacts:** `ml/earthnet.py`, `ml/train_earthnet.py`, `apps/web/lib/ai/earthnet.ts`, `apps/web/lib/ai/earthnet-weights.ts`, `apps/web/public/data/earthnet.json`, `ml/evaluation/earthnet_metrics.json`.  
**Checkpoint SHA-256:** `dee38e5ed41c7eebc8c013b05e63243adbe1f845ecbad939b0cf32435ab802a1`

## 1. Purpose and deployment

EarthNet supplies one numerical intelligence layer to the national map, Agriculture, Hazards, Investigations, Simulation, farmer district outlooks and crop recommendations. A user can select any supported region or district and inspect the live neural activations and nine task outputs in `/engine`.

Numerical inference runs locally in TypeScript in the web application. The optional FastAPI service exposes the same checkpoint through NumPy for API access and parity testing. Neither path requires a language-model request. DeepSeek composes explanations, investigation reports, crop guidance and scenario proposals on the server; it does not assign the numerical prediction scores.

The model is a **rule-guided neural distillation system**. It learns documented agronomic and hazard reference functions from environmental and geographic features. Transparent reference formulas bound the learned residuals, retaining the established score behavior while using a genuinely trained neural network for prediction.

## 2. Architecture

```text
21 normalized input features
  → Linear(21, 64) + SiLU
  → Linear(64, 48) + SiLU
  → Linear(48, 9), one output per task
  → bounded domain-reference residual
  → published output
```

- **4,969 learned parameters**, initialized and trained by this project; no pre-trained model weights were used.
- Inputs are normalized using statistics from the fitting partition and clipped to ±8 standard deviations.
- SiLU is `x × sigmoid(x)`. Exported inference clips its argument to ±30 for numerical stability, then clips the normalized output to 0–1.
- The same shared hidden representation feeds all nine task outputs. There are not separate local models for each region or tab.

| Output | Scale | Domain-reference tolerance |
|---|---:|---:|
| Crop condition (`cci`) | 0–100 | ±1 point |
| Flood, drought, cyclone, earthquake, wildfire, landslide | 0–100 each | ±1 point each |
| Pest and disease risk (`pest`) | 0–100 | ±1 point |
| Yield (`yield_t_ha`) | t/ha | ±0.05 t/ha |

The published value is `reference + clip(raw_neural_output − reference, −tolerance, +tolerance)`. The Engine exposes the raw neural output, residual, guard status and published value for every task.

## 3. Inputs

The 21 aligned features are:

- 30-day and 90-day rainfall percentiles; antecedent precipitation percentile; soil saturation.
- 30-day mean temperature; dry-, humid- and hot-day shares; 90-day ET0 water-balance deficit.
- Flood-prone geography, slope class, coastal exposure, fire-prone land cover and cyclone seasonality.
- VIIRS active-fire density, fault-zone proximity and USGS catalog density.
- Attainable main-crop yield, crop-calendar greenness, and explicit landslide-terrain and cyclone-coastal response factors.

The response factors preserve the documented geographic attenuation of landslide and cyclone scores. The stored `model_input` on every region and district contains exactly these 21 features, allowing Python and TypeScript to consume the same vector without reconstructing it from explanatory text.

## 4. Training data and split

The training pipeline reads the real cached ERA5 daily series, USGS earthquake history and Myanmar geographic parameters. VIIRS/fire inputs and attainable-yield/calendar data enter through the national feature builder.

- Region climate series: **4,373 days**, 2015-01-01 through 2026-12-21.
- District climate series: **807 days**, 2024-10-06 through 2026-12-21.
- Real feature samples: **2,541 fitting**, **378 validation**, **831 test**.
- Scenario perturbations: **10,164** additional fitting samples; **12,705** total fitting samples.
- Latest snapshot: **88 locations**, excluded from fitting.
- Spatial holdout: **Chin, Mandalay and Rakhine** are entirely excluded from fitting; **Kayah and Mon** form the validation partition. The other nine regions supply the fitting samples.

Targets come from the transparent reference functions, not observed yield or disaster-outcome labels. Consequently, the evaluation below measures **fidelity to the domain reference**, not independently measured forecast accuracy.

## 5. Training configuration

| Item | Value |
|---|---|
| Framework | PyTorch 2.16.0+cpu |
| Epochs | 650; selected checkpoint at epoch 645 |
| Batch size | 256 |
| Optimizer | AdamW |
| Initial learning rate | 0.004 |
| Schedule | CosineAnnealingLR |
| Loss | Weighted multi-task Smooth L1 |
| Seed | 42 |
| Device | CPU |
| Recorded wall time | 44.44 s |

The training file records the complete training and validation loss history. Reproduce with:

```bash
services/api/.venv/Scripts/python.exe -u ml/train_earthnet.py
services/api/.venv/Scripts/python.exe scripts/data/build_national.py
services/api/.venv/Scripts/python.exe scripts/data/build_catalog.py
```

On macOS/Linux, use `services/api/.venv/bin/python`. The trainer exports the portable artifact, generated TypeScript weights and measured metrics; these files must be regenerated together rather than edited manually.

## 6. Spatial-holdout evaluation

**831 samples from Chin, Mandalay and Rakhine.** Score metrics use the 0–100 scale; yield uses t/ha. Raw MAE measures the neural output before applying the domain guard.

| Task | Raw MAE | RMSE | R² | Guarded MAE |
|---|---:|---:|---:|---:|
| Crop condition | 0.20567 | 0.29950 | 0.99970 | 0.20381 |
| Flood | 0.22067 | 0.35039 | 0.99950 | 0.21283 |
| Drought | 0.18725 | 0.27027 | 0.99987 | 0.18725 |
| Cyclone | 0.11660 | 0.15680 | 0.99998 | 0.11660 |
| Earthquake | 0.24076 | 0.38410 | 0.99893 | 0.23626 |
| Wildfire | 0.31993 | 0.44493 | 0.99954 | 0.31491 |
| Landslide | 0.20059 | 0.27928 | 0.99988 | 0.20053 |
| Pest and disease | 0.51132 | 0.66050 | 0.99912 | 0.46069 |
| Yield | 0.01381 t/ha | 0.01910 | 0.99936 | 0.01357 t/ha |

Across the eight 0–100 tasks, raw **score MAE is 0.25035 points**, RMSE is **0.38240**, and guarded score MAE is **0.24161**. Raw yield MAE is **0.01381 t/ha**. All nine task-level holdout R² values exceed 0.998.

For the latest 88-location snapshot, raw score MAE is **0.14122 points** and raw yield MAE is **0.00816 t/ha**. These values are generated by `evaluate()` from the exported checkpoint and the held-out or latest feature rows.

## 7. Runtime and resource use

The recorded training-host NumPy benchmark includes the neural forward pass and domain-reference guards for **88 locations × 201 iterations**:

- Median: **2.6025 ms per national batch**.
- 95th percentile: **3.9767 ms per national batch**.

The `/engine` page provides a user-triggered TypeScript benchmark on the current browser. Browser measurements are reported separately because hardware, JavaScript engine and page workload differ from the Python training host.

The model is small enough to bundle for local inference. National cached outputs preserve offline maps and reports; Simulation performs immediate neural inference with no network request.

## 8. Interpretation and limitations

1. Held-out metrics quantify agreement with the documented domain reference, not accuracy against measured crop yields, pest incidence or disaster outcomes.
2. ERA5, USGS, VIIRS and geographic inputs retain their own observational or derived provenance and limitations.
3. The domain guard deliberately limits departures from the established scores. Large residuals are clamped; the Engine identifies when this occurs.
4. Scenario climate controls are sensitivity inputs. Individual hazard adjustments are explicit user-controlled score-point changes applied after neural inference.
5. Crop recommendations combine EarthNet district risks with crop calendars, field constraints, rotation fit, farmer priorities and market data. DeepSeek supplies the language layer without adding crops or changing scores.
6. No personal data is used in model fitting or inference.

Authoritative current values are always read from `ml/evaluation/earthnet_metrics.json` and the generated `/data/models.json` registry.
