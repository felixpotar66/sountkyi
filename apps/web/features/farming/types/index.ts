import type { DistrictPrediction } from "@/lib/data/types";

export type Language = "my" | "en";

export type CropId =
  "sesame" | "groundnut" | "green-gram" | "black-gram" | "chickpea" | "pigeon-pea";

export type Season = "summer" | "monsoon" | "post-monsoon";

export type WaterSource = "rainfed" | "some-irrigation" | "reliable-irrigation" | "not-sure";

export type Priority = "soil" | "water" | "uncertainty" | "cost" | "market";

export type Drainage = "fast" | "normal" | "waterlogged" | "unsure";

export type SoilTexture = "sandy" | "loam" | "clay" | "unsure";

export type CropFamily = "Pedaliaceae" | "Fabaceae";

export type UsualNext =
  { kind: "crop"; cropId: CropId } | { kind: "same" } | { kind: "fallow" } | { kind: "unknown" };

export interface MonthDay {
  month: number;
  day: number;
}

export interface ReferenceWindow {
  start: MonthDay;
  end: MonthDay;
}

export interface CropWindow {
  id: string;
  season: Season;
  variant?: "early" | "late" | undefined;
  sow: ReferenceWindow;
  harvest: ReferenceWindow;
  broadHarvest?: boolean | undefined;
}

export interface Crop {
  id: CropId;
  faoName: string;
  faoRecordDate: string;
  faoCropId?: string | undefined;
  family: CropFamily;
  legume: boolean;
  windows: CropWindow[];
}

export interface LatLon {
  lat: number;
  lon: number;
}

/** GeoJSON-style coordinate pair: [longitude, latitude]. */
export type Coordinate = [number, number];

export type Boundary = Coordinate[];

export interface LocalMarketNote {
  cropId: CropId;
  amount: number;
  unit: "viss" | "basket" | "ton" | "other";
  otherUnit?: string | undefined;
  recordedAt: string;
  buyer?: string | undefined;
}

export interface FarmSetup {
  currentCrop: CropId;
  /** Demo-only: pins the reference cycle used for transitioning out of the current crop. */
  currentCropSeason?: Season | undefined;
  planningSeason: Season;
  usualNext: UsualNext;
  previousCrop: CropId | "none" | "unknown";
  previousCropName?: string | undefined;
  water: WaterSource;
  priorities: Priority[];
  drainage: Drainage;
  soilTexture: SoilTexture;
  laborConstraint: boolean;
  equipmentConstraint: boolean;
  localMarket?: LocalMarketNote | undefined;
  notes?: string | undefined;
}

export type ScenarioCrop = CropId | "fallow" | "undecided";

export interface ScenarioEntry {
  season: Season;
  year: number;
  crop: ScenarioCrop;
}

export interface ScenarioState {
  a: ScenarioEntry[];
  b: ScenarioEntry[];
  updatedAt: string;
}

export interface PlanningEvidence {
  districtId:string;
  regionId:string;
  date:string;
  flood:number;
  drought:number;
  hazards?:DistrictPrediction["hazard"];
  trends:Record<string,number>;
  marketMonth:string;
}

export interface FieldFarm {
  evidence?: PlanningEvidence;
  id: string;
  name: string;
  boundary: Boundary;
  centroid: LatLon;
  areaAcres: number;
  districtId?: string;
  regionCode?: string;
  isDemo?: boolean | undefined;
  createdAt: string;
  updatedAt: string;
  setup?: FarmSetup | undefined;
  /** Confirmed search reference; never used as a modelled crop ID. */
  cropReference?:
    { id: number; name: string; description: string; image: string; source: string } | undefined;
  referenceSetup?: Omit<FarmSetup, "currentCrop"> | undefined;
  scenarios?: Record<string, ScenarioState> | undefined;
}

export type StrategyKey = "baseline" | "alt-1" | "alt-2" | "custom";

export type TimingStatus = "fit" | "check" | "conflict" | "unavailable";

export interface TimingResult {
  status: TimingStatus;
  currentWindow?: CropWindow | undefined;
  candidateWindows: CropWindow[];
  currentBroadHarvest: boolean;
}

export interface NoteRef {
  key: string;
  params?: Record<string, string | number> | undefined;
}

export interface TagRef {
  key: string;
}

export interface RotationPlan {
  key: StrategyKey;
  kind: "crop" | "fallow" | "undecided";
  cropId?: CropId | undefined;
  season: Season;
  windows: CropWindow[];
  timing: TimingResult;
  tags: TagRef[];
  reasons: NoteRef[];
  cautions: NoteRef[];
  gaps: NoteRef[];
  source: "baseline" | "alternative-1" | "alternative-2" | "custom";
  manualNoWindow?: boolean | undefined;
}

export interface CandidateEvaluation {
  cropId: CropId;
  windows: CropWindow[];
  timing: TimingResult;
  familyDifferent: boolean;
  legumeIntroduction: boolean;
  repeatedCrop: boolean;
  sameFamily: boolean;
  marketFresh: boolean;
  marketStale: boolean;
  warningCount: number;
}

export interface RotationSet {
  baseline: RotationPlan;
  alternatives: RotationPlan[];
  eligible: CandidateEvaluation[];
  rainfedSummerBlocked: boolean;
  currentFamily: CropFamily;
  currentWindow?: CropWindow | undefined;
  currentCycleSeason?: Season | undefined;
}

export type NasaStatus = "live" | "cached" | "unavailable" | "loading";

export interface RainfallMonth {
  year: number;
  month: number;
  rainfallMm: number;
  temperatureC: number | null;
  historicRainfallMm: number | null;
  historicTemperatureC: number | null;
  historicYears: number;
  complete: boolean;
}

export interface PowerMonthlySummary {
  recentMonths: RainfallMonth[];
  recentRainTotalMm: number;
  historicRainNormalMm: number | null;
  recentTempMeanC: number | null;
  historicTempNormalC: number | null;
  dataStart: string;
  dataEnd: string;
  retrievalDate: string;
  completeMonthsUsed: string[];
}

export interface ImergMonthSummary {
  month: string;
  validDays: number;
  daysInMonth: number;
  totalMm: number | null;
  complete: boolean;
  startDate?: string | undefined;
  endDate?: string | undefined;
}

export interface NasaClimate {
  monthly: PowerMonthlySummary | null;
  imerg: ImergMonthSummary | null;
  imergMonths?: ImergMonthSummary[] | undefined;
  status: NasaStatus;
  source: "live" | "cache" | "demo-snapshot" | "none";
  retrievalDate?: string | undefined;
  error?: string | undefined;
  errorCode?: "rate-limit" | "network" | "invalid" | "no-values" | "imerg-unavailable" | undefined;
  gridCell?: string | undefined;
  monthlyRequestedRange?: { start: string; end: string } | undefined;
  imergRequestedRange?: { start: string; end: string } | undefined;
}

export interface MarketReference {
  id: string;
  cropId: CropId;
  market: string;
  location: string;
  priceMin: number;
  priceMax: number;
  currency: "MMK";
  unit: "viss" | "basket" | "ton";
  priceDate: string;
  retrievedAt: string;
  sourceName: string;
  sourceUrl: string;
  type: "wholesale" | "fob" | "guaranteed-benchmark";
  quality?: string | undefined;
  vintage?: string | undefined;
  note?: string | undefined;
  eligibleForOrdering: boolean;
}

export interface StoredState {
  version: 1;
  language: Language;
  activeFarmId: string | null;
  farms: FieldFarm[];
}
