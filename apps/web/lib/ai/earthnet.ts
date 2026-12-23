import { EARTHNET_WEIGHTS } from "./earthnet-weights";

export const EARTHNET_FEATURES = [
  "rain30_pct", "rain90_pct", "api_pct", "soil_sat", "tmean30_c",
  "dry30_share", "humid30_share", "hot30_share", "et0_deficit",
  "flood_prone", "slope", "coastal", "fire_prone", "cyclone_season",
  "fire_detect_norm", "fault_proximity", "catalog_density", "y_pot",
  "calendar_factor", "landslide_gate", "cyclone_gate",
] as const;

export type EarthNetFeature = (typeof EARTHNET_FEATURES)[number];
export type EarthNetInput = Record<EarthNetFeature, number>;
export type EarthNetTask = "cci" | "flood" | "drought" | "cyclone" | "earthquake" | "wildfire" | "landslide" | "pest" | "yield_t_ha";
export type EarthNetScores = Record<EarthNetTask, number>;

export interface EarthNetArtifact {
  model: {
    id: string;
    name: string;
    version: string;
    status: string;
    task: string;
    framework: string;
    architecture: string;
    params: number;
    checkpoint: string;
    trained_at: string;
    dataset: string;
    input: string;
  };
  feature_names: EarthNetFeature[];
  feature_specs: { key: EarthNetFeature; label: string; min: number; max: number }[];
  outputs: EarthNetTask[];
  normalization: { mean: number[]; std: number[] };
  layers: { name: string; activation: string; weights: number[][]; bias: number[] }[];
  guard: { strategy: string; tolerance: EarthNetScores };
}

export interface EarthNetPrediction {
  scores: EarthNetScores;
  raw: EarthNetScores;
  reference: EarthNetScores;
  residual: EarthNetScores;
  guarded: EarthNetTask[];
  activations: number[][];
}

export const EARTHNET = EARTHNET_WEIGHTS as unknown as EarthNetArtifact;
export const EARTHNET_TASKS = EARTHNET.outputs;
export const EARTHNET_TOLERANCE = EARTHNET.guard.tolerance;
const clamp = (value: number, min = 0, max = 1) => Math.max(min, Math.min(max, value));

export function earthNetReference(input: EarthNetInput): EarthNetScores {
  const tempSuit = clamp(1 - Math.abs(input.tmean30_c - 26.5) / 12);
  const tempFavor = clamp(1 - Math.abs(input.tmean30_c - 27) / 6);
  const cci = clamp(0.5 * input.api_pct + 0.3 * input.rain90_pct + 20 * tempSuit, 0, 100);
  const pest = clamp(100 * (0.4 * tempFavor + 0.35 * input.humid30_share + 0.25 * (1 - cci / 100)), 0, 100);
  const cycloneGate = input.cyclone_gate;
  const landslideGate = input.landslide_gate;
  const wildfire = input.fire_detect_norm > 0
    ? 100 * (0.35 * input.dry30_share + 0.35 * input.fire_prone + 0.15 * input.hot30_share + 0.15 * input.fire_detect_norm)
    : 100 * (0.4 * input.dry30_share + 0.4 * input.fire_prone + 0.2 * input.hot30_share);
  return {
    cci,
    flood: clamp(0.4 * input.rain30_pct + 36 * input.flood_prone + 24 * input.soil_sat, 0, 100),
    drought: clamp(50 * (1 - input.rain90_pct / 100) + 30 * input.dry30_share + 20 * input.et0_deficit, 0, 100),
    cyclone: clamp(100 * (0.7 * input.coastal + 0.3 * input.cyclone_season), 0, 100) * cycloneGate,
    earthquake: clamp(55 * input.fault_proximity + 45 * input.catalog_density, 0, 100),
    wildfire: clamp(wildfire, 0, 100),
    landslide: clamp(100 * (0.6 * input.rain30_pct / 100 + 0.4 * input.slope) * landslideGate, 0, 100),
    pest,
    yield_t_ha: input.y_pot * (0.3 + 0.7 * cci / 100) * (0.88 + 0.12 * tempSuit) * (1 - 0.22 * pest / 100),
  };
}

function taskScores(values: number[]): EarthNetScores {
  return Object.fromEntries(EARTHNET_TASKS.map((key, index) => [key, values[index]])) as EarthNetScores;
}

export function runEarthNet(input: EarthNetInput): EarthNetPrediction {
  const features = EARTHNET.feature_names.map((key) => input[key]);
  if (features.some((value) => !Number.isFinite(value))) throw new Error("EarthNet requires all 21 finite input features");
  let activation = features.map((value, index) => clamp((value - EARTHNET.normalization.mean[index]) / EARTHNET.normalization.std[index], -8, 8));
  const activations = [activation];
  EARTHNET.layers.forEach((layer, layerIndex) => {
    const next = layer.weights.map((weights, outputIndex) => {
      let sum = layer.bias[outputIndex];
      for (let index = 0; index < weights.length; index += 1) sum += weights[index] * activation[index];
      if (layerIndex === EARTHNET.layers.length - 1) return sum;
      const bounded = clamp(sum, -30, 30);
      return bounded / (1 + Math.exp(-bounded));
    });
    activation = next;
    activations.push(next);
  });
  const scales = EARTHNET_TASKS.map((key) => key === "yield_t_ha" ? 6 : 100);
  const raw = taskScores(activation.map((value, index) => clamp(value) * scales[index]));
  const reference = earthNetReference(input);
  const residual = taskScores(EARTHNET_TASKS.map((key) => raw[key] - reference[key]));
  const scores = taskScores(EARTHNET_TASKS.map((key) => reference[key] + clamp(residual[key], -EARTHNET_TOLERANCE[key], EARTHNET_TOLERANCE[key])));
  const guarded = EARTHNET_TASKS.filter((key) => Math.abs(residual[key]) > EARTHNET_TOLERANCE[key] + 1e-6);
  return { scores, raw, reference, residual, guarded, activations };
}

export function benchmarkEarthNet(inputs: EarthNetInput[], iterations = 201) {
  const timings: number[] = [];
  for (let index = 0; index < iterations; index += 1) {
    const start = performance.now();
    inputs.forEach(runEarthNet);
    timings.push(performance.now() - start);
  }
  timings.sort((a, b) => a - b);
  return {
    locations: inputs.length,
    iterations,
    medianMs: timings[Math.floor(timings.length / 2)],
    p95Ms: timings[Math.floor(timings.length * 0.95)],
  };
}
