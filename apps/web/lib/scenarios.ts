import { EARTHNET, runEarthNet, type EarthNetInput, type EarthNetScores, type EarthNetTask } from "@/lib/ai/earthnet";
import type { HazardId, LevelKey, RegionPrediction } from "@/lib/data/types";

export interface WhatIfDeltas {
  rainPct: number;
  tempC: number;
  satPct: number;
  hazardAdjustments?: Partial<Record<HazardId, number>>;
}

export interface WhatIfResult {
  flood: number;
  drought: number;
  pest: number;
  cci: number;
  yieldTHa: number;
  productionT: number;
  rain90Mm: number;
  tempC: number;
  hazards: Record<HazardId, number>;
  model: {
    id: string;
    guarded: EarthNetTask[];
    residual: EarthNetScores;
  };
}

export const BASELINE_DELTAS: WhatIfDeltas = { rainPct: 0, tempC: 0, satPct: 0 };
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
export function levelOf(score: number): LevelKey {
  return score >= 75 ? "high" : score >= 55 ? "elevated" : score >= 35 ? "moderate" : "low";
}

export function scenarioInput(region: RegionPrediction, deltas: WhatIfDeltas): EarthNetInput {
  const base = region.model_input;
  const temperature = base.tmean30_c + deltas.tempC;
  const rain90Mm = Math.max(0, region.crop.rain90_mm * (1 + deltas.rainPct / 100));
  const et0Base = Math.max(1, region.crop.rain90_mm / Math.max(0.01, 1 - base.et0_deficit));
  const et0 = Math.max(1, et0Base * (1 + deltas.tempC * 0.03));
  return {
    ...base,
    rain30_pct: clamp(base.rain30_pct + deltas.rainPct * 0.5, 0, 100),
    rain90_pct: clamp(base.rain90_pct + deltas.rainPct * 0.5, 0, 100),
    api_pct: clamp(base.api_pct + deltas.satPct * 0.8 + deltas.rainPct * 0.25, 0, 100),
    soil_sat: clamp(base.soil_sat + deltas.satPct / 100, 0, 1),
    tmean30_c: temperature,
    dry30_share: clamp(base.dry30_share - deltas.rainPct * 0.004, 0, 1),
    humid30_share: clamp(base.humid30_share + deltas.rainPct * 0.005, 0, 1),
    hot30_share: clamp(base.hot30_share + Math.max(0, deltas.tempC) * 0.025, 0, 1),
    et0_deficit: clamp((et0 - rain90Mm) / et0, 0, 1),
  };
}

export function runNationalWhatIf(region: RegionPrediction, deltas: WhatIfDeltas): WhatIfResult {
  const inference = runEarthNet(scenarioInput(region, deltas));
  const unchanged = deltas.rainPct === 0 && deltas.tempC === 0 && deltas.satPct === 0;
  const adjust = (id: HazardId, value: number) => Number(clamp(value + (deltas.hazardAdjustments?.[id] ?? 0), 0, 100).toFixed(1));
  const cci = unchanged ? region.crop.cci : inference.scores.cci;
  const pest = unchanged ? region.pest.score : inference.scores.pest;
  const yieldTHa = unchanged ? region.yield.t_per_ha : inference.scores.yield_t_ha;
  const flood = adjust("flood", unchanged ? region.hazard.flood.score : inference.scores.flood);
  const drought = adjust("drought", unchanged ? region.hazard.drought.score : inference.scores.drought);
  return {
    flood,
    drought,
    pest: Number(pest.toFixed(1)),
    cci: Number(cci.toFixed(1)),
    yieldTHa: Number(yieldTHa.toFixed(2)),
    productionT: Math.round(region.yield.production_t + (yieldTHa - region.yield.t_per_ha) * region.yield.cropland_ha),
    rain90Mm: Math.round(Math.max(0, region.crop.rain90_mm * (1 + deltas.rainPct / 100))),
    tempC: Number((region.model_input.tmean30_c + deltas.tempC).toFixed(1)),
    hazards: {
      flood,
      drought,
      cyclone: adjust("cyclone", region.hazard.cyclone.score),
      earthquake: adjust("earthquake", region.hazard.earthquake.score),
      wildfire: adjust("wildfire", unchanged ? region.hazard.wildfire.score : inference.scores.wildfire),
      landslide: adjust("landslide", unchanged ? region.hazard.landslide.score : inference.scores.landslide),
    },
    model: { id: EARTHNET.model.id, guarded: inference.guarded, residual: inference.residual },
  };
}
