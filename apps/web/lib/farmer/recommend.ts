/** Shared deterministic ranking for the farmer explorer, rotations and chat.
 *  The 20-crop catalogue combines seasonal windows with regional and field fit. */

export type Season = "summer" | "monsoon" | "post-monsoon";
export type WaterSource = "rainfed" | "irrigated" | "not-sure";
export type SoilTexture = "sandy" | "loam" | "clay";

export interface CropWindow {
  season: Season;
  sow: { start: [number, number]; end: [number, number] };
  harvest: { start: [number, number]; end: [number, number] };
  variant?: "early" | "late";
}

export interface CropDef {
  id: string;
  name: string;
  nameMy: string;
  img: string | null;
  family: "cereal" | "legume" | "oilseed" | "vegetable" | "fruit" | "fibre" | "plantation";
  waterNeed: "high" | "moderate" | "low";
  droughtTolerance: number; // 0–1
  floodTolerance: number; // 0–1
  cycloneTolerance?: number; // 0–1
  laborNeed?: "high" | "moderate" | "low";
  equipmentNeed?: "high" | "moderate" | "low";
  inputCost?: "high" | "moderate" | "low";
  regionalFit?: Partial<Record<string, number>>;
  soilFit: Record<SoilTexture, number>; // 0–1
  yPot: number; // t/ha reference
  windows: CropWindow[];
}

const w = (
  season: Season,
  sow: [number, number, number, number],
  harvest: [number, number, number, number],
  variant?: "early" | "late",
): CropWindow => ({
  season,
  sow: { start: [sow[0], sow[1]], end: [sow[2], sow[3]] },
  harvest: { start: [harvest[0], harvest[1]], end: [harvest[2], harvest[3]] },
  variant,
});

export const CROPS: Record<string, CropDef> = {
  paddy: {
    id: "paddy",
    name: "Rice (paddy)",
    nameMy: "စပါး",
    img: "/data/farmer/img/paddy.jpg",
    family: "cereal",
    waterNeed: "high",
    droughtTolerance: 0.15,
    floodTolerance: 0.9,
    soilFit: { sandy: 0.45, loam: 1.0, clay: 0.9 },
    yPot: 4.8,
    windows: [
      w("monsoon", [6, 1, 7, 31], [10, 1, 11, 30]),
      w("summer", [1, 1, 2, 28], [4, 1, 5, 31]),
    ],
  },
  maize: {
    id: "maize",
    name: "Maize",
    nameMy: "ပြောင်းဖူး",
    img: "/data/farmer/img/maize.jpg",
    family: "cereal",
    waterNeed: "moderate",
    droughtTolerance: 0.55,
    floodTolerance: 0.25,
    soilFit: { sandy: 0.7, loam: 1.0, clay: 0.75 },
    yPot: 5.2,
    windows: [
      w("monsoon", [5, 1, 6, 30], [8, 1, 9, 30]),
      w("post-monsoon", [10, 1, 11, 30], [1, 1, 2, 28]),
    ],
  },
  sesame: {
    id: "sesame",
    name: "Sesame",
    nameMy: "နှမ်း",
    img: "/data/farmer/img/sesame.jpg",
    family: "oilseed",
    waterNeed: "low",
    droughtTolerance: 0.85,
    floodTolerance: 0.15,
    soilFit: { sandy: 0.9, loam: 1.0, clay: 0.6 },
    yPot: 0.9,
    windows: [
      w("summer", [2, 1, 3, 31], [5, 1, 6, 30]),
      w("monsoon", [5, 1, 6, 30], [8, 1, 9, 30]),
      w("post-monsoon", [9, 1, 10, 31], [12, 1, 1, 31]),
    ],
  },
  groundnut: {
    id: "groundnut",
    name: "Groundnut",
    nameMy: "မြေပဲ",
    img: "/data/farmer/img/groundnut.jpg",
    family: "legume",
    waterNeed: "moderate",
    droughtTolerance: 0.7,
    floodTolerance: 0.2,
    soilFit: { sandy: 0.95, loam: 1.0, clay: 0.55 },
    yPot: 1.6,
    windows: [
      w("monsoon", [5, 1, 6, 30], [8, 1, 9, 30]),
      w("post-monsoon", [8, 1, 9, 30], [10, 1, 12, 31], "early"),
      w("post-monsoon", [11, 1, 12, 31], [2, 1, 3, 31], "late"),
    ],
  },
  "green-gram": {
    id: "green-gram",
    name: "Green gram",
    nameMy: "ပဲစိမ်း",
    img: "/data/farmer/img/green-gram.jpg",
    family: "legume",
    waterNeed: "low",
    droughtTolerance: 0.75,
    floodTolerance: 0.2,
    soilFit: { sandy: 0.85, loam: 1.0, clay: 0.7 },
    yPot: 1.1,
    windows: [
      w("summer", [2, 1, 3, 31], [4, 1, 5, 31]),
      w("monsoon", [5, 1, 6, 30], [7, 1, 8, 31]),
      w("post-monsoon", [8, 1, 9, 30], [10, 1, 11, 30]),
    ],
  },
  "black-gram": {
    id: "black-gram",
    name: "Black gram",
    nameMy: "မတ်ပဲ",
    img: "/data/farmer/img/black-gram.jpg",
    family: "legume",
    waterNeed: "low",
    droughtTolerance: 0.72,
    floodTolerance: 0.2,
    soilFit: { sandy: 0.8, loam: 1.0, clay: 0.75 },
    yPot: 1.2,
    windows: [
      w("post-monsoon", [8, 1, 9, 30], [12, 1, 1, 31], "early"),
      w("post-monsoon", [10, 1, 11, 30], [2, 1, 3, 31], "late"),
    ],
  },
  chickpea: {
    id: "chickpea",
    name: "Chickpea",
    nameMy: "ခရမ်းပဲ",
    img: "/data/farmer/img/chickpea.jpg",
    family: "legume",
    waterNeed: "low",
    droughtTolerance: 0.8,
    floodTolerance: 0.15,
    soilFit: { sandy: 0.8, loam: 1.0, clay: 0.65 },
    yPot: 1.3,
    windows: [w("post-monsoon", [10, 1, 11, 30], [12, 1, 6, 30])],
  },
  "pigeon-pea": {
    id: "pigeon-pea",
    name: "Pigeon pea",
    nameMy: "ပဲတောင်ငူ",
    img: "/data/farmer/img/pigeon-pea.jpg",
    family: "legume",
    waterNeed: "moderate",
    droughtTolerance: 0.82,
    floodTolerance: 0.25,
    soilFit: { sandy: 0.8, loam: 1.0, clay: 0.7 },
    yPot: 1.4,
    windows: [w("monsoon", [5, 1, 6, 30], [12, 1, 1, 31])],
  },
  ...expandedCropDefinitions(),
};

function expandedCropDefinitions(): Record<string, CropDef> {
  return {
    wheat: {
      id: "wheat", name: "Wheat", nameMy: "ဂျုံ", img: "/data/farmer/img/wheat.jpg", family: "cereal", waterNeed: "moderate",
      droughtTolerance: 0.65, floodTolerance: 0.15, cycloneTolerance: 0.45, laborNeed: "moderate", equipmentNeed: "moderate", inputCost: "moderate",
      regionalFit: { sagaing: 1.12, mandalay: 1.1, magway: 1.08, shan: 1.04, ayeyarwady: 0.75, tanintharyi: 0.55 },
      soilFit: { sandy: 0.7, loam: 1, clay: 0.8 }, yPot: 3.2,
      windows: [w("post-monsoon", [10, 15, 12, 15], [2, 1, 4, 15])],
    },
    sorghum: {
      id: "sorghum", name: "Sorghum", nameMy: "ပြောင်းလူ", img: "/data/farmer/img/sorghum.jpg", family: "cereal", waterNeed: "low",
      droughtTolerance: 0.9, floodTolerance: 0.2, cycloneTolerance: 0.55, laborNeed: "low", equipmentNeed: "low", inputCost: "low",
      regionalFit: { sagaing: 1.12, mandalay: 1.12, magway: 1.15, shan: 1, ayeyarwady: 0.75, tanintharyi: 0.6 },
      soilFit: { sandy: 0.9, loam: 1, clay: 0.75 }, yPot: 3.4,
      windows: [w("monsoon", [5, 15, 7, 15], [9, 1, 11, 15]), w("post-monsoon", [9, 15, 11, 30], [1, 15, 3, 31])],
    },
    potato: {
      id: "potato", name: "Potato", nameMy: "အာလူး", img: "/data/farmer/img/potato.jpg", family: "vegetable", waterNeed: "moderate",
      droughtTolerance: 0.35, floodTolerance: 0.12, cycloneTolerance: 0.4, laborNeed: "high", equipmentNeed: "moderate", inputCost: "high",
      regionalFit: { shan: 1.15, kachin: 1.08, chin: 1.05, kayah: 1.02, mandalay: 0.95, ayeyarwady: 0.65, tanintharyi: 0.55 },
      soilFit: { sandy: 0.95, loam: 1, clay: 0.5 }, yPot: 18,
      windows: [w("post-monsoon", [9, 15, 11, 30], [1, 1, 3, 31])],
    },
    onion: {
      id: "onion", name: "Onion", nameMy: "ကြက်သွန်နီ", img: "/data/farmer/img/onion.jpg", family: "vegetable", waterNeed: "moderate",
      droughtTolerance: 0.55, floodTolerance: 0.1, cycloneTolerance: 0.5, laborNeed: "high", equipmentNeed: "low", inputCost: "moderate",
      regionalFit: { magway: 1.15, mandalay: 1.12, sagaing: 1.1, shan: 1.05, ayeyarwady: 0.8, tanintharyi: 0.6 },
      soilFit: { sandy: 0.95, loam: 1, clay: 0.55 }, yPot: 14,
      windows: [w("post-monsoon", [9, 15, 12, 15], [1, 15, 4, 15])],
    },
    tomato: {
      id: "tomato", name: "Tomato", nameMy: "ခရံချဉ်သီး", img: "/data/farmer/img/tomato.jpg", family: "vegetable", waterNeed: "moderate",
      droughtTolerance: 0.35, floodTolerance: 0.15, cycloneTolerance: 0.25, laborNeed: "high", equipmentNeed: "low", inputCost: "high",
      regionalFit: { shan: 1.12, mandalay: 1.08, magway: 1.05, kayah: 1.05, kachin: 0.95, tanintharyi: 0.75 },
      soilFit: { sandy: 0.8, loam: 1, clay: 0.65 }, yPot: 24,
      windows: [w("monsoon", [5, 1, 6, 30], [8, 1, 10, 15]), w("post-monsoon", [9, 1, 11, 30], [12, 1, 3, 31]), w("summer", [1, 15, 3, 15], [4, 15, 6, 30])],
    },
    chilli: {
      id: "chilli", name: "Chilli", nameMy: "ငရုတ်ကောင်း", img: "/data/farmer/img/chilli.jpg", family: "vegetable", waterNeed: "moderate",
      droughtTolerance: 0.55, floodTolerance: 0.12, cycloneTolerance: 0.3, laborNeed: "high", equipmentNeed: "low", inputCost: "high",
      regionalFit: { magway: 1.15, mandalay: 1.12, sagaing: 1.1, shan: 1.02, kayin: 0.95, ayeyarwady: 0.85 },
      soilFit: { sandy: 0.85, loam: 1, clay: 0.6 }, yPot: 9,
      windows: [w("monsoon", [5, 1, 6, 30], [9, 1, 12, 31]), w("post-monsoon", [9, 1, 11, 15], [1, 1, 5, 15])],
    },
    cabbage: {
      id: "cabbage", name: "Cabbage", nameMy: "ဂေါ်ဖီထုပ်", img: "/data/farmer/img/cabbage.jpg", family: "vegetable", waterNeed: "moderate",
      droughtTolerance: 0.3, floodTolerance: 0.15, cycloneTolerance: 0.35, laborNeed: "high", equipmentNeed: "low", inputCost: "moderate",
      regionalFit: { shan: 1.15, kachin: 1.1, chin: 1.08, kayah: 1.05, mandalay: 0.9, tanintharyi: 0.65 },
      soilFit: { sandy: 0.75, loam: 1, clay: 0.75 }, yPot: 28,
      windows: [w("post-monsoon", [9, 1, 11, 30], [12, 1, 3, 15])],
    },
    cucumber: {
      id: "cucumber", name: "Cucumber", nameMy: "သခွားသီး", img: "/data/farmer/img/cucumber.jpg", family: "vegetable", waterNeed: "high",
      droughtTolerance: 0.2, floodTolerance: 0.25, cycloneTolerance: 0.25, laborNeed: "high", equipmentNeed: "low", inputCost: "moderate",
      regionalFit: { yangon: 1.05, bago: 1.05, ayeyarwady: 1, mandalay: 1, sagaing: 0.95, shan: 0.9, kachin: 0.85 },
      soilFit: { sandy: 0.9, loam: 1, clay: 0.65 }, yPot: 20,
      windows: [w("monsoon", [5, 1, 6, 30], [7, 1, 9, 15]), w("post-monsoon", [9, 15, 12, 15], [11, 15, 3, 15]), w("summer", [1, 15, 3, 15], [3, 15, 6, 15])],
    },
    watermelon: {
      id: "watermelon", name: "Watermelon", nameMy: "ဖရဲသီး", img: "/data/farmer/img/watermelon.jpg", family: "fruit", waterNeed: "moderate",
      droughtTolerance: 0.6, floodTolerance: 0.1, cycloneTolerance: 0.25, laborNeed: "high", equipmentNeed: "low", inputCost: "moderate",
      regionalFit: { magway: 1.15, mandalay: 1.12, sagaing: 1.1, bago: 1, yangon: 0.95, ayeyarwady: 0.85, shan: 0.85 },
      soilFit: { sandy: 1, loam: 0.95, clay: 0.45 }, yPot: 26,
      windows: [w("post-monsoon", [10, 1, 12, 31], [1, 15, 4, 15]), w("summer", [1, 1, 2, 28], [4, 1, 6, 15])],
    },
    banana: {
      id: "banana", name: "Banana", nameMy: "ငှက်ပျောသီး", img: "/data/farmer/img/banana.jpg", family: "fruit", waterNeed: "high",
      droughtTolerance: 0.25, floodTolerance: 0.2, cycloneTolerance: 0.15, laborNeed: "moderate", equipmentNeed: "low", inputCost: "moderate",
      regionalFit: { tanintharyi: 1.15, mon: 1.12, kayin: 1.1, rakhine: 1.05, ayeyarwady: 1.05, yangon: 1, kachin: 0.95, shan: 0.8 },
      soilFit: { sandy: 0.7, loam: 1, clay: 0.75 }, yPot: 32,
      windows: [w("monsoon", [5, 1, 7, 31], [5, 1, 8, 31]), w("post-monsoon", [9, 1, 11, 30], [9, 1, 12, 31])],
    },
    coffee: {
      id: "coffee", name: "Coffee", nameMy: "ကော်ဖီ", img: "/data/farmer/img/coffee.jpg", family: "plantation", waterNeed: "moderate",
      droughtTolerance: 0.4, floodTolerance: 0.2, cycloneTolerance: 0.45, laborNeed: "high", equipmentNeed: "low", inputCost: "high",
      regionalFit: { shan: 1.15, kayah: 1.1, chin: 1.08, kachin: 1.05, mandalay: 0.85, tanintharyi: 0.75 },
      soilFit: { sandy: 0.85, loam: 1, clay: 0.65 }, yPot: 1.5,
      windows: [w("monsoon", [5, 15, 7, 31], [10, 1, 2, 28]), w("post-monsoon", [9, 1, 10, 31], [10, 1, 2, 28])],
    },
    cotton: {
      id: "cotton", name: "Cotton", nameMy: "ဝါ", img: "/data/farmer/img/cotton.jpg", family: "fibre", waterNeed: "low",
      droughtTolerance: 0.8, floodTolerance: 0.12, cycloneTolerance: 0.45, laborNeed: "high", equipmentNeed: "moderate", inputCost: "moderate",
      regionalFit: { magway: 1.15, mandalay: 1.12, sagaing: 1.1, bago: 0.95, shan: 0.85, ayeyarwady: 0.75 },
      soilFit: { sandy: 0.85, loam: 1, clay: 0.75 }, yPot: 2.2,
      windows: [w("monsoon", [5, 1, 6, 30], [11, 1, 2, 28])],
    },
  };
}

/** Regional suitability multipliers (0.6–1.15) from Myanmar's cropping geography. */
const REGION_FIT: Record<string, Record<string, number>> = {
  paddy: { ayeyarwady: 1.15, yangon: 1.1, bago: 1.1, mon: 1.05, rakhine: 1.0, kachin: 0.9, kayin: 0.95, sagaing: 0.85, mandalay: 0.85, magway: 0.7, shan: 0.75, chin: 0.5, kayah: 0.65, tanintharyi: 0.8 },
  maize: { shan: 1.15, kayah: 1.05, mandalay: 1.0, sagaing: 0.95, magway: 0.9, kachin: 0.9, chin: 0.85, kayin: 0.9, bago: 0.85, yangon: 0.8, ayeyarwady: 0.8, mon: 0.85, rakhine: 0.8, tanintharyi: 0.7 },
  pulses: { magway: 1.15, sagaing: 1.1, mandalay: 1.1, shan: 0.9, rakhine: 0.85, bago: 0.9, yangon: 0.8, ayeyarwady: 0.8, mon: 0.8, kachin: 0.7, kayin: 0.75, kayah: 0.8, chin: 0.8, tanintharyi: 0.6 },
  oilseed: { magway: 1.15, sagaing: 1.1, mandalay: 1.05, shan: 0.9, rakhine: 0.85, chin: 0.8, bago: 0.9, yangon: 0.75, ayeyarwady: 0.7, kachin: 0.7, kayin: 0.75, kayah: 0.8, mon: 0.7, tanintharyi: 0.6 },
};

function regionFitClass(crop: CropDef): "paddy" | "maize" | "pulses" | "oilseed" {
  if (crop.id === "paddy") return "paddy";
  if (crop.id === "maize") return "maize";
  return crop.family === "oilseed" ? "oilseed" : "pulses";
}

export function defaultSeason(now: Date = new Date()): Season {
  const month = now.getUTCMonth() + 1;
  if (month >= 2 && month <= 4) return "summer";
  if (month >= 5 && month <= 7) return "monsoon";
  return "post-monsoon";
}

export type ReasonKind =
  | "seasonFit" | "soilMatch" | "soilPartial"
  | "droughtTolerant" | "droughtSensitive"
  | "floodFavored" | "floodSensitive"
  | "rotationGood" | "rotationBad" | "sameCrop"
  | "waterBlocked" | "regionFit" | "highWaterNeed"
  | "priceUp" | "priceDown" | "cycloneTolerant" | "cycloneSensitive"
  | "drainageRisk" | "laborDemand" | "equipmentDemand" | "lowInputCost"
  | "priorityWater" | "prioritySoil" | "priorityMarket" | "farmerChoice";

export interface RecommendationReason {
  kind: ReasonKind;
  values?: Record<string, string | number>;
}

export interface CropRecommendation {
  cropId: string;
  name: string;
  nameMy: string;
  img: string | null;
  family: CropDef["family"];
  fit: "recommended" | "possible" | "caution" | "needs-irrigation";
  score: number;
  window: { season: Season; sow: string; harvest: string; variant?: "early" | "late" } | null;
  yPot: number;
  reasons: RecommendationReason[];
}

export interface RecommendInput {
  regionId: string;
  regionName?: string;
  season?: Season;
  water?: WaterSource | null;
  soil?: SoilTexture | null;
  previousCrop?: string | null;
  hazards?: { flood?: number; drought?: number; cyclone?: number; earthquake?: number; wildfire?: number; landslide?: number } | null;
  priorities?: Array<"soil" | "water" | "uncertainty" | "cost" | "market">;
  drainage?: "fast" | "normal" | "waterlogged" | "unsure" | null;
  laborConstraint?: boolean;
  equipmentConstraint?: boolean;
  farmerOpinion?: string | null;
  /** cropId -> 3-month market price trend in percent (positive = rising). */
  priceTrends?: Record<string, number> | null;
  now?: Date;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const fmtDay = (md: [number, number]) => `${MONTHS[md[0] - 1]} ${md[1]}`;

function matchCropByName(name: string | null | undefined): CropDef | null {
  if (!name) return null;
  const q = name.trim().toLowerCase();
  if (!q) return null;
  return (
    Object.values(CROPS).find((c) => c.id === q || c.name.toLowerCase() === q || c.nameMy === name.trim()) ??
    Object.values(CROPS).find((c) => c.name.toLowerCase().includes(q) || q.includes(c.id.replace(/-/g, " "))) ??
    null
  );
}

function interpretOpinion(opinion?: string | null) {
  const text = opinion?.trim().toLowerCase() ?? "";
  const priorities = new Set<NonNullable<RecommendInput["priorities"]>[number]>();
  if (/less water|save water|water.saving|rainfed|drought tolerant|ရေချွေတာ|ရေနည်း|မိုးခေါင်/u.test(text)) priorities.add("water");
  if (/build soil|soil health|legume|မြေဆီလွှာ/u.test(text)) priorities.add("soil");
  if (/low.cost|cheap|less.cost|ကုန်ကျစရိတ်/u.test(text)) priorities.add("cost");
  if (/market|price|income|ဈေး|ဝင်ငွေ/u.test(text)) priorities.add("market");
  const preferredCrop = Object.values(CROPS).find((crop) => {
    const names = [crop.id.replaceAll("-", " "), crop.name.toLowerCase(), crop.nameMy, ...(crop.id === "paddy" ? ["rice"] : [])];
    return names.some((name) => text.includes(name) && !new RegExp(`(?:avoid|don't want|do not want|without|no)\\s+${name.replaceAll(" ", "[ -]")}`, "iu").test(text));
  });
  return {
    priorities: [...priorities],
    laborConstraint: /low.labou?r|less.labou?r|labou?r.saving|limited.labou?r|လုပ်အားနည်း/u.test(text),
    equipmentConstraint: /limited.equipment|no.machine|without.(?:a.)?tractor|စက်ပစ္စည်း.{0,8}နည်း/u.test(text),
    preferredCropId: preferredCrop?.id,
  };
}

/** Rank all crops for a season, region and field setup. Deterministic and pure. */
export function recommendCrops(input: RecommendInput): CropRecommendation[] {
  const season = input.season ?? defaultSeason(input.now);
  const water: WaterSource = input.water ?? "not-sure";
  const soil = input.soil;
  const opinion = interpretOpinion(input.farmerOpinion);
  const hazards = input.hazards ?? {};
  const flood = hazards.flood ?? 0;
  const drought = hazards.drought ?? 0;
  const prev = matchCropByName(input.previousCrop);
  const now = input.now ?? new Date();
  const planningYear = season === "post-monsoon" && now.getUTCMonth() + 1 >= 10 ? now.getUTCFullYear() + 1 : now.getUTCFullYear();

  const out: CropRecommendation[] = [];
  for (const crop of Object.values(CROPS)) {
    const windows = crop.windows.filter((x) => x.season === season);
    if (windows.length === 0) continue;
    const reasons: RecommendationReason[] = [];
    let score = 50;

    // water constraint: high-need crops in the dry seasons require irrigation
    const drySeason = season === "summer" || season === "post-monsoon";
    const rainfed = water === "rainfed" || water === "not-sure";
    const blocked = crop.waterNeed === "high" && drySeason && rainfed;

    // soil fit
    if (soil) {
      const soilScore = crop.soilFit[soil];
      score += (soilScore - 0.75) * 40;
      reasons.push({kind:soilScore >= 0.85 ? "soilMatch" : "soilPartial", values:{soil}});
    }

    // drought climate
    if (drought >= 55) {
      const delta = (crop.droughtTolerance - 0.6) * 45;
      score += delta;
      reasons.push(crop.droughtTolerance >= 0.7 ? { kind: "droughtTolerant" } : { kind: "droughtSensitive" });
    }

    // flood climate
    if (flood >= 55) {
      const delta = (crop.floodTolerance - 0.4) * 35;
      score += delta;
      reasons.push(crop.floodTolerance >= 0.7 ? { kind: "floodFavored" } : { kind: "floodSensitive" });
    }

    const cyclone = hazards.cyclone ?? 0;
    if (cyclone >= 55) {
      const tolerance = crop.cycloneTolerance ?? 0.5;
      score += (tolerance - 0.45) * 24;
      reasons.push(tolerance >= 0.5 ? { kind: "cycloneTolerant" } : { kind: "cycloneSensitive" });
    }

    if (input.drainage === "waterlogged" && crop.floodTolerance < 0.35) {
      score -= 12;
      reasons.push({ kind: "drainageRisk" });
    }
    if ((input.laborConstraint || opinion.laborConstraint) && crop.laborNeed === "high") {
      score -= 9;
      reasons.push({ kind: "laborDemand" });
    }
    if ((input.equipmentConstraint || opinion.equipmentConstraint) && crop.equipmentNeed === "high") {
      score -= 7;
      reasons.push({ kind: "equipmentDemand" });
    }

    const priorities = [...new Set([...(input.priorities ?? []), ...opinion.priorities])];
    if (priorities.includes("water")) {
      score += (crop.droughtTolerance - 0.5) * 8;
      if (crop.droughtTolerance >= 0.7) reasons.push({ kind: "priorityWater" });
    }
    if (priorities.includes("soil") && crop.family === "legume" && prev?.family !== "legume") {
      score += 6;
      reasons.push({ kind: "prioritySoil" });
    }
    if (priorities.includes("cost") && crop.inputCost === "low") {
      score += 5;
      reasons.push({ kind: "lowInputCost" });
    }
    if (priorities.includes("uncertainty")) {
      score += (Math.min(crop.droughtTolerance, crop.floodTolerance + 0.25) - 0.5) * 5;
    }

    // rotation
    if (prev) {
      if (prev.id === crop.id) {
        score -= 12;
        reasons.push({ kind: "sameCrop", values: { crop: crop.name } });
      } else if (prev.family === crop.family && crop.family === "legume") {
        score -= 18;
        reasons.push({ kind: "rotationBad", values: { prev: prev.name, crop: crop.name } });
      } else if (crop.family === "legume" && prev.family === "cereal") {
        score += 8;
        reasons.push({ kind: "rotationGood", values: { prev: prev.name } });
      } else {
        score += 3;
      }
    }

    // region suitability
    const fitMap = REGION_FIT[regionFitClass(crop)];
    const rf = crop.regionalFit?.[input.regionId] ?? fitMap[input.regionId] ?? 0.85;
    score += (rf - 0.9) * 60;
    if (rf >= 1.05) reasons.push({ kind: "regionFit", values: { region: input.regionName ?? input.regionId } });

    // market price trend (when the current WFP series covers this crop)
    const trend = input.priceTrends?.[crop.id] ?? (crop.id === "paddy" ? input.priceTrends?.rice : input.priceTrends?.[crop.id]);
    if (typeof trend === "number" && Math.abs(trend) > 3) {
      score += Math.max(-20, Math.min(20, trend)) * (priorities.includes("market") ? 0.5 : 0.35);
      if (priorities.includes("market")) reasons.push({ kind: "priorityMarket" });
      reasons.push(
        trend > 0
          ? { kind: "priceUp", values: { pct: Math.round(trend) } }
          : { kind: "priceDown", values: { pct: Math.round(Math.abs(trend)) } },
      );
    }

    if (opinion.preferredCropId === crop.id) {
      score += 8;
      reasons.unshift({ kind: "farmerChoice" });
    }

    // season window
    const win = windows[0];
    reasons.unshift({ kind: "seasonFit", values: { sow: `${fmtDay(win.sow.start)} – ${fmtDay(win.sow.end)}` } });

    if (blocked) {
      reasons.push({ kind: "waterBlocked" });
    } else if (crop.waterNeed === "high") {
      reasons.push({ kind: "highWaterNeed" });
    }

    const clamped = Math.max(5, Math.min(98, Math.round(score * rf * 0.95 + (blocked ? -30 : 0))));
    const fit: CropRecommendation["fit"] = blocked
      ? "needs-irrigation"
      : clamped >= 62
        ? "recommended"
        : clamped >= 45
          ? "possible"
          : "caution";

    out.push({
      cropId: crop.id,
      name: crop.name,
      nameMy: crop.nameMy,
      img: crop.img,
      family: crop.family,
      fit,
      score: clamped,
      window: {
        season,
        sow: `${fmtDay(win.sow.start)} – ${fmtDay(win.sow.end)}`,
        harvest: `${fmtDay(win.harvest.start)} – ${fmtDay(win.harvest.end)}`,
        variant: win.variant,
      },
      yPot: crop.yPot,
      reasons: reasons.slice(0, 4),
    });
    void planningYear;
  }

  out.sort((a, b) => b.score - a.score);
  return out;
}

export const SOIL_IMAGES: Record<SoilTexture, string> = {
  sandy: "/data/farmer/img/sandy.jpg",
  loam: "/data/farmer/img/loam.jpg",
  clay: "/data/farmer/img/clay.jpg",
};
