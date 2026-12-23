import type { DistrictPrediction, HazardId, NationalPredictions, RegionPrediction } from "@/lib/data/types";

export type NationalMetric = HazardId | "crop" | "pest";

export function metricValue(row: RegionPrediction | DistrictPrediction, metric: NationalMetric): number {
  if (metric === "crop") return row.crop.cci;
  if (metric === "pest") return typeof row.pest === "number" ? row.pest : row.pest.score;
  const hazard = row.hazard[metric];
  return typeof hazard === "number" ? hazard : hazard.score;
}

export function metricLabel(metric: NationalMetric, predictions?: NationalPredictions): string {
  if (metric === "crop") return "Crop condition";
  if (metric === "pest") return "Pest & disease";
  return predictions?.hazards.find((hazard) => hazard.id === metric)?.label ?? metric;
}

export function average(rows: DistrictPrediction[], read: (row: DistrictPrediction) => number): number {
  return rows.length ? rows.reduce((sum, row) => sum + read(row), 0) / rows.length : 0;
}

export function signed(value: number, digits = 1): string {
  return `${value > 0 ? "+" : value < 0 ? "−" : ""}${Math.abs(value).toFixed(digits)}`;
}

export function compactNumber(value: number): string {
  return Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 2 }).format(value);
}
