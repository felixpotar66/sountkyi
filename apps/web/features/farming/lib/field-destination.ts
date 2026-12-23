import type { FieldFarm } from "../types";

export function fieldDestination(farm: FieldFarm | undefined): "/draw" | "/setup" | "/results" {
  if (!farm) return "/draw";
  return farm.setup || farm.referenceSetup ? "/results" : "/setup";
}
