import type { CropId, MarketReference } from "../types";

export const MARKET_FRESHNESS_DAYS = 45;

/**
 * Manually verified snapshots. These are intentionally static: no runtime scraping,
 * no undocumented APIs, and no unit conversion.
 * Retrieval date: 2026-11-13.
 */
export const MARKET_REFERENCES: MarketReference[] = [
  {
    id: "wisarra-green-gram-2026-11-13",
    cropId: "green-gram",
    market: "Bayint Naung wholesale market",
    location: "Yangon",
    priceMin: 11825,
    priceMax: 12175,
    currency: "MMK",
    unit: "viss",
    priceDate: "2026-11-13",
    retrievedAt: "2026-11-13T15:20:00+06:30",
    sourceName: "Wi Sar Ra market board (marketplace: Bayint Naung)",
    sourceUrl: "https://wisarra.com/en/market-price",
    type: "wholesale",
    quality: "Mung bean, Khayan Shwe Wah",
    note: "Reference price—not necessarily your farm-gate price.",
    eligibleForOrdering: true,
  },
  {
    id: "wisarra-chickpea-2026-11-13",
    cropId: "chickpea",
    market: "Bayint Naung wholesale market",
    location: "Yangon",
    priceMin: 4210,
    priceMax: 4210,
    currency: "MMK",
    unit: "viss",
    priceDate: "2026-11-13",
    retrievedAt: "2026-11-13T15:20:00+06:30",
    sourceName: "Wi Sar Ra market board (marketplace: Bayint Naung)",
    sourceUrl: "https://wisarra.com/en/market-price",
    type: "wholesale",
    quality: "Chick pea, Phyu Lone Gyi",
    note: "Reference price—not necessarily your farm-gate price.",
    eligibleForOrdering: true,
  },
  {
    id: "wisarra-black-gram-2026-11-13",
    cropId: "black-gram",
    market: "Bayint Naung wholesale market",
    location: "Yangon",
    priceMin: 3682000,
    priceMax: 3682000,
    currency: "MMK",
    unit: "ton",
    priceDate: "2026-11-13",
    retrievedAt: "2026-11-13T15:20:00+06:30",
    sourceName: "Wi Sar Ra market board (marketplace: Bayint Naung)",
    sourceUrl: "https://wisarra.com/en/market-price",
    type: "wholesale",
    quality: "SQ, RC",
    vintage: "2023 crop",
    note: "Old-crop quote. Published today but not a current-crop price; excluded from ordering.",
    eligibleForOrdering: false,
  },
  {
    id: "magway-sesame-benchmark-2026-05-14",
    cropId: "sesame",
    market: "Magway Region guaranteed-price benchmark",
    location: "Magway Region",
    priceMin: 130000,
    priceMax: 150000,
    currency: "MMK",
    unit: "basket",
    priceDate: "2026-05-14",
    retrievedAt: "2026-11-13T15:20:00+06:30",
    sourceName: "Global New Light of Myanmar, quoting the Myanmar Edible Oil Millers Association",
    sourceUrl:
      "https://www.gnlm.com.mm/magway-region-sets-guaranteed-prices-to-boost-oil-crop-cultivation/",
    type: "guaranteed-benchmark",
    quality: "White sesame",
    note: "Policy benchmark announced ahead of harvest, not a market transaction or farm-gate price.",
    eligibleForOrdering: false,
  },
  {
    id: "magway-groundnut-benchmark-2026-05-14",
    cropId: "groundnut",
    market: "Magway Region guaranteed-price benchmark",
    location: "Magway Region",
    priceMin: 40000,
    priceMax: 40000,
    currency: "MMK",
    unit: "basket",
    priceDate: "2026-05-14",
    retrievedAt: "2026-11-13T15:20:00+06:30",
    sourceName: "Global New Light of Myanmar, quoting the Myanmar Edible Oil Millers Association",
    sourceUrl:
      "https://www.gnlm.com.mm/magway-region-sets-guaranteed-prices-to-boost-oil-crop-cultivation/",
    type: "guaranteed-benchmark",
    quality: "Unshelled groundnut",
    note: "Policy benchmark announced ahead of harvest, not a market transaction or farm-gate price.",
    eligibleForOrdering: false,
  },
];

export const MARKET_SOURCE_LINKS = [
  { label: "MPBMSMA — FOB & local rates", url: "https://www.mpbsmsma.org/" },
  {
    label: "Yangon Region Commodity Exchange — local prices",
    url: "https://www.yangoncommodityexchange.com/beans-and-pulses",
  },
  { label: "YCE — FOB prices", url: "https://www.yangoncommodityexchange.com/fob-prices" },
  { label: "Wi Sar Ra — market board", url: "https://wisarra.com/en/market-price" },
  {
    label: "AgribizNews — market prices",
    url: "http://agribiznews.com.mm/my/market-price-by-sellers",
  },
];

export function getMarketReference(cropId: CropId): MarketReference | undefined {
  return MARKET_REFERENCES.find((ref) => ref.cropId === cropId);
}

export function daysSince(date: string, now: Date = new Date()): number {
  const then = new Date(`${date}T00:00:00Z`).getTime();
  if (!Number.isFinite(then)) return Number.POSITIVE_INFINITY;
  return Math.floor((now.getTime() - then) / 86_400_000);
}

export function isMarketFresh(ref: MarketReference, now: Date = new Date()): boolean {
  return daysSince(ref.priceDate, now) <= MARKET_FRESHNESS_DAYS;
}

export function hasFreshOrderingSignal(cropId: CropId, now: Date = new Date()): boolean {
  const ref = getMarketReference(cropId);
  return Boolean(ref && ref.eligibleForOrdering && isMarketFresh(ref, now));
}
