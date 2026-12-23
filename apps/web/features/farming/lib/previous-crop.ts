import type { CropId } from "../types";
import { resolvePlantQuery } from "./plant-search";

const knownCrops: Record<string, CropId> = {
  "mung bean": "green-gram",
  "green gram": "green-gram",
  "green-gram": "green-gram",
  "vigna mungo": "black-gram",
  "black gram": "black-gram",
  "black-gram": "black-gram",
  chickpea: "chickpea",
  peanut: "groundnut",
  groundnut: "groundnut",
  sesame: "sesame",
  "pigeon pea": "pigeon-pea",
  "pigeon-pea": "pigeon-pea",
  "vigna radiata": "green-gram",
  "arachis hypogaea": "groundnut",
  "sesamum indicum": "sesame",
  "cicer arietinum": "chickpea",
  "cajanus cajan": "pigeon-pea",
};

export function supportedCropFromText(text: string): CropId | undefined {
  const trimmed = text.trim();
  if (trimmed.length < 2 || trimmed.length > 80) return undefined;
  try {
    return knownCrops[resolvePlantQuery(trimmed).toLowerCase()];
  } catch {
    return undefined;
  }
}

export function previousCropFromText(text: string): CropId | "none" | "unknown" {
  const trimmed = text.trim();
  if (trimmed.length < 2 || trimmed.length > 80) return "unknown";
  if (["none", "no crop / unused", "မစိုက်ထားပါ", "သီးနှံမရှိ"].includes(trimmed.toLowerCase()))
    return "none";
  return supportedCropFromText(trimmed) ?? "unknown";
}
