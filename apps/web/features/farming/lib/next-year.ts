import { buildRotationSet } from "./rotation";
import type { FieldFarm, Season, CropWindow } from "../types";

export function nextYearRecommendations(farm: FieldFarm, season: Season, now = new Date()) {
  const year = now.getUTCFullYear() + 1;
  if (!farm.setup) return { year, status: "unsupported" as const, plans: [] };
  const set = buildRotationSet({ ...farm.setup, planningSeason: season }, undefined, now, farm.evidence);
  if (set.rainfedSummerBlocked) return { year, status: "water-required" as const, plans: [] };
  return {
    year,
    status: "available" as const,
    plans: set.alternatives.filter(
      (plan) => plan.windows.length > 0 && plan.timing.status !== "conflict",
    ),
  };
}

export function datedCropWindow(window: CropWindow, year: number) {
  const sowEndYear = year + (window.sow.end.month < window.sow.start.month ? 1 : 0);
  const harvestStartYear = year + (window.harvest.start.month < window.sow.start.month ? 1 : 0);
  const harvestEndYear =
    harvestStartYear + (window.harvest.end.month < window.harvest.start.month ? 1 : 0);
  return { sowStartYear: year, sowEndYear, harvestStartYear, harvestEndYear };
}
