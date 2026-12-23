import type { EarthNetTask } from "@/lib/ai/earthnet";

export interface EarthNetOutputMetric {
  mae: number;
  rmse: number;
  r2: number | null;
  max_abs_error: number;
  guarded_mae: number;
  guard_rate_pct: number;
}

export interface EarthNetEvaluation {
  samples: number;
  score_mae: number;
  score_rmse: number;
  guarded_score_mae: number;
  yield_mae_t_per_ha: number;
  guarded_yield_mae_t_per_ha: number;
  outputs: Record<EarthNetTask, EarthNetOutputMetric>;
}

export interface EarthNetTrainingPoint {
  epoch: number;
  train_loss: number;
  validation_loss: number;
  lr: number;
}

export interface ModelsFile {
  updated_at: string;
  earth_net: {
    id: string;
    name: string;
    version: string;
    status: string;
    task: string;
    framework: string;
    architecture: string;
    params: number;
    checkpoint: string;
    checkpoint_sha256: string;
    trained_at: string;
    dataset: string;
    input: string;
    feature_names: string[];
    feature_specs: { key: string; label: string; min: number; max: number }[];
    guard: { strategy: string; tolerance: Record<EarthNetTask, number> };
    split: { strategy: string; train_regions: string[]; validation_regions: string[]; test_regions: string[] };
    test_metrics: EarthNetEvaluation;
    latest_snapshot: EarthNetEvaluation;
    benchmark: { locations_per_batch: number; iterations: number; median_ms: number; p95_ms: number; note: string };
    training: {
      seed: number;
      epochs: number;
      best_epoch: number;
      batch_size: number;
      optimizer: string;
      learning_rate: number;
      scheduler: string;
      loss: string;
      device: string;
      torch: string;
      trained_at: string;
      elapsed_seconds: number;
      target_method: string;
      real_feature_samples: Record<string, number>;
      perturbed_training_samples: number;
      history: EarthNetTrainingPoint[];
    };
    limitations: string[];
  };
  analyst: { provider: string; default_model: string; fallback: string };
  national?: {
    id: string;
    name: string;
    status: string;
    anchor: string;
    inputs: string;
    models: { id: string; name: string; task: string; formula: string; outputs: string[] }[];
  };
}
