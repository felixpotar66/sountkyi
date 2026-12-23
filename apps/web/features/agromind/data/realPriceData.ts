import { CROPS } from "./cropPriceDemo";
import type { CropId, RegionId } from "./cropPriceDemo";
import { WFP_PRICE_RECORDS, WFP_SNAPSHOT_META } from "./real/wfpMyanmarPriceSnapshot";
import type { WfpPriceRecord } from "./real/wfpMyanmarPriceSnapshot";

export interface RealSeriesSummary {
  cropId: CropId;
  regionId: RegionId;
  sourceId: string;
  sourceName: string;
  publisher: string;
  sourceUrl: string;
  license: string;
  sourceCommodity: string;
  dataStatus: "actual";
  priceType: "Retail";
  currency: "MMK";
  originalUnit: "KG";
  normalizedUnit: "MMK/tonne";
  firstMonth: string;
  lastMonth: string;
  observationMonths: number;
  marketObservationCount: number;
  latestOriginalPrice: number;
  regionNote: string;
}

export interface RealCropCoverage {
  cropId: CropId;
  sourceCommodity: string;
  firstMonth: string;
  lastMonth: string;
  observationMonths: number;
  regions: RegionId[];
}

const seriesIndex = new Map<string, WfpPriceRecord[]>();

for (const record of WFP_PRICE_RECORDS) {
  const key = `${record.cropId}|${record.regionId}`;
  const existing = seriesIndex.get(key) ?? [];
  existing.push(record);
  seriesIndex.set(key, existing);
}

for (const records of seriesIndex.values()) {
  records.sort((a, b) => a.month.localeCompare(b.month));
}

const REGION_NOTES: Record<RegionId, string> = {
  yangon: "WFP Yangon market observations matched directly.",
  mandalay: "WFP Mandalay market observations matched directly.",
  sagaing: "WFP Sagaing market observations matched directly.",
  magway: "WFP Magway market observations matched directly.",
  bago: "Bago figures use the WFP Bago (East) series; no separate Bago (West) series is present.",
  ayeyarwady: "No WFP Ayeyarwady market series is present in the normalized snapshot.",
  shan: "Shan figures aggregate WFP market observations from Shan (North), Shan (South), and Shan (East).",
  rakhine: "WFP Rakhine market observations matched directly.",
  chin: "WFP Chin market observations matched directly.",
  kachin: "WFP Kachin market observations matched directly.",
  kayah: "WFP Kayah market observations matched directly.",
  kayin: "WFP Kayin market observations matched directly.",
  mon: "WFP Mon market observations matched directly.",
  tanintharyi: "WFP Tanintharyi market observations matched directly.",
};

export function getRealPriceSeries(cropId: CropId, regionId: RegionId): WfpPriceRecord[] | null {
  const records = seriesIndex.get(`${cropId}|${regionId}`);
  return records ? [...records] : null;
}

export function getRealSeriesSummary(cropId: CropId, regionId: RegionId): RealSeriesSummary | null {
  const records = getRealPriceSeries(cropId, regionId);
  if (!records || records.length === 0) return null;

  const latest = records.at(-1);
  const first = records[0];
  if (!latest || !first) return null;

  return {
    cropId,
    regionId,
    sourceId: WFP_SNAPSHOT_META.sourceId,
    sourceName: WFP_SNAPSHOT_META.sourceName,
    publisher: WFP_SNAPSHOT_META.publisher,
    sourceUrl: WFP_SNAPSHOT_META.sourceUrl,
    license: WFP_SNAPSHOT_META.license,
    sourceCommodity: latest.sourceCommodity,
    dataStatus: "actual",
    priceType: "Retail",
    currency: "MMK",
    originalUnit: "KG",
    normalizedUnit: "MMK/tonne",
    firstMonth: first.month,
    lastMonth: latest.month,
    observationMonths: records.length,
    marketObservationCount: records.reduce((total, record) => total + record.observationCount, 0),
    latestOriginalPrice: latest.originalPrice,
    regionNote: REGION_NOTES[regionId],
  };
}

export function getCropRealCoverage(cropId: CropId): RealCropCoverage | null {
  const records = WFP_PRICE_RECORDS.filter((record) => record.cropId === cropId);
  if (records.length === 0) return null;

  const sorted = [...records].sort((a, b) => a.month.localeCompare(b.month));
  const latest = sorted.at(-1);
  const first = sorted[0];
  if (!latest || !first) return null;
  const regions = [...new Set(records.map((record) => record.regionId))].sort();

  return {
    cropId,
    sourceCommodity: latest.sourceCommodity,
    firstMonth: first.month,
    lastMonth: latest.month,
    observationMonths: sorted.length,
    regions,
  };
}

export const REAL_CROP_AVAILABILITY = Object.fromEntries(
  CROPS.map((crop) => [crop.id, getCropRealCoverage(crop.id)]),
) as Record<CropId, RealCropCoverage | null>;

export const REAL_DATASET_META = WFP_SNAPSHOT_META;
