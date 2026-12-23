# Five-minute demo script & exhibition checklist

**Setup before judges arrive**

```bash
export PATH="$HOME/.local/bin:$PATH"
cd ~/Desktop/AIproject
pnpm demo            # web :3100 + local API :8787 (live mode)
```

- Open `http://localhost:3100` in Chrome (full screen, 1440×900 or 1920×1080). Settings → **Reset workspace** to clear notes/reviews, then leave dark theme, English.
- Optional pre-warm: run one **Fast** job on `/engine` (≈1 s; first job also caches WorldCover masks) and delete nothing else. Leave the jobs list showing the fresh run.
- Offline fallback: if the API is stopped, the header shows **Cached mode** — every page except live Engine jobs and the Analyst still works (all real precomputed analysis). The Analyst drawer explains how to start `pnpm api`.
- Keep a second tab on `/reports` if you want to show a print preview quickly (⌘P → Save as PDF).

---

## Run of show (≈5:00)

| Time | Page | Action | What to say (key points) |
|---|---|---|---|
| **0:00–0:30** | `/` Overview | Let the national VIIRS map load; hover/click **Bago**, then **Magway**; point at KPI row and table | “SountKyi is a Myanmar-focused geospatial decision-support prototype for agriculture and disasters. Two verified case studies — real Sentinel-1 and Sentinel-2 data, an open flood model trained by us. 2 of 14 regions are analyzed; the rest say *not analyzed* — we don’t fabricate coverage.” |
| **0:30–1:15** | `/explore?case=magway-vegetation-2026` or `/agriculture` | On **Agriculture**: switch date **15 Mar 2026 ↔ 30 Nov 2026**, switch *Anomaly / NDVI / Baseline*, then flip **Compare Mar ↔ Nov (swipe)** and drag the divider | “Sentinel-2 NDVI over WorldCover cropland, 20 m, cloud-masked with SCL. March 2026 is close to the 2024–25 baseline on average (+0.024), but 15.9 % of cropland — 35,410 ha — is below −0.10 and 8.4 % below −0.20. That’s the point of the tool: locate localized anomalies for field follow-up, not declare a drought. Rainfall from ERA5 was 23.6 % below climatology.” |
| **1:15–2:00** | `/disasters?case=bago-flood-yagi-2024` | Show the default **before/after swipe** (drag it), then turn swipe off and toggle overlays (flood, exposure, permanent water, probability) | “Bago, Taungoo–Oktwin, Typhoon Yagi September 2024. Sentinel-1 pre 4 Sep and post 16 Sep — same orbit, no clouds. Blue is new water after removing pre-event water and WorldCover permanent water; amber is flooded cropland. UN OCHA reported 30+ villages submerged at Taungoo.” |
| **2:00–2:45** | `/engine` | Click **Run inference** (Standard selected; drag threshold if time allows) and narrate the stage highlight, SSE log, queue; when done show artifact preview; optionally cancel the next run or mention Retry | “This is a real local PyTorch model, not a mock. FloodUNet v1 — a 4.4 M-parameter U-Net trained on Sen1Floods11 with an event-held-out split: test IoU 0.77, Dice 0.87 versus 0.68 / 0.81 for a global VV-Otsu threshold. The profile cards change real parameters: Fast runs at half resolution, Precision adds 4-way flip TTA. This job runs on a 24 km verification window; the curated case covers the full 2,496 km² AOI. GPU utilisation is N/A — we don’t invent telemetry.” |
| **2:45–3:30** | `/disasters` lower panels or `/explore` | Scroll to **Cropland exposure** and **Model & uncertainty**: 150.6 km² flood, 14,444 ha cropland (95.9 % of flood; 17.1 % of AOI cropland); threshold sensitivity row; then in **Findings & human review** click **Mark reviewed** on two findings | “Every number carries units, its data kind — observed, derived or simulated — evidence IDs and a pending-review badge. 15.8 % of flood pixels have low model margin. Threshold 0.4–0.6 moves the extent between 16.7k and 13.4k ha. Review decisions stay local; nothing is automated.” |
| **3:30–4:15** | `/simulation` | Click **Dry season → Normal monsoon → Extreme rain**; nudge the rainfall slider; show baseline-vs-scenario table | “A Scenario Lab on a real Copernicus DEM of the floodplain, but the inundation model is illustrative — connected level-set, no hydraulics — labelled simulated everywhere, including on the image. It is for intuition and discussion, never a forecast. Observed 150.6 km² is shown for scale only.” |
| **4:15–5:00** | Any page + **AI Analyst** + `/reports` | Open **AI Analyst** (top bar). Ask *“How much cropland was flooded in Bago?”* → show evidence chips and tools. Then click suggestion *“Run the flood model with the fast profile”* → show **Needs confirmation** → Cancel (or Confirm). Finally open **Reports** → **Print / Save as PDF** (or Export findings CSV) | “The Analyst is evidence-linked: whitelisted tools read the cached case data, answers cite evidence IDs, and expensive jobs need confirmation. It works offline deterministically; with a Gemini key it only rephrases the same retrieved evidence. Finally, any investigation becomes a print-ready report with methods, provenance, limitations and a human sign-off box.” |

**Closing line:** “SountKyi is honest by design: two real, verified case studies, a real trained model, explicit provenance, and human review at every step. Thank you.”

---

## Backup talking points for Q&A

- **Why is Bago zero-shot?** No open Myanmar hand-labelled flood dataset was available; we trained and evaluated on Sen1Floods11 with event grouping and disclose the transfer limitation. Test metrics are on Mekong & Spain, not Myanmar.
- **Why does Fast give ~103 km² vs Standard ~70 km² in the window?** Coarser 20 m effective input changes the probability field; profiles are not claimed to improve accuracy — Standard is the reported configuration, which matches the curated full-AOI run method.
- **Why is the Engine preview image only a window?** Live demo speed (≈1 s Fast, ≈7 s Standard on M4 MPS); the cached case study is full AOI (5777×4320 px, 10 m).
- **Why did Magway not show a drought?** Because the data didn’t: aggregate NDVI is slightly above baseline. The tool reports localized negative anomalies and rainfall deficit instead — that is a feature, not a failure.
- **What about other regions?** Not analyzed; the data pipeline can be extended to more AOIs, but nothing is simulated to fill gaps.
- **Is any of it simulated?** Only the Scenario Lab (clearly labelled) and the Engine’s live-window verification differs from the cached full-AOI case. Everything else is observed or derived from real satellite/reanalysis data.
- **Gemini usage:** optional, server-side only; without a key the Analyst returns deterministic evidence-linked answers; the mode badge shows which path produced each answer.

## Acceptance spot-checks (before presenting)

- [ ] `pnpm demo` → header shows **Live service**; status bar shows `FloodUNet v1 · Sen1Floods11 v1.1`.
- [ ] Overview map renders offline; clicking Bago/Magway updates inspector, table and map highlight.
- [ ] Explore: toggle a layer, drag opacity, switch time stops, toggle swipe and drag the handle, draw an AOI (Enter to finish), drag a vertex, export GeoJSON, measure distance/area, press Esc.
- [ ] Disasters: swipe on by default; turning it off reveals overlay chips; Mark reviewed updates progress; Drought tab renders.
- [ ] Agriculture: date/mode controls change the map; swipe compares Mar ↔ Nov; chart tooltips work.
- [ ] Investigations: create, rename, duplicate, delete (confirm), notes persist after page reload.
- [ ] Engine: Fast job finishes ≈1 s, Standard ≈7 s; Cancel a Precision job; Retry/Run again works; preview PNG loads.
- [ ] Simulation: presets and sliders update stats; watermark “ILLUSTRATIVE SCENARIO — NOT A FORECAST” visible.
- [ ] Data: search + kind filter; `/data#flood-unet-v1` scrolls/highlights.
- [ ] Reports: switch source; print preview hides the app chrome; CSV downloads.
- [ ] Analyst: English and Burmese questions; confirmation flow for run jobs; evidence chips visible.
- [ ] Theme toggle (dark/light), EN/မြန်မာ toggle, UI scale 115 %, Reset workspace in Settings.
- [ ] No console errors; works with Wi-Fi disabled (Cached mode still serves pages, maps and reports).
