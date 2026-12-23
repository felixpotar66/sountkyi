import { useCallback } from "react";
import { CROPS, SEASON_ORDER } from "../data/crops";
import { translate } from "../data/locales";
import { useApp } from "./AppContext";
import { formatNumber, formatYear } from "./dates";
import type { CropFamily, CropId, CropWindow, NoteRef, Season } from "../types";

const CROP_KEYS = new Set<string>(Object.keys(CROPS));
const SEASON_KEYS = new Set<string>(SEASON_ORDER);

export function useI18n() {
  const { language, setLanguage } = useApp();

  const t = useCallback(
    (key: string, params?: Record<string, string | number>) => {
      const resolved = params
        ? Object.fromEntries(
            Object.entries(params).map(([name, value]) => {
              if (typeof value === "string" && CROP_KEYS.has(value)) {
                return [name, translate(language, `crop.${value}`)];
              }
              if (typeof value === "string" && SEASON_KEYS.has(value)) {
                return [name, translate(language, `season.${value}`)];
              }
              return [name, value];
            }),
          )
        : undefined;
      return translate(language, key, resolved);
    },
    [language],
  );

  const noteText = useCallback(
    (note: NoteRef) => {
      const params = note.params
        ? Object.fromEntries(
            Object.entries(note.params).map(([name, value]) => {
              if (typeof value === "string" && CROP_KEYS.has(value)) {
                return [name, translate(language, `crop.${value}`)];
              }
              if (typeof value === "string" && SEASON_KEYS.has(value)) {
                return [name, translate(language, `season.${value}`)];
              }
              return [name, value];
            }),
          )
        : undefined;
      return translate(language, note.key, params);
    },
    [language],
  );

  const cropName = useCallback(
    (cropId: CropId) => translate(language, `crop.${cropId}`),
    [language],
  );
  const seasonName = useCallback(
    (season: Season) => translate(language, `season.${season}`),
    [language],
  );
  const familyName = useCallback(
    (family: CropFamily) => translate(language, `cropFamily.${family}`),
    [language],
  );
  const windowLabel = useCallback(
    (window: CropWindow) => {
      const base = translate(language, `season.${window.season}`);
      if (window.variant === "early") {
        return translate(language, "season.post-monsoon-early");
      }
      if (window.variant === "late") {
        return translate(language, "season.post-monsoon-late");
      }
      return base;
    },
    [language],
  );
  const seasonWithYear = useCallback(
    (season: Season, year: number) => {
      if (season === "post-monsoon") {
        const shortNext = formatYear(year + 1, language).slice(-2);
        return `${seasonName(season)} ${formatYear(year, language)}–${shortNext}`;
      }
      return `${seasonName(season)} ${formatYear(year, language)}`;
    },
    [language, seasonName],
  );

  return {
    t,
    language,
    setLanguage,
    noteText,
    cropName,
    seasonName,
    seasonWithYear,
    familyName,
    windowLabel,
    formatNumber: (value: number, maximumFractionDigits = 1) =>
      formatNumber(value, language, maximumFractionDigits),
    formatYear: (year: number) => formatYear(year, language),
  };
}
