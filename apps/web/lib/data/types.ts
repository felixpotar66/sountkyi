import type { EarthNetInput } from "@/lib/ai/earthnet";

/** Shared data contracts for the cached SountKyi case-study JSON produced by scripts/data/*.py */

export type DataKind = "observed" | "derived" | "simulated" | "unavailable";
export type BBox = [number, number, number, number];
export type MapTheme = "dark" | "light";

export interface LayerDef {
  id: string;
  label: string;
  src: string;
  bounds: BBox;
  group: string;
  kind: DataKind;
  visible_default: boolean;
  opacity: number;
  credit?: string;
}

export interface SourceDef {
  id: string;
  name: string;
  provider: string;
  source_url: string;
  license: string;
  attribution: string;
  acquired_at?: string;
  retrieved_at?: string;
  data_kind: DataKind;
  note?: string;
  resolution_m?: number;
  scene_id?: string;
  scene_ids?: string[];
  tile?: string;
  orbit?: string;
  crs?: string;
  [k: string]: unknown;
}

export interface Finding {
  id: string;
  title: string;
  value: number | null;
  unit: string;
  data_kind: DataKind;
  method: string;
  confidence?: string;
  evidence_ids: string[];
  review_status: "pending" | "reviewed";
  limitations: string;
}

export interface TimelineItem {
  date: string;
  label: string;
  kind: "scene" | "event" | string;
  data_kind: DataKind;
}

export interface LegendDef {
  title: string;
  items: { label: string; color: string }[];
}

// ---------------------------------------------------------------------------
// Flood case
// ---------------------------------------------------------------------------

export interface FloodLandcoverRow {
  class_id: number;
  class: string;
  area_ha: number;
  share_pct: number;
}

export interface FloodStats {
  aoi_area_ha: number;
  valid_area_ha: number;
  permanent_water_ha: number;
  water_pre_ha: number;
  water_post_ha: number;
  flood_extent_ha: number;
  persistent_water_ha: number;
  receded_water_ha: number;
  cropland_total_ha: number;
  cropland_flooded_ha: number;
  cropland_water_post_ha: number;
  flood_share_of_valid_pct: number;
  flood_extent_km2: number;
  cropland_flooded_km2: number;
  cropland_share_of_flood_pct: number;
  cropland_exposed_pct: number;
  flood_by_landcover: FloodLandcoverRow[];
  uncertainty: {
    aoi_prob_band_pct: number;
    flood_low_margin_pct: number;
    flood_mean_prob: number;
    flood_p10_prob: number;
    note: string;
  };
  threshold_sensitivity: Record<string, { flood_extent_ha: number; cropland_flooded_ha: number }>;
}

export interface FloodCase {
  id: string;
  kind: "flood";
  region_id: string;
  title: string;
  title_my: string;
  short: string;
  short_my: string;
  generated_at: string;
  summary: string;
  event: { name: string; onset: string; window: string; context: string };
  aoi: { name: string; bbox: BBox; center: [number, number]; area_km2: number; crs_analysis: string; resolution_m: number; render_px: [number, number] };
  scenes: { role: string; id: string; provider: string; acquired_at: string; orbit?: string; relative_orbit?: number; polarizations?: string[]; data_kind: DataKind }[];
  timeline: TimelineItem[];
  layers: LayerDef[];
  stats: FloodStats;
  findings: Finding[];
  model: {
    id: string;
    name: string;
    version: string;
    threshold: number;
    checkpoint_sha256?: string;
    trained_at?: string;
    dataset: string;
    test_metrics?: { iou?: number; dice?: number; precision?: number; recall?: number; test_events?: string[] };
  };
  processing: {
    pipeline: string[];
    radiometric_alignment: {
      method: string;
      sen1floods11_train_median_db: { vv: number; vh: number };
      bago_median_db_before: { vv: number; vh: number };
      offset_applied_db: { vv: number; vh: number };
    };
    permanent_water_baseline: string;
    cropland_definition: string;
    resolution_m: number;
    crs_area: string;
    elapsed_seconds: number;
  };
  sources: SourceDef[];
  limitations: string[];
  overlays: Record<string, string>;
  evidence_ids: string[];
}

// ---------------------------------------------------------------------------
// Agriculture case
// ---------------------------------------------------------------------------

export interface AgriAnomalyStats {
  cropland_common_ha: number;
  cropland_common_pct_of_aoi_cropland: number;
  ndvi_current_mean: number;
  ndvi_baseline_mean: number;
  anomaly_mean: number;
  anomaly_median: number;
  anomaly_p10: number;
  anomaly_p90: number;
  share_strong_negative_pct: number;
  share_negative_pct: number;
  share_mild_negative_pct: number;
  share_neutral_pct: number;
  share_positive_pct: number;
  area_negative_ha: number;
  area_strong_negative_ha: number;
  cropland_total_ha: number;
}

export interface AgriSeriesPoint {
  month: string;
  date: string;
  scene_id: string;
  cloud_pct_scene: number;
  valid_cropland_pct: number;
  ndvi_cropland_mean: number | null;
  ndvi_cropland_p10: number | null;
  ndvi_cropland_p50: number | null;
  ndvi_cropland_p90: number | null;
}

export interface AgriCase {
  id: string;
  kind: "vegetation";
  region_id: string;
  title: string;
  title_my: string;
  short: string;
  short_my: string;
  generated_at: string;
  summary: string;
  aoi: { name: string; bbox: BBox; center: [number, number]; area_km2: number; crs_analysis: string; resolution_m: number; render_px: [number, number] };
  dates: { current_dry: string; baseline_dry: string[]; current_post: string; baseline_post: string[] };
  scenes: { role: string; id?: string; ids?: string[]; acquired_at: string | string[]; provider: string; data_kind: DataKind }[];
  layers: LayerDef[];
  legends: {
    ndvi: LegendDef;
    anomaly: LegendDef;
    anomaly_thresholds: { strong_negative: number; negative: number; mild_negative: number; positive: number };
  };
  stats: {
    cropland_total_ha: number;
    cropland_share_of_aoi_pct: number;
    dry_march_2026: AgriAnomalyStats;
    post_november_2026: AgriAnomalyStats;
    recovery_nov_vs_mar_2026: { cropland_common_ha: number; ndvi_change_mean: number; share_increased_pct: number; share_decreased_pct: number };
    series_months: number;
    series_missing_months: string[];
  };
  series: AgriSeriesPoint[];
  weather_context: {
    dry_season_months?: string[];
    dry_season_precip_mm?: number;
    dry_season_climatology_mm?: number;
    dry_season_anomaly_pct?: number | null;
    soil_moisture_0_7_mar?: { month: string; value: number | null }[];
    soil_moisture_0_7_nov?: { month: string; value: number | null }[];
    note?: string;
  };
  findings: Finding[];
  processing: {
    pipeline: string[];
    cloud_mask: string;
    cropland_definition: string;
    resolution_m: number;
    crs_area: string;
    elapsed_seconds: number;
  };
  sources: SourceDef[];
  limitations: string[];
  overlays: Record<string, string>;
  evidence_ids: string[];
}

// ---------------------------------------------------------------------------
// Weather, models, investigations, overview
// ---------------------------------------------------------------------------

export interface WeatherDaily {
  date: string;
  precip_mm: number | null;
  et0_mm?: number | null;
  sm_0_7?: number | null;
  sm_7_28?: number | null;
}

export interface WeatherMonthly {
  month: string;
  precip_mm: number;
  et0_mm: number | null;
  sm_0_7: number | null;
  clim_mm: number;
  anomaly_pct: number | null;
}

export interface WeatherFile {
  id: string;
  case_region: string;
  name: string;
  point: { lat: number; lon: number };
  grid_point: { lat: number | null; lon: number | null; elevation_m: number | null; timezone: string | null };
  source: {
    provider: string;
    source_url: string;
    license: string;
    attribution: string;
    retrieved_at: string;
    data_kind: DataKind;
    resolution_note: string;
  };
  daily_start: string | null;
  daily_end: string | null;
  daily: WeatherDaily[];
  monthly: WeatherMonthly[];
  monthly_climatology_2015_2023: Record<string, number>;
  units: Record<string, string>;
}

export interface RegionIndex {
  id: string;
  name: string;
  name_my: string;
  label: [number, number];
}

export interface RegionIndexFile {
  generated_at: string;
  regions: RegionIndex[];
}

export interface ModelMetrics {
  model: {
    id: string;
    name: string;
    architecture: string;
    params: number;
    checkpoint: string;
    checkpoint_sha256: string;
    threshold: number;
    input: string;
    norm: { clip: number[]; mean: number[]; std: number[] };
  };
  training: {
    dataset: string;
    seed: number;
    epochs: number;
    batch_size: number;
    crop: number;
    optimizer: string;
    lr: number;
    weight_decay: number;
    scheduler: string;
    loss: string;
    augmentation: string;
    device: string;
    torch: string;
    platform: string;
    processor: string;
    trained_at: string;
    elapsed_seconds: number;
    best_epoch: number;
    best_val_dice: number;
    best_val_iou: number;
    history: { epoch: number; train_loss: number; lr: number; val_dice?: number; val_iou?: number; val_precision?: number; val_recall?: number; seconds: number }[];
  };
  split: {
    strategy: string;
    note: string;
    train_events: string[];
    valid_events: string[];
    test_events: string[];
    chips: { train: number; valid: number; test: number };
  };
  test: {
    tp: number;
    fp: number;
    fn: number;
    tn: number;
    iou: number;
    dice: number;
    precision: number;
    recall: number;
    accuracy: number;
    mean_chip_iou: number;
    mean_chip_dice: number;
    chips: number;
    per_event: Record<string, { chips: number; iou: number; dice: number; precision: number; recall: number; tp: number; fp: number; fn: number; tn: number; accuracy: number }>;
  };
  baselines: Record<string, { threshold_db?: number; mean_threshold_db?: number; iou: number; dice: number; precision: number; recall: number; accuracy: number }>;
  caveats: string[];
}

export interface InvestigationFindingRef {
  id: string;
  title: string;
  value: number | null;
  unit: string;
  review_status: "pending" | "reviewed";
}

export interface Investigation {
  id: string;
  title: string;
  case_id: string;
  region_id: string;
  kind: "flood" | "vegetation" | "custom";
  created_at: string;
  updated_at: string;
  status: "draft" | "in_review" | "reviewed";
  aoi: { bbox: BBox; name: string };
  scene_ids: string[];
  layers: string[];
  model_version?: string;
  notes: string;
  findings: InvestigationFindingRef[];
  evidence_ids: string[];
  curated?: boolean;
}

export interface OverviewPayload {
  generated_at: string;
  latest_acquisition: { date: string; label: string; region: string };
  kpis: {
    crop: {
      ndvi: number;
      baseline: number;
      anomaly: number;
      series_date: string;
      negative_share_pct: number;
      area_negative_ha: number;
      post_ndvi: number;
      post_date: string;
    };
    flood: { extent_km2: number; extent_ha: number; cropland_ha: number; cropland_share_pct: number };
    pending_findings: number;
    total_findings: number;
  };
  regions: {
    id: string;
    name: string;
    name_my: string;
    coverage: "flood" | "vegetation" | "national" | null;
    findings_pending: number;
    case_id: string | null;
    headline: string | null;
  }[];
}

// ---------------------------------------------------------------------------
// National prediction layer (scripts/data/build_national.py)
// ---------------------------------------------------------------------------

export type HazardId = "flood" | "drought" | "cyclone" | "earthquake" | "wildfire" | "landslide";
export type LevelKey = "low" | "moderate" | "elevated" | "high";

export interface EarthNetPredictionTrace {
  id: string;
  source: "earthnet+domain-guard";
  raw_outputs: Record<string, number>;
  residual_outputs: Record<string, number>;
  guarded_outputs: string[];
}

export interface FactorContribution {
  key: string;
  label: string;
  weight: number;
  contribution: number;
  value?: string;
}

export interface HazardScore {
  score: number;
  level: LevelKey;
  driver: string;
  factors?: FactorContribution[];
}

export interface RegionSeriesPoint {
  month: string;
  rain_mm: number;
  tmean_c: number;
  et0_mm: number;
  ndvi_proxy: number;
}

export interface OutlookMonth {
  base?: { rain:number; flood:number; drought:number };
  month: string;
  label: string;
  expected_rain_mm: number;
  forecast_16d_rain_mm?: number | null;
  flood: number;
  drought: number;
  cyclone: number;
  wildfire: number;
  earthquake: number;
  landslide: number;
}

export interface RegionPrediction {
  id: string;
  name: string;
  name_my: string;
  area_km2: number;
  cropland_ha: number;
  dominant_crops: string[];
  model_input: EarthNetInput;
  model_trace: EarthNetPredictionTrace;
  hazard: Record<HazardId, HazardScore>;
  composite: { score: number; level: LevelKey; top: HazardId };
  crop: {
    cci: number;
    anomaly: number;
    status: "favourable" | "normal" | "stressed";
    tmean30_c: number;
    rain30_mm: number;
    rain90_mm: number;
    rain90_pct: number;
    factors?: FactorContribution[];
  };
  yield: {
    main_crop: string;
    t_per_ha: number;
    production_t: number;
    cropland_ha: number;
    confidence_pct: number;
  };
  pest: { score: number; level: LevelKey; driver: string; factors?: FactorContribution[] };
  outlook: OutlookMonth[];
  series: RegionSeriesPoint[];
  confidence_pct: number;
}

export interface DistrictPrediction {
  id: string;
  name: string;
  region_id: string;
  area_km2: number;
  cropland_ha: number;
  model_input: EarthNetInput;
  model_trace: EarthNetPredictionTrace;
  hazard: Record<HazardId, number>;
  hazard_levels: Record<HazardId, LevelKey>;
  composite: { score: number; level: LevelKey; top: string };
  crop: { cci: number; anomaly: number };
  yield: { t_per_ha: number; production_t: number };
  pest: number;
  top_factors?: {
    hazard?: FactorContribution[];
    crop?: FactorContribution[];
    pest?: FactorContribution[];
  };
}

export interface NationalAlert {
  district_id: string;
  district: string;
  region_id: string;
  hazard: string;
  score: number;
  level: LevelKey;
  cci: number;
}

export interface NationalPredictions {
  generated_at: string;
  anchor_date: string;
  synthetic_inputs: boolean;
  model: { id: string; name: string; version: string; checkpoint_sha256: string };
  methods: Record<string, string>;
  levels: { key: LevelKey; label: string; min: number; max: number }[];
  hazards: { id: HazardId; label: string; label_my: string }[];
  national: {
    production_forecast_t: number;
    mean_cci: number;
    districts_elevated: number;
    districts_high: number;
    max_hazard: string;
    hazard_rank: Record<string, number>;
    alerts: NationalAlert[];
    regions_with_deep_dive: string[];
  };
  regions: RegionPrediction[];
  districts: DistrictPrediction[];
}

export interface NationalHazardsContext {
  generated_at: string;
  earthquakes_recent: { id: string; mag: number; place: string; time_ms: number; lon: number; lat: number; depth_km: number }[];
  earthquake_count_since_2000: number;
  cyclone_history: { name: string; date: string; region: string; category: number; impact: string }[];
  fires: { count_7d: number; provider: string };
}
