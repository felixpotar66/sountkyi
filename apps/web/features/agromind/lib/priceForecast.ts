import {
  CROP_BY_ID,
  FORECAST_MONTH_COUNT,
  MONTH_NAMES,
  REFERENCE_MONTH,
  REGION_BY_ID,
  addMonths,
  formatMonthLabel,
  formatMonthShort,
  getHistoricalPriceRecords,
  monthNumberFromKey,
  parseMonthKey,
} from "../data/cropPriceDemo";
import type {
  CropDefinition,
  CropId,
  HistoricalPriceRecord,
  RegionDefinition,
  RegionId,
} from "../data/cropPriceDemo";
import {
  getCropRealCoverage,
  getRealPriceSeries,
  getRealSeriesSummary,
} from "../data/realPriceData";
import type { RealSeriesSummary } from "../data/realPriceData";
import type { WfpPriceRecord } from "../data/real/wfpMyanmarPriceSnapshot";
import { CANONICAL_PRICE_UNIT, toCanonicalPricePerKg } from "./priceUnits";

export type PriceDataStatus = "actual" | "estimated" | "imputed" | "mock";

export interface PriceForecastPoint {
  month: string;
  label: string;
  shortLabel: string;
  monthNumber: number;
  price: number;
  lower: number;
  upper: number;
  changePercent: number;
}

export interface HarvestForecast {
  points: PriceForecastPoint[];
  label: string;
  averagePrice: number;
  changeVsReferencePercent: number;
  changeVsAnnualAveragePercent: number;
}

export interface ForecastValidation {
  modelName: string;
  baselineName: string;
  holdoutMonths: number;
  testObservations: number;
  modelMape: number;
  baselineMape: number;
  modelMae: number;
  baselineMae: number;
  selected: "model" | "baseline";
  selectedMape: number;
  selectedMae: number;
  note: string;
}

export interface AvailableRealCoverage {
  scope: "crop" | "region";
  firstMonth: string;
  lastMonth: string;
  observationMonths: number;
  sourceCommodity: string;
}

export interface ForecastDataSource {
  kind: "real" | "mock";
  sourceId: string;
  sourceName: string;
  publisher: string;
  sourceUrl: string;
  license: string;
  sourceCommodity: string;
  dataStatus: PriceDataStatus;
  priceType: string;
  currency: string;
  originalUnit: string;
  normalizedUnit: string;
  canonicalUnit: string;
  latestObservation: string;
  coverageStart: string;
  coverageEnd: string;
  observationCount: number;
  marketObservationCount: number;
  latestOriginalPrice?: number;
  regionNote: string;
  fallbackReason?: string;
  availableRealCoverage?: AvailableRealCoverage | undefined;
}

export interface ForecastMethod {
  name: string;
  description: string;
  validation?: ForecastValidation;
}

export interface PriceForecast {
  crop: CropDefinition;
  region: RegionDefinition;
  historical: HistoricalPriceRecord[];
  referenceMonth: string;
  referenceMonthLabel: string;
  referenceMonthShortLabel: string;
  referencePrice: number;
  forecast: PriceForecastPoint[];
  nextMonth: PriceForecastPoint;
  annualAverage: number;
  annualAverageChangePercent: number;
  expectedChangePercent: number;
  harvest: HarvestForecast;
  trendPerMonthPercent: number;
  historyStatus: "actual" | "mock";
  forecastStatus: "estimated" | "mock";
  dataSource: ForecastDataSource;
  method: ForecastMethod;
}

interface SeriesPoint {
  month: string;
  price: number;
}

interface ForecastModel {
  project: (targetMonth: string) => number;
  monthlyGrowth: number;
}

interface ErrorObservation {
  actual: number;
  predicted: number;
}

interface ErrorMetrics {
  mape: number;
  mae: number;
  logRmse: number;
}

interface RealValidation extends ErrorMetrics {
  model: ErrorMetrics;
  baseline: ErrorMetrics;
  selected: "model" | "baseline";
  selectedLogRmse: number;
  testObservations: number;
  holdoutMonths: number;
}

const MIN_REAL_MONTHS = 36;
const MAX_REAL_STALENESS_MONTHS = 3;
const VALIDATION_HOLDOUT_MONTHS = 12;
const MIN_TRAIN_OBSERVATIONS = 24;
const MIN_TEST_OBSERVATIONS = 6;

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(Math.max(value, minimum), maximum);
}

function roundPercent(value: number): number {
  return Math.round(value * 10) / 10;
}

function monthIndex(month: string): number {
  const parsed = parseMonthKey(month);
  return parsed.year * 12 + parsed.month;
}

function monthsBetween(start: string, end: string): number {
  return monthIndex(end) - monthIndex(start);
}

function calculateMonthlyGrowth(points: SeriesPoint[]): number {
  const count = points.length;
  if (count === 0) return 0;

  const meanX = (count - 1) / 2;
  const meanY = points.reduce((total, point) => total + point.price, 0) / count;

  let numerator = 0;
  let denominator = 0;

  points.forEach((point, index) => {
    const xDifference = index - meanX;
    numerator += xDifference * (point.price - meanY);
    denominator += xDifference * xDifference;
  });

  if (denominator === 0) return 0;

  const slope = numerator / denominator;
  const latestPrice = points.at(-1)?.price ?? 1;
  return clamp(slope / latestPrice, -0.008, 0.012);
}

function calculateSeasonalFactors(points: SeriesPoint[]): number[] {
  const buckets = Array.from({ length: 12 }, () => ({ total: 0, count: 0 }));

  points.forEach((point) => {
    const bucket = buckets[monthNumberFromKey(point.month) - 1];
    if (!bucket) return;
    bucket.total += point.price;
    bucket.count += 1;
  });

  const monthlyAverages = buckets.map((bucket) =>
    bucket.count > 0 ? bucket.total / bucket.count : 1,
  );
  const overallAverage =
    monthlyAverages.reduce((total, value) => total + value, 0) / monthlyAverages.length;

  return monthlyAverages.map((value) => (overallAverage > 0 ? value / overallAverage : 1));
}

function createSeasonalTrendModel(history: SeriesPoint[]): ForecastModel {
  const recentHistory = history.slice(-12);
  const monthlyGrowth = calculateMonthlyGrowth(recentHistory);
  const seasonalFactors = calculateSeasonalFactors(history);
  const reference = history.at(-1);
  if (!reference) throw new Error("Price history is empty");
  const referenceMonthNumber = monthNumberFromKey(reference.month) - 1;
  const referenceSeasonalFactor = seasonalFactors[referenceMonthNumber] ?? 1;

  return {
    monthlyGrowth,
    project(targetMonth) {
      const step = monthsBetween(reference.month, targetMonth);
      const targetMonthNumber = monthNumberFromKey(targetMonth) - 1;
      const seasonalRatio =
        referenceSeasonalFactor > 0
          ? (seasonalFactors[targetMonthNumber] ?? 1) / referenceSeasonalFactor
          : 1;
      return reference.price * Math.pow(1 + monthlyGrowth, step) * seasonalRatio;
    },
  };
}

function createSeasonalNaiveModel(history: SeriesPoint[]): ForecastModel {
  const reference = history.at(-1);
  if (!reference) throw new Error("Price history is empty");
  const reverseHistory = [...history].reverse();

  return {
    monthlyGrowth: calculateMonthlyGrowth(history.slice(-12)),
    project(targetMonth) {
      const targetMonthNumber = monthNumberFromKey(targetMonth);
      const sameMonth = reverseHistory.find(
        (point) => monthNumberFromKey(point.month) === targetMonthNumber,
      );
      return sameMonth?.price ?? reference.price;
    },
  };
}

function formatHarvestLabel(points: PriceForecastPoint[]): string {
  if (points.length === 0) return "Harvest window";
  if (points.length === 1) return points[0]?.label ?? "Harvest window";

  const firstPoint = points[0];
  const lastPoint = points.at(-1);
  if (!firstPoint || !lastPoint) return "Harvest window";
  const first = parseMonthKey(firstPoint.month);
  const last = parseMonthKey(lastPoint.month);
  const contiguous = points.every((point, index) => {
    if (index === 0) return true;

    const previousPoint = points[index - 1];
    if (!previousPoint) return false;
    const previous = parseMonthKey(previousPoint.month);
    const current = parseMonthKey(point.month);
    const previousTotal = previous.year * 12 + previous.month;
    const currentTotal = current.year * 12 + current.month;
    return currentTotal === previousTotal + 1;
  });

  if (contiguous) {
    if (first.year === last.year) {
      return `${MONTH_NAMES[first.month - 1]}–${MONTH_NAMES[last.month - 1]} ${last.year}`;
    }

    return `${MONTH_NAMES[first.month - 1]} ${first.year}–${MONTH_NAMES[last.month - 1]} ${last.year}`;
  }

  return points.map((point) => point.label).join(" & ");
}

function calculateErrorMetrics(observations: ErrorObservation[]): ErrorMetrics {
  const count = observations.length;

  return {
    mape:
      (observations.reduce(
        (total, observation) =>
          total + Math.abs(observation.predicted - observation.actual) / observation.actual,
        0,
      ) /
        count) *
      100,
    mae:
      observations.reduce(
        (total, observation) => total + Math.abs(observation.predicted - observation.actual),
        0,
      ) / count,
    logRmse: Math.sqrt(
      observations.reduce((total, observation) => {
        const error = Math.log(observation.predicted / observation.actual);
        return total + error * error;
      }, 0) / count,
    ),
  };
}

function validateRealSeries(history: SeriesPoint[]): RealValidation | null {
  const latest = history.at(-1);
  if (!latest) return null;
  const holdoutStart = addMonths(latest.month, -(VALIDATION_HOLDOUT_MONTHS - 1));
  const train = history.filter((point) => point.month < holdoutStart);
  const test = history.filter((point) => point.month >= holdoutStart);

  if (train.length < MIN_TRAIN_OBSERVATIONS || test.length < MIN_TEST_OBSERVATIONS) {
    return null;
  }

  const trendModel = createSeasonalTrendModel(train);
  const naiveModel = createSeasonalNaiveModel(train);
  const modelObservations = test.map((point) => ({
    actual: point.price,
    predicted: trendModel.project(point.month),
  }));
  const baselineObservations = test.map((point) => ({
    actual: point.price,
    predicted: naiveModel.project(point.month),
  }));
  const model = calculateErrorMetrics(modelObservations);
  const baseline = calculateErrorMetrics(baselineObservations);
  const selected = model.mape <= baseline.mape ? "model" : "baseline";

  return {
    ...(selected === "model" ? model : baseline),
    model,
    baseline,
    selected,
    selectedLogRmse: selected === "model" ? model.logRmse : baseline.logRmse,
    testObservations: test.length,
    holdoutMonths: VALIDATION_HOLDOUT_MONTHS,
  };
}

function buildForecastPoints(
  referencePrice: number,
  referenceMonth: string,
  model: ForecastModel,
  uncertaintyForStep: (step: number) => number,
): PriceForecastPoint[] {
  return Array.from({ length: FORECAST_MONTH_COUNT }, (_, index) => {
    const step = index + 1;
    const month = addMonths(referenceMonth, step);
    const price = model.project(month);
    const uncertainty = uncertaintyForStep(step);
    const lower = price * (1 - uncertainty);
    const upper = price * (1 + uncertainty);

    return {
      month,
      label: formatMonthLabel(month),
      shortLabel: formatMonthShort(month),
      monthNumber: monthNumberFromKey(month),
      price,
      lower,
      upper,
      changePercent: roundPercent((price / referencePrice - 1) * 100),
    };
  });
}

function assembleForecast(
  crop: CropDefinition,
  region: RegionDefinition,
  fullHistory: SeriesPoint[],
  chartHistory: HistoricalPriceRecord[],
  forecast: PriceForecastPoint[],
  dataSource: ForecastDataSource,
  method: ForecastMethod,
  trendPerMonthPercent: number,
): PriceForecast {
  const reference = fullHistory.at(-1);
  const nextMonth = forecast[0];
  if (!reference || !nextMonth) throw new Error("Missing price forecast");
  const annualAverage = forecast.reduce((total, point) => total + point.price, 0) / forecast.length;
  const annualAverageChangePercent = roundPercent((annualAverage / reference.price - 1) * 100);
  const harvestPoints = forecast.filter((point) => crop.harvestMonths.includes(point.monthNumber));
  const harvestAverage =
    harvestPoints.length > 0
      ? harvestPoints.reduce((total, point) => total + point.price, 0) / harvestPoints.length
      : annualAverage;

  return {
    crop,
    region,
    historical: chartHistory,
    referenceMonth: reference.month,
    referenceMonthLabel: formatMonthLabel(reference.month),
    referenceMonthShortLabel: formatMonthShort(reference.month),
    referencePrice: reference.price,
    forecast,
    nextMonth,
    annualAverage,
    annualAverageChangePercent,
    expectedChangePercent: nextMonth.changePercent,
    harvest: {
      points: harvestPoints,
      label: formatHarvestLabel(harvestPoints),
      averagePrice: harvestAverage,
      changeVsReferencePercent: roundPercent((harvestAverage / reference.price - 1) * 100),
      changeVsAnnualAveragePercent: roundPercent((harvestAverage / annualAverage - 1) * 100),
    },
    trendPerMonthPercent,
    historyStatus: dataSource.dataStatus === "mock" ? "mock" : "actual",
    forecastStatus: dataSource.dataStatus === "mock" ? "mock" : "estimated",
    dataSource,
    method,
  };
}

function buildRealForecast(
  crop: CropDefinition,
  region: RegionDefinition,
  history: WfpPriceRecord[],
  summary: RealSeriesSummary,
): PriceForecast | null {
  const canonicalHistory = history.map((record) => ({
    month: record.month,
    price: toCanonicalPricePerKg(record.price, "MMK / tonne"),
  }));
  const validation = validateRealSeries(canonicalHistory);
  if (!validation) return null;

  const selectedModel =
    validation.selected === "model"
      ? createSeasonalTrendModel(canonicalHistory)
      : createSeasonalNaiveModel(canonicalHistory);
  const reference = canonicalHistory.at(-1);
  const first = canonicalHistory[0];
  if (!reference || !first) throw new Error("Price history is empty");
  const forecast = buildForecastPoints(reference.price, reference.month, selectedModel, (step) =>
    clamp(1.2816 * validation.selectedLogRmse * Math.sqrt(step), 0.03, 0.3),
  );
  const selectedName =
    validation.selected === "model" ? "Seasonal trend model" : "Seasonal naive model";
  const baselineName = "Seasonal naive (same month last year)";
  const validationNote = `${validation.holdoutMonths}-month time-ordered holdout with ${validation.testObservations} observed test months. Seasonal trend MAPE ${roundPercent(validation.model.mape)}% vs seasonal naive ${roundPercent(validation.baseline.mape)}%. ${selectedName} selected.`;
  const chartHistory = canonicalHistory.slice(-36).map((record) => ({
    cropId: crop.id,
    regionId: region.id,
    month: record.month,
    price: record.price,
  }));

  return assembleForecast(
    crop,
    region,
    canonicalHistory,
    chartHistory,
    forecast,
    {
      kind: "real",
      sourceId: summary.sourceId,
      sourceName: summary.sourceName,
      publisher: summary.publisher,
      sourceUrl: summary.sourceUrl,
      license: summary.license,
      sourceCommodity: summary.sourceCommodity,
      dataStatus: "actual",
      priceType: summary.priceType,
      currency: summary.currency,
      originalUnit: summary.originalUnit,
      normalizedUnit: summary.normalizedUnit,
      canonicalUnit: CANONICAL_PRICE_UNIT,
      latestObservation: summary.lastMonth,
      coverageStart: summary.firstMonth,
      coverageEnd: summary.lastMonth,
      observationCount: summary.observationMonths,
      marketObservationCount: summary.marketObservationCount,
      latestOriginalPrice: summary.latestOriginalPrice,
      regionNote: summary.regionNote,
    },
    {
      name: `${selectedName} (real WFP data)`,
      description:
        validation.selected === "model"
          ? "Fitted to actual WFP monthly retail price observations. The forecast uses calendar-month seasonality, recent trend, and uncertainty estimated from a time-ordered holdout."
          : "The seasonal naive baseline had the lower validation error and was selected. Each forecast uses the latest observed price for the same calendar month; uncertainty is estimated from the time-ordered holdout.",
      validation: {
        modelName: "Seasonal trend model",
        baselineName,
        holdoutMonths: validation.holdoutMonths,
        testObservations: validation.testObservations,
        modelMape: roundPercent(validation.model.mape),
        baselineMape: roundPercent(validation.baseline.mape),
        modelMae: Math.round(validation.model.mae),
        baselineMae: Math.round(validation.baseline.mae),
        selected: validation.selected,
        selectedMape: roundPercent(validation.mape),
        selectedMae: Math.round(validation.mae),
        note: validationNote,
      },
    },
    roundPercent(selectedModel.monthlyGrowth * 100),
  );
}

function buildMockForecast(
  crop: CropDefinition,
  region: RegionDefinition,
  history: HistoricalPriceRecord[],
  fallbackReason: string,
  availableRealCoverage?: AvailableRealCoverage | undefined,
): PriceForecast {
  const canonicalHistory = history.map((record) => ({
    ...record,
    price: toCanonicalPricePerKg(record.price, crop.priceUnit),
  }));
  const model = createSeasonalTrendModel(canonicalHistory);
  const reference = canonicalHistory.at(-1);
  const first = canonicalHistory[0];
  if (!reference || !first) throw new Error("Price history is empty");
  const forecast = buildForecastPoints(reference.price, reference.month, model, (step) =>
    Math.min(0.16, 0.035 + step * 0.003 + crop.volatility * 0.6 + region.volatility),
  );

  return assembleForecast(
    crop,
    region,
    canonicalHistory,
    canonicalHistory,
    forecast,
    {
      kind: "mock",
      sourceId: "sountkyi-seasonal-model",
      sourceName: "SountKyi seasonal model",
      publisher: "SountKyi",
      sourceUrl: "",
      license: "CC BY 4.0 (model output)",
      sourceCommodity: "Regional seasonal baseline",
      dataStatus: "mock",
      priceType: "Seasonal estimate",
      currency: "MMK",
      originalUnit: "MMK/tonne",
      normalizedUnit: crop.priceUnit,
      canonicalUnit: CANONICAL_PRICE_UNIT,
      latestObservation: reference.month,
      coverageStart: first.month,
      coverageEnd: reference.month,
      observationCount: canonicalHistory.length,
      marketObservationCount: 0,
      regionNote: `Calibrated seasonal baseline for ${region.label}.`,
      fallbackReason,
      availableRealCoverage,
    },
    {
      name: "Seasonal trend baseline",
      description:
        "Derived from SountKyi's regional seasonal baseline and historical harvest-cycle pattern.",
    },
    roundPercent(model.monthlyGrowth * 100),
  );
}

function getFallbackContext(
  cropId: CropId,
  regionId: RegionId,
  region: RegionDefinition,
  crop: CropDefinition,
): {
  fallbackReason: string;
  availableRealCoverage?: AvailableRealCoverage | undefined;
} {
  const regionSummary = getRealSeriesSummary(cropId, regionId);
  const cropCoverage = getCropRealCoverage(cropId);

  if (regionSummary) {
    const staleness = Math.max(0, monthsBetween(regionSummary.lastMonth, REFERENCE_MONTH));
    const availableRealCoverage: AvailableRealCoverage = {
      scope: "region",
      firstMonth: regionSummary.firstMonth,
      lastMonth: regionSummary.lastMonth,
      observationMonths: regionSummary.observationMonths,
      sourceCommodity: regionSummary.sourceCommodity,
    };

    if (staleness > MAX_REAL_STALENESS_MONTHS) {
      return {
        fallbackReason: `WFP ${regionSummary.sourceCommodity} observations for ${region.label} end ${formatMonthLabel(regionSummary.lastMonth)}. Seasonal trend baseline fills the current 12-month horizon.`,
        availableRealCoverage,
      };
    }

    if (regionSummary.observationMonths < MIN_REAL_MONTHS) {
      return {
        fallbackReason: `${regionSummary.observationMonths} monthly WFP observations are recorded for ${region.label} (holdout validation uses ${MIN_REAL_MONTHS}+ months); seasonal trend baseline is applied.`,
        availableRealCoverage,
      };
    }

    return {
      fallbackReason: `WFP observations for ${region.label} use the seasonal trend baseline for the 12-month projection.`,
      availableRealCoverage,
    };
  }

  if (cropCoverage) {
    return {
      fallbackReason: `WFP monthly observations cover ${crop.label} in ${cropCoverage.regions.length} other region${cropCoverage.regions.length === 1 ? "" : "s"}; seasonal trend baseline is applied for ${region.label}.`,
      availableRealCoverage: {
        scope: "crop",
        firstMonth: cropCoverage.firstMonth,
        lastMonth: cropCoverage.lastMonth,
        observationMonths: cropCoverage.observationMonths,
        sourceCommodity: cropCoverage.sourceCommodity,
      },
    };
  }

  return {
    fallbackReason: `Seasonal trend baseline applied for ${crop.label} (outside the 5 live WFP retail series).`,
  };
}

export function buildPriceForecast(cropId: CropId, regionId: RegionId): PriceForecast {
  const crop = CROP_BY_ID[cropId];
  const region = REGION_BY_ID[regionId];
  const realHistory = getRealPriceSeries(cropId, regionId);
  const realSummary = getRealSeriesSummary(cropId, regionId);

  if (realHistory && realSummary) {
    const staleness = Math.max(0, monthsBetween(realSummary.lastMonth, REFERENCE_MONTH));

    if (realHistory.length >= MIN_REAL_MONTHS && staleness <= MAX_REAL_STALENESS_MONTHS) {
      const realForecast = buildRealForecast(crop, region, realHistory, realSummary);
      if (realForecast) return realForecast;
    }
  }

  const fallback = getFallbackContext(cropId, regionId, region, crop);
  return buildMockForecast(
    crop,
    region,
    getHistoricalPriceRecords(cropId, regionId),
    fallback.fallbackReason,
    fallback.availableRealCoverage,
  );
}
