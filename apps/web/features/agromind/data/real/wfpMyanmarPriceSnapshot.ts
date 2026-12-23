import snapshotJson from "./wfpMyanmarPriceSnapshot.json";
import type { CropId, RegionId } from "../cropPriceDemo";

export interface WfpPriceRecord {
  cropId: CropId;
  regionId: RegionId;
  month: string;
  price: number;
  originalPrice: number;
  dataStatus: "actual";
  priceType: "Retail";
  sourceId: string;
  sourceCommodity: string;
  observationCount: number;
  marketCount: number;
}

export interface WfpSnapshotMeta {
  sourceId: string;
  sourceName: string;
  publisher: string;
  sourceUrl: string;
  downloadUrl: string;
  license: string;
  datasetLastModified: string;
  coverageStart: string;
  coverageEnd: string;
  currency: string;
  priceType: string;
  originalUnit: string;
  normalizedUnit: string;
  dataStatus: "actual";
  notes: string;
}

interface WfpSnapshot {
  meta: WfpSnapshotMeta;
  records: WfpPriceRecord[];
}

const snapshot = snapshotJson as unknown as WfpSnapshot;

export const WFP_SNAPSHOT_META = snapshot.meta;
export const WFP_PRICE_RECORDS = snapshot.records;
