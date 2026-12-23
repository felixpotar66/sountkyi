export type CropId =
  | "rice"
  | "maize"
  | "blackGram"
  | "greenGram"
  | "chickpea"
  | "pulses"
  | "sesame"
  | "groundnut"
  | "sunflower"
  | "palmOil"
  | "onion"
  | "potato"
  | "sugarcane"
  | "cotton"
  | "chili"
  | "tomato"
  | "garlic"
  | "coffee";

export type RegionId =
  | "yangon"
  | "mandalay"
  | "sagaing"
  | "magway"
  | "bago"
  | "ayeyarwady"
  | "shan"
  | "rakhine"
  | "chin"
  | "kachin"
  | "kayah"
  | "kayin"
  | "mon"
  | "tanintharyi";

export type PriceUnit = "MMK / tonne" | "MMK / kg";

export interface CropDefinition {
  id: CropId;
  label: string;
  description: string;
  harvestMonths: number[];
  basePrice: number;
  annualTrend: number;
  volatility: number;
  seasonalPattern: number[];
  priceUnit: PriceUnit;
  priceUnitShort: string;
  priceStep: number;
}

export interface RegionDefinition {
  id: RegionId;
  label: string;
  priceFactor: number;
  volatility: number;
  seasonalShift: number;
}

export interface HistoricalPriceRecord {
  cropId: CropId;
  regionId: RegionId;
  month: string;
  price: number;
}

export interface MonthInfo {
  key: string;
  year: number;
  month: number;
}

export const HISTORY_MONTH_COUNT = 36;
export const FORECAST_MONTH_COUNT = 12;
export const REFERENCE_MONTH = "2026-10";

export const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

export const CROPS: CropDefinition[] = [
  {
    id: "rice",
    label: "Rice",
    description: "Paddy and milled rice, the staple grain traded across most Myanmar markets.",
    harvestMonths: [11, 12],
    basePrice: 1_280_000,
    annualTrend: 0.07,
    volatility: 0.035,
    seasonalPattern: [1.02, 1.03, 1.05, 1.06, 1.04, 1.01, 0.99, 0.98, 0.97, 0.96, 0.95, 0.96],
    priceUnit: "MMK / tonne",
    priceUnitShort: "MMK/t",
    priceStep: 1_000,
  },
  {
    id: "maize",
    label: "Maize",
    description: "Yellow and white maize used for feed, food, and cross-border trade.",
    harvestMonths: [9, 10],
    basePrice: 850_000,
    annualTrend: 0.06,
    volatility: 0.04,
    seasonalPattern: [1.0, 1.02, 1.04, 1.05, 1.06, 1.04, 1.01, 0.98, 0.95, 0.94, 0.96, 0.98],
    priceUnit: "MMK / tonne",
    priceUnitShort: "MMK/t",
    priceStep: 1_000,
  },
  {
    id: "blackGram",
    label: "Black Gram",
    description: "A major export pulse, with prices shaped by harvest supply and border demand.",
    harvestMonths: [2, 3],
    basePrice: 2_350_000,
    annualTrend: 0.085,
    volatility: 0.055,
    seasonalPattern: [1.04, 0.96, 0.93, 0.97, 1.01, 1.04, 1.05, 1.06, 1.08, 1.08, 1.04, 1.02],
    priceUnit: "MMK / tonne",
    priceUnitShort: "MMK/t",
    priceStep: 1_000,
  },
  {
    id: "greenGram",
    label: "Green Gram",
    description: "A widely traded pulse used for food and export, with a February–March harvest.",
    harvestMonths: [2, 3],
    basePrice: 2_250_000,
    annualTrend: 0.08,
    volatility: 0.05,
    seasonalPattern: [1.02, 0.95, 0.94, 0.99, 1.03, 1.05, 1.06, 1.07, 1.09, 1.08, 1.04, 1.0],
    priceUnit: "MMK / tonne",
    priceUnitShort: "MMK/t",
    priceStep: 1_000,
  },
  {
    id: "chickpea",
    label: "Chickpea",
    description: "A cool-season pulse with steady domestic demand and a February–March harvest.",
    harvestMonths: [2, 3],
    basePrice: 2_050_000,
    annualTrend: 0.075,
    volatility: 0.045,
    seasonalPattern: [1.03, 0.97, 0.95, 0.98, 1.01, 1.02, 1.03, 1.04, 1.05, 1.04, 1.02, 1.01],
    priceUnit: "MMK / tonne",
    priceUnitShort: "MMK/t",
    priceStep: 1_000,
  },
  {
    id: "pulses",
    label: "Pulses",
    description:
      "Mixed food pulses — green gram, black gram, pigeon pea and chickpea — tracked by WFP as one retail series.",
    harvestMonths: [2, 3],
    basePrice: 3_600_000,
    annualTrend: 0.08,
    volatility: 0.05,
    seasonalPattern: [1.03, 0.95, 0.93, 0.97, 1.01, 1.04, 1.05, 1.06, 1.08, 1.08, 1.04, 1.0],
    priceUnit: "MMK / tonne",
    priceUnitShort: "MMK/t",
    priceStep: 1_000,
  },
  {
    id: "sesame",
    label: "Sesame",
    description: "An oilseed with strong export interest and prices that peak between harvests.",
    harvestMonths: [1, 2],
    basePrice: 3_200_000,
    annualTrend: 0.09,
    volatility: 0.06,
    seasonalPattern: [0.96, 0.94, 0.98, 1.02, 1.04, 1.05, 1.06, 1.08, 1.09, 1.07, 1.02, 0.99],
    priceUnit: "MMK / tonne",
    priceUnitShort: "MMK/t",
    priceStep: 1_000,
  },
  {
    id: "groundnut",
    label: "Groundnut",
    description: "An edible oilseed and food crop, harvested mainly in October and November.",
    harvestMonths: [10, 11],
    basePrice: 2_400_000,
    annualTrend: 0.07,
    volatility: 0.06,
    seasonalPattern: [1.02, 1.04, 1.05, 1.04, 1.02, 1.0, 0.98, 0.97, 0.96, 0.95, 0.98, 1.01],
    priceUnit: "MMK / tonne",
    priceUnitShort: "MMK/t",
    priceStep: 1_000,
  },
  {
    id: "sunflower",
    label: "Sunflower",
    description:
      "An oilseed promoted for domestic edible-oil production, harvested in February–March.",
    harvestMonths: [2, 3],
    basePrice: 1_800_000,
    annualTrend: 0.07,
    volatility: 0.05,
    seasonalPattern: [1.02, 0.96, 0.94, 0.98, 1.01, 1.03, 1.04, 1.05, 1.06, 1.06, 1.04, 1.03],
    priceUnit: "MMK / tonne",
    priceUnitShort: "MMK/t",
    priceStep: 1_000,
  },
  {
    id: "palmOil",
    label: "Palm Oil",
    description:
      "Retail palm cooking oil, a staple edible oil whose price tracks import and crush margins.",
    harvestMonths: [1, 2, 3],
    basePrice: 11_500_000,
    annualTrend: 0.07,
    volatility: 0.05,
    seasonalPattern: [1.02, 0.99, 0.97, 0.98, 1.0, 1.01, 1.02, 1.02, 1.01, 1.0, 0.99, 1.0],
    priceUnit: "MMK / tonne",
    priceUnitShort: "MMK/t",
    priceStep: 1_000,
  },
  {
    id: "onion",
    label: "Onion",
    description: "A high-turnover kitchen crop with strongly seasonal and volatile prices.",
    harvestMonths: [2, 3],
    basePrice: 1_500_000,
    annualTrend: 0.08,
    volatility: 0.1,
    seasonalPattern: [1.08, 0.94, 0.9, 0.96, 1.02, 1.06, 1.08, 1.07, 1.04, 1.02, 0.98, 1.05],
    priceUnit: "MMK / tonne",
    priceUnitShort: "MMK/t",
    priceStep: 1_000,
  },
  {
    id: "potato",
    label: "Potato",
    description:
      "A cool-season crop with a January–February harvest and storage-driven price swings.",
    harvestMonths: [1, 2],
    basePrice: 1_350_000,
    annualTrend: 0.07,
    volatility: 0.08,
    seasonalPattern: [0.95, 0.93, 0.97, 1.01, 1.04, 1.06, 1.07, 1.06, 1.04, 1.02, 0.99, 0.96],
    priceUnit: "MMK / tonne",
    priceUnitShort: "MMK/t",
    priceStep: 1_000,
  },
  {
    id: "sugarcane",
    label: "Sugarcane",
    description: "An industrial crop priced around the December–March crushing season.",
    harvestMonths: [12, 1, 2, 3],
    basePrice: 180_000,
    annualTrend: 0.05,
    volatility: 0.03,
    seasonalPattern: [0.98, 0.97, 0.98, 1.0, 1.01, 1.02, 1.02, 1.01, 1.0, 0.99, 0.99, 0.98],
    priceUnit: "MMK / tonne",
    priceUnitShort: "MMK/t",
    priceStep: 1_000,
  },
  {
    id: "cotton",
    label: "Cotton",
    description: "A fibre crop linked to textile demand, harvested from November to January.",
    harvestMonths: [11, 12, 1],
    basePrice: 2_700_000,
    annualTrend: 0.075,
    volatility: 0.06,
    seasonalPattern: [0.97, 0.96, 0.99, 1.02, 1.04, 1.05, 1.05, 1.04, 1.03, 1.01, 0.99, 0.97],
    priceUnit: "MMK / tonne",
    priceUnitShort: "MMK/t",
    priceStep: 1_000,
  },
  {
    id: "chili",
    label: "Chili",
    description:
      "A high-value spice crop with a January–March harvest and strong off-season prices.",
    harvestMonths: [1, 2, 3],
    basePrice: 4_000_000,
    annualTrend: 0.09,
    volatility: 0.1,
    seasonalPattern: [0.92, 0.91, 0.93, 0.98, 1.03, 1.07, 1.09, 1.1, 1.08, 1.04, 0.99, 0.94],
    priceUnit: "MMK / tonne",
    priceUnitShort: "MMK/t",
    priceStep: 1_000,
  },
  {
    id: "tomato",
    label: "Tomato",
    description:
      "A perishable market crop with a November–February harvest and sharp seasonal swings.",
    harvestMonths: [11, 12, 1, 2],
    basePrice: 1_200_000,
    annualTrend: 0.07,
    volatility: 0.12,
    seasonalPattern: [0.95, 0.94, 0.98, 1.02, 1.05, 1.07, 1.08, 1.06, 1.02, 1.0, 0.94, 0.89],
    priceUnit: "MMK / tonne",
    priceUnitShort: "MMK/t",
    priceStep: 1_000,
  },
  {
    id: "garlic",
    label: "Garlic",
    description:
      "A storage-friendly spice with a February–March harvest and volatile off-season prices.",
    harvestMonths: [2, 3],
    basePrice: 3_600_000,
    annualTrend: 0.085,
    volatility: 0.09,
    seasonalPattern: [1.05, 0.96, 0.93, 0.97, 1.01, 1.04, 1.06, 1.07, 1.07, 1.05, 1.01, 1.03],
    priceUnit: "MMK / tonne",
    priceUnitShort: "MMK/t",
    priceStep: 1_000,
  },
  {
    id: "coffee",
    label: "Coffee",
    description:
      "Arabica and robusta coffee, primarily linked to Shan State and higher-altitude growing areas.",
    harvestMonths: [11, 12, 1, 2],
    basePrice: 12_500,
    annualTrend: 0.08,
    volatility: 0.06,
    seasonalPattern: [0.96, 0.94, 0.97, 1.0, 1.03, 1.05, 1.06, 1.07, 1.06, 1.04, 1.0, 0.97],
    priceUnit: "MMK / kg",
    priceUnitShort: "MMK/kg",
    priceStep: 100,
  },
];

export const REGIONS: RegionDefinition[] = [
  {
    id: "yangon",
    label: "Yangon Region",
    priceFactor: 1.05,
    volatility: 0.004,
    seasonalShift: 0,
  },
  {
    id: "mandalay",
    label: "Mandalay Region",
    priceFactor: 1.0,
    volatility: 0.003,
    seasonalShift: 1,
  },
  {
    id: "sagaing",
    label: "Sagaing Region",
    priceFactor: 0.96,
    volatility: 0.004,
    seasonalShift: -1,
  },
  {
    id: "magway",
    label: "Magway Region",
    priceFactor: 0.95,
    volatility: 0.005,
    seasonalShift: 1,
  },
  {
    id: "bago",
    label: "Bago Region",
    priceFactor: 1.01,
    volatility: 0.003,
    seasonalShift: 0,
  },
  {
    id: "ayeyarwady",
    label: "Ayeyarwady Region",
    priceFactor: 0.97,
    volatility: 0.004,
    seasonalShift: -1,
  },
  {
    id: "shan",
    label: "Shan State",
    priceFactor: 0.99,
    volatility: 0.006,
    seasonalShift: 2,
  },
  {
    id: "rakhine",
    label: "Rakhine State",
    priceFactor: 1.03,
    volatility: 0.006,
    seasonalShift: -2,
  },
  {
    id: "chin",
    label: "Chin State",
    priceFactor: 1.06,
    volatility: 0.007,
    seasonalShift: 2,
  },
  {
    id: "kachin",
    label: "Kachin State",
    priceFactor: 1.04,
    volatility: 0.006,
    seasonalShift: 1,
  },
  {
    id: "kayah",
    label: "Kayah State",
    priceFactor: 1.05,
    volatility: 0.006,
    seasonalShift: 0,
  },
  {
    id: "kayin",
    label: "Kayin State",
    priceFactor: 1.03,
    volatility: 0.006,
    seasonalShift: -1,
  },
  {
    id: "mon",
    label: "Mon State",
    priceFactor: 1.01,
    volatility: 0.004,
    seasonalShift: 0,
  },
  {
    id: "tanintharyi",
    label: "Tanintharyi Region",
    priceFactor: 1.04,
    volatility: 0.005,
    seasonalShift: -1,
  },
];

export const CROP_BY_ID = Object.fromEntries(CROPS.map((crop) => [crop.id, crop])) as Record<
  CropId,
  CropDefinition
>;

export const REGION_BY_ID = Object.fromEntries(
  REGIONS.map((region) => [region.id, region]),
) as Record<RegionId, RegionDefinition>;

const MMK_FORMATTER = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 0,
});

export function formatMmk(value: number): string {
  return MMK_FORMATTER.format(value);
}

export function roundPrice(value: number, step: number): number {
  return Math.round(value / step) * step;
}

export function parseMonthKey(month: string): MonthInfo {
  const [year = 0, monthNumber = 1] = month.split("-").map(Number);
  return { key: month, year, month: monthNumber };
}

export function monthNumberFromKey(month: string): number {
  return parseMonthKey(month).month;
}

export function addMonths(month: string, offset: number): string {
  const current = parseMonthKey(month);
  const totalMonths = current.year * 12 + (current.month - 1) + offset;
  const year = Math.floor(totalMonths / 12);
  const nextMonth = (totalMonths % 12) + 1;
  return `${year}-${String(nextMonth).padStart(2, "0")}`;
}

export function formatMonthLabel(month: string): string {
  const parsed = parseMonthKey(month);
  return `${MONTH_NAMES[parsed.month - 1]} ${parsed.year}`;
}

export function formatMonthShort(month: string): string {
  const parsed = parseMonthKey(month);
  return `${MONTH_NAMES[parsed.month - 1]} '${String(parsed.year).slice(-2)}`;
}

function createHistoryMonths(): MonthInfo[] {
  const months: MonthInfo[] = [];

  for (let offset = HISTORY_MONTH_COUNT - 1; offset >= 0; offset -= 1) {
    months.push(parseMonthKey(addMonths(REFERENCE_MONTH, -offset)));
  }

  return months;
}

function stableNoise(seed: string): number {
  let hash = 2166136261;

  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }

  return ((hash >>> 0) / 4294967295) * 2 - 1;
}

function seasonalFactorAt(crop: CropDefinition, month: number, shift: number): number {
  const index = (((month - 1 - shift) % 12) + 12) % 12;
  return crop.seasonalPattern[index] ?? 1;
}

function buildHistoricalPriceRecords(): HistoricalPriceRecord[] {
  const historyMonths = createHistoryMonths();
  const records: HistoricalPriceRecord[] = [];

  for (const crop of CROPS) {
    for (const region of REGIONS) {
      historyMonths.forEach((month, index) => {
        const yearOffset = index / 12;
        const trend = Math.pow(1 + crop.annualTrend, yearOffset);
        const seasonal = seasonalFactorAt(crop, month.month, region.seasonalShift);
        const noise = stableNoise(`${crop.id}:${region.id}:${month.key}`) * crop.volatility;
        const price = roundPrice(
          crop.basePrice * trend * seasonal * region.priceFactor * (1 + noise),
          crop.priceStep,
        );

        records.push({
          cropId: crop.id,
          regionId: region.id,
          month: month.key,
          price,
        });
      });
    }
  }

  return records;
}

export const HISTORICAL_PRICE_RECORDS = buildHistoricalPriceRecords();

export function getHistoricalPriceRecords(
  cropId: CropId,
  regionId: RegionId,
): HistoricalPriceRecord[] {
  return HISTORICAL_PRICE_RECORDS.filter(
    (record) => record.cropId === cropId && record.regionId === regionId,
  ).sort((a, b) => a.month.localeCompare(b.month));
}
