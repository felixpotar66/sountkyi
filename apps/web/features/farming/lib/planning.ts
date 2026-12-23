import { recommendCrops } from "@/lib/farmer/recommend";
import { priceTrends, type MarketData } from "@/lib/data/markets";
import type { DistrictPrediction } from "@/lib/data/types";
import type { FarmSetup, PlanningEvidence } from "../types";

export function evidenceFor(d: DistrictPrediction, date: string, prices?: MarketData): PlanningEvidence {
  return {
    districtId: d.id,
    regionId: d.region_id,
    date,
    flood: d.hazard.flood,
    drought: d.hazard.drought,
    hazards: d.hazard,
    trends: priceTrends(prices, d.region_id),
    marketMonth: prices?.meta.coverage_end ?? "",
  };
}

export function rankForField(setup: FarmSetup, evidence: PlanningEvidence) {
  return recommendCrops({
    regionId: evidence.regionId,
    season: setup.planningSeason,
    previousCrop: setup.currentCrop,
    water: setup.water === "rainfed" || setup.water === "not-sure" ? setup.water : "irrigated",
    soil: setup.soilTexture === "unsure" ? null : setup.soilTexture,
    hazards: evidence.hazards ?? { flood: evidence.flood, drought: evidence.drought },
    priorities: setup.priorities,
    drainage: setup.drainage,
    laborConstraint: setup.laborConstraint,
    equipmentConstraint: setup.equipmentConstraint,
    farmerOpinion: setup.notes,
    priceTrends: evidence.trends,
  });
}
