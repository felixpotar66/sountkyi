import type { Crop, CropId, CropWindow, Season } from "../types";

const day = (month: number, dayOfMonth: number) => ({ month, day: dayOfMonth });

const window = (
  id: string,
  season: Season,
  sow: [number, number, number, number],
  harvest: [number, number, number, number],
  options: Partial<Pick<CropWindow, "variant" | "broadHarvest">> = {},
): CropWindow => ({
  id,
  season,
  sow: { start: day(sow[0], sow[1]), end: day(sow[2], sow[3]) },
  harvest: { start: day(harvest[0], harvest[1]), end: day(harvest[2], harvest[3]) },
  ...options,
});

const FAO_RECORD_DATE = "2021-02-26";

export const CROPS: Record<CropId, Crop> = {
  sesame: {
    id: "sesame",
    faoName: "Sesame",
    faoRecordDate: FAO_RECORD_DATE,
    family: "Pedaliaceae",
    legume: false,
    windows: [
      window("sesame-summer", "summer", [2, 1, 3, 31], [5, 1, 6, 30]),
      window("sesame-monsoon", "monsoon", [5, 1, 6, 30], [8, 1, 9, 30]),
      window("sesame-post", "post-monsoon", [9, 1, 10, 31], [12, 1, 1, 31]),
    ],
  },
  groundnut: {
    id: "groundnut",
    faoName: "Peanut",
    faoRecordDate: FAO_RECORD_DATE,
    family: "Fabaceae",
    legume: true,
    windows: [
      window("groundnut-monsoon", "monsoon", [5, 1, 6, 30], [8, 1, 9, 30]),
      window("groundnut-post-early", "post-monsoon", [8, 1, 9, 30], [10, 1, 12, 31], {
        variant: "early",
      }),
      window("groundnut-post-late", "post-monsoon", [11, 1, 12, 31], [2, 1, 3, 31], {
        variant: "late",
      }),
    ],
  },
  "green-gram": {
    id: "green-gram",
    faoName: "Green gram",
    faoRecordDate: FAO_RECORD_DATE,
    faoCropId: "0157",
    family: "Fabaceae",
    legume: true,
    windows: [
      window("green-gram-summer", "summer", [2, 1, 3, 31], [4, 1, 5, 31]),
      window("green-gram-monsoon", "monsoon", [5, 1, 6, 30], [7, 1, 8, 31]),
      window("green-gram-post", "post-monsoon", [8, 1, 9, 30], [10, 1, 11, 30]),
    ],
  },
  "black-gram": {
    id: "black-gram",
    faoName: "Black gram",
    faoRecordDate: FAO_RECORD_DATE,
    family: "Fabaceae",
    legume: true,
    windows: [
      window("black-gram-post-early", "post-monsoon", [8, 1, 9, 30], [12, 1, 1, 31], {
        variant: "early",
      }),
      window("black-gram-post-late", "post-monsoon", [10, 1, 11, 30], [2, 1, 3, 31], {
        variant: "late",
      }),
    ],
  },
  chickpea: {
    id: "chickpea",
    faoName: "Chick-pea",
    faoRecordDate: FAO_RECORD_DATE,
    family: "Fabaceae",
    legume: true,
    windows: [
      window("chickpea-post", "post-monsoon", [10, 1, 11, 30], [12, 1, 6, 30], {
        broadHarvest: true,
      }),
    ],
  },
  "pigeon-pea": {
    id: "pigeon-pea",
    faoName: "Pigeon pea",
    faoRecordDate: FAO_RECORD_DATE,
    family: "Fabaceae",
    legume: true,
    windows: [window("pigeon-pea-monsoon", "monsoon", [5, 1, 6, 30], [12, 1, 1, 31])],
  },
};

/** Deterministic tie-break order reviewed for this prototype's Central Dry Zone scope. */
export const CROP_ORDER: CropId[] = [
  "green-gram",
  "black-gram",
  "chickpea",
  "groundnut",
  "sesame",
  "pigeon-pea",
];

export const CROP_IDS = Object.keys(CROPS) as CropId[];

export function getCrop(cropId: CropId): Crop {
  return CROPS[cropId];
}

export function getWindows(cropId: CropId, season: Season): CropWindow[] {
  return CROPS[cropId].windows.filter((w) => w.season === season);
}

export function getSeasonWindows(season: Season): CropWindow[] {
  return CROP_ORDER.flatMap((cropId) => getWindows(cropId, season));
}

export function hasSeasonWindow(cropId: CropId, season: Season): boolean {
  return getWindows(cropId, season).length > 0;
}

export const SEASON_ORDER: Season[] = ["summer", "monsoon", "post-monsoon"];

export function previousSeason(season: Season): Season {
  const index = SEASON_ORDER.indexOf(season);
  return SEASON_ORDER[(index + 2) % 3] ?? "post-monsoon";
}

export function nextSeason(season: Season): Season {
  const index = SEASON_ORDER.indexOf(season);
  return SEASON_ORDER[(index + 1) % 3] ?? "summer";
}
