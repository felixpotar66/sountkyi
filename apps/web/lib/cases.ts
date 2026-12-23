export interface CaseSeed {
  id: string;
  title: string;
  title_my: string;
  short: string;
  short_my: string;
  regionId: string;
  regionName: string;
  href: string;
  kind: "flood" | "vegetation";
  date: string;
  keywords: string[];
}

/**
 * Curated case studies. All facts here are verified against the imagery and public
 * situation reports recorded in apps/web/public/data and data/manifest.json.
 */
export const CASE_SEEDS: CaseSeed[] = [
  {
    id: "bago-flood-yagi-2024",
    title: "Bago Region — Typhoon Yagi floods, September 2024",
    title_my: "ပဲခူးတိုင်းဒေသကြီး — ယာဂီတိုင်ဖွန်း ရေလွှမ်းမိုးမှု (၂၀၂၄ စက်တင်ဘာ)",
    short: "Bago · Yagi floods 2024",
    short_my: "ပဲခူး · ယာဂီ ရေလွှမ်းမှု ၂၀၂၄",
    regionId: "bago",
    regionName: "Bago",
    href: "/disasters?case=bago-flood-yagi-2024",
    kind: "flood",
    date: "2024-09",
    keywords: ["bago", "taungoo", "oktwin", "sittaung", "yagi", "typhoon", "flood", "sentinel-1", "sar", "unet", "u-net", "ပဲခူး", "တောင်ငူ", "ရေလွှမ်း", "ယာဂီ"],
  },
  {
    id: "magway-vegetation-2026",
    title: "Magway Region — dry-zone vegetation condition, 2026 dry season",
    title_my: "မကွေးတိုင်းဒေသကြီး — ၂၀၂၆ နွေရာသီ အပင်အခြေအနေနှင့် ကွဲလွဲမှုများ",
    short: "Magway · vegetation condition 2026",
    short_my: "မကွေး · အပင်အခြေအနေ ၂၀၂၆",
    regionId: "magway",
    regionName: "Magway",
    href: "/agriculture",
    kind: "vegetation",
    date: "2026",
    keywords: ["magway", "dry zone", "ndvi", "vegetation", "anomaly", "drought", "stress", "rainfall", "sentinel-2", "မကွေး", "NDVI", "မိုးခေါင်"],
  },
];

export interface DatasetSeed {
  id: string;
  name: string;
  provider: string;
  href: string;
  keywords: string[];
}

export const DATASET_SEEDS: DatasetSeed[] = [
  { id: "sentinel-1-grd", name: "Sentinel-1 GRD (SAR, VV/VH)", provider: "ESA / Copernicus · Earth Search", href: "/data#sentinel-1-grd", keywords: ["sentinel-1", "sar", "radar", "grd", "flood"] },
  { id: "sentinel-2-l2a", name: "Sentinel-2 L2A (optical, 10 m)", provider: "ESA / Copernicus · Earth Search", href: "/data#sentinel-2-l2a", keywords: ["sentinel-2", "optical", "ndvi", "true colour", "agriculture"] },
  { id: "esa-worldcover", name: "ESA WorldCover 2021 v200", provider: "ESA WorldCover project", href: "/data#esa-worldcover", keywords: ["worldcover", "land cover", "cropland", "permanent water"] },
  { id: "sen1floods11", name: "Sen1Floods11 hand-labelled chips", provider: "Cloud to Street · CVPRW 2020", href: "/data#sen1floods11", keywords: ["sen1floods11", "training", "labels", "dataset", "evaluation"] },
  { id: "nasa-gibs", name: "NASA GIBS VIIRS true colour", provider: "NASA EOSDIS", href: "/data#nasa-gibs", keywords: ["gibs", "viirs", "modis", "backdrop", "national"] },
  { id: "open-meteo", name: "Open-Meteo ERA5 / ERA5-Land reanalysis", provider: "Open-Meteo · Copernicus C3S", href: "/data#open-meteo", keywords: ["weather", "rainfall", "precipitation", "soil moisture", "era5"] },
];
