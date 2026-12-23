import { calculateAreaAcres, calculateCentroid } from "../lib/geo";
import type { Boundary, FieldFarm, FarmSetup } from "../types";

export const DEMO_FARM_ID = "demo-magway";

export interface SampleFieldSpec {
  id: string;
  titleEn: string;
  titleMy: string;
  regionLabelEn: string;
  regionLabelMy: string;
  taglineEn: string;
  taglineMy: string;
  regionCode: string;
  districtId: string;
  boundary: Boundary;
  setup: FarmSetup;
}

/**
 * Sample field near Magway Township in the Central Dry Zone.
 */
export const DEMO_BOUNDARY: Boundary = [
  [95.02482, 20.09487],
  [95.02552, 20.09459],
  [95.0259, 20.09439],
  [95.02581, 20.09371],
  [95.02503, 20.094],
  [95.02476, 20.0942],
];

export const DEMO_SETUP: FarmSetup = {
  currentCrop: "sesame",
  currentCropSeason: "monsoon",
  planningSeason: "post-monsoon",
  usualNext: { kind: "fallow" },
  previousCrop: "unknown",
  water: "rainfed",
  priorities: ["soil", "uncertainty"],
  drainage: "unsure",
  soilTexture: "unsure",
  laborConstraint: false,
  equipmentConstraint: false,
};

export const SAMPLE_FIELDS: SampleFieldSpec[] = [
  {
    id: DEMO_FARM_ID,
    titleEn: "Magway Dry Zone",
    titleMy: "မကွေး အပူပိုင်းဇုန်",
    regionLabelEn: "Magway · Sesame",
    regionLabelMy: "မကွေး · နှမ်း",
    taglineEn: "Rainfed post-monsoon rotation in central Magway.",
    taglineMy: "မကွေးဗဟို မိုးနှောင်း မိုးကောင်းသောက် သီးနှံအလှည့်ကျ။",
    regionCode: "MM-03",
    districtId: "magway-24",
    boundary: DEMO_BOUNDARY,
    setup: DEMO_SETUP,
  },
  {
    id: "sample-ayeyarwady",
    titleEn: "Ayeyarwady Delta",
    titleMy: "ဧရာဝတီ မြစ်ဝကျွန်းပေါ်",
    regionLabelEn: "Pathein · Pulses",
    regionLabelMy: "ပုသိမ် · ပဲမျိုးစုံ",
    taglineEn: "Post-monsoon black gram with partial irrigation near Pathein.",
    taglineMy: "ပုသိမ်အနီး ရေသွင်းတစ်စိတ်တစ်ပိုင်း မိုးနှောင်း မတ်ပဲစိုက်ခင်း။",
    regionCode: "MM-07",
    districtId: "pathein-4",
    boundary: [
      [94.6634, 16.7639],
      [94.6647, 16.7638],
      [94.6648, 16.7625],
      [94.6635, 16.7626],
    ],
    setup: {
      currentCrop: "black-gram",
      currentCropSeason: "post-monsoon",
      planningSeason: "post-monsoon",
      usualNext: { kind: "same" },
      previousCrop: "unknown",
      water: "some-irrigation",
      priorities: ["market", "soil"],
      drainage: "normal",
      soilTexture: "clay",
      laborConstraint: false,
      equipmentConstraint: false,
    },
  },
  {
    id: "sample-bago",
    titleEn: "Bago Floodplain",
    titleMy: "ပဲခူး ရေလွှမ်းလွင်ပြင်",
    regionLabelEn: "Taungoo · Green gram",
    regionLabelMy: "တောင်ငူ · ပဲတီစိမ်း",
    taglineEn: "Taungoo–Oktwin corridor near the Bago flood-analysis site.",
    taglineMy: "ပဲခူးရေကြီးမှု လေ့လာဧရိယာအနီး တောင်ငူ–အုတ်တွင်း လမ်းကြောင်း။",
    regionCode: "MM-02",
    districtId: "taungoo-7",
    boundary: [
      [96.2356, 18.8101],
      [96.2369, 18.8099],
      [96.237, 18.8087],
      [96.2357, 18.8089],
    ],
    setup: {
      currentCrop: "green-gram",
      currentCropSeason: "monsoon",
      planningSeason: "post-monsoon",
      usualNext: { kind: "fallow" },
      previousCrop: "sesame",
      water: "rainfed",
      priorities: ["uncertainty", "water"],
      drainage: "waterlogged",
      soilTexture: "loam",
      laborConstraint: false,
      equipmentConstraint: false,
    },
  },
];

const SAMPLE_IDS = new Set(SAMPLE_FIELDS.map((s) => s.id));

function materializeSample(spec: SampleFieldSpec, now: Date): FieldFarm {
  const boundary = spec.boundary.map(([lon, lat]) => [lon, lat] as [number, number]);
  return {
    id: spec.id,
    name: spec.titleEn,
    boundary,
    centroid: calculateCentroid(boundary),
    areaAcres: calculateAreaAcres(boundary),
    regionCode: spec.regionCode,
    districtId: spec.districtId,
    isDemo: true,
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    setup: {
      ...spec.setup,
      usualNext: { ...spec.setup.usualNext },
      priorities: [...spec.setup.priorities],
    },
  };
}

export function createSampleFarm(sampleId: string, now: Date = new Date()): FieldFarm {
  const spec = SAMPLE_FIELDS.find((item) => item.id === sampleId) ?? SAMPLE_FIELDS[0]!;
  return materializeSample(spec, now);
}

export function createDemoFarm(now: Date = new Date()): FieldFarm {
  return createSampleFarm(DEMO_FARM_ID, now);
}

export function isDemoFarm(farm: FieldFarm | undefined): boolean {
  return Boolean(farm?.isDemo || (farm?.id && SAMPLE_IDS.has(farm.id)));
}
