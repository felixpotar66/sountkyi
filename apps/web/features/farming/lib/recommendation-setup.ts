import type { FarmSetup, FieldFarm } from "../types";
import { supportedCropFromText } from "./previous-crop";

/** Recover only an exact supported plant identity; never substitute a crop for a reference plant. */
export function recommendationSetup(farm: FieldFarm | undefined): FarmSetup | undefined {
  if (farm?.setup) return farm.setup;
  if (!farm?.referenceSetup || !farm.cropReference) return undefined;
  const currentCrop = supportedCropFromText(farm.cropReference.name);
  return currentCrop ? { ...farm.referenceSetup, currentCrop } : undefined;
}
