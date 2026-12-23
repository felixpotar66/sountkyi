import { CROPS, getCrop, getWindows } from "../data/crops";
import { orderedTimeline } from "./dates";
import { dayOfYear, evaluateTiming, inferCurrentWindow } from "./rotation";
import type { CropId, NoteRef, ScenarioCrop, ScenarioEntry, ScenarioState, Season } from "../types";

export interface SequenceWarning {
  entryIndex: number;
  severity: "info" | "caution" | "risk";
  note: NoteRef;
}

export type Severity = SequenceWarning["severity"];

export function isCropIdValue(value: string): value is CropId {
  return value in CROPS;
}

export function scenarioCropLabelKey(value: ScenarioCrop): string {
  if (value === "fallow") return "scenario.fallow";
  if (value === "undecided") return "scenario.undecided";
  return `crop.${value}`;
}

export function defaultScenarioEntries(
  planningSeason: Season,
  firstCrop: ScenarioCrop,
  now: Date = new Date(),
): ScenarioEntry[] {
  return orderedTimeline(planningSeason, now).map((entry, index) => ({
    ...entry,
    crop: index === 0 ? firstCrop : "undecided",
  }));
}

export function makeScenarioState(
  planningSeason: Season,
  aFirst: ScenarioCrop,
  bFirst: ScenarioCrop,
  now: Date = new Date(),
): ScenarioState {
  return {
    a: defaultScenarioEntries(planningSeason, aFirst, now),
    b: defaultScenarioEntries(planningSeason, bFirst, now),
    updatedAt: now.toISOString(),
  };
}

export function previousWindowForCrop(cropId: CropId, season: Season) {
  const windows = getWindows(cropId, season);
  if (windows.length === 0) return inferCurrentWindow(cropId, season);
  return [...windows].sort(
    (a, b) =>
      dayOfYear(b.sow.start.month, b.sow.start.day) - dayOfYear(a.sow.start.month, a.sow.start.day),
  )[0];
}

export function analyzeSequence(entries: ScenarioEntry[]): {
  warnings: SequenceWarning[];
  cropCount: number;
  fallowCount: number;
  undecidedCount: number;
  legumeCount: number;
} {
  const warnings: SequenceWarning[] = [];
  let cropCount = 0;
  let fallowCount = 0;
  let undecidedCount = 0;
  let legumeCount = 0;

  entries.forEach((entry, index) => {
    if (entry.crop === "fallow") {
      fallowCount += 1;
      return;
    }
    if (entry.crop === "undecided") {
      undecidedCount += 1;
      return;
    }

    const crop = getCrop(entry.crop);
    cropCount += 1;
    if (crop.legume) legumeCount += 1;
    const windows = getWindows(entry.crop, entry.season);

    if (windows.length === 0) {
      warnings.push({
        entryIndex: index,
        severity: "caution",
        note: { key: "scenario.noWindow", params: { crop: entry.crop } },
      });
    }
    if (windows.some((w) => w.broadHarvest)) {
      warnings.push({
        entryIndex: index,
        severity: "caution",
        note: { key: "scenario.broadHarvest", params: { crop: entry.crop } },
      });
    }

    const previousCropEntry = entries[index - 1];
    if (
      !previousCropEntry ||
      previousCropEntry.crop === "fallow" ||
      previousCropEntry.crop === "undecided"
    ) {
      return;
    }

    const previousCrop = getCrop(previousCropEntry.crop);
    if (previousCropEntry.crop === entry.crop) {
      warnings.push({
        entryIndex: index,
        severity: "risk",
        note: { key: "scenario.repeatCrop", params: { crop: entry.crop } },
      });
    } else if (previousCrop.family === crop.family) {
      warnings.push({
        entryIndex: index,
        severity: "caution",
        note: { key: "scenario.sameFamily", params: { crop: entry.crop } },
      });
    }

    if (!previousCrop.legume && crop.legume) {
      warnings.push({
        entryIndex: index,
        severity: "info",
        note: { key: "scenario.legumeAfter", params: { crop: entry.crop } },
      });
    }

    const previousWindow = previousWindowForCrop(previousCropEntry.crop, previousCropEntry.season);
    if (windows.length > 0) {
      const timing = evaluateTiming(previousWindow, entry.season, windows);
      if (timing.status === "conflict") {
        warnings.push({
          entryIndex: index,
          severity: "risk",
          note: { key: "scenario.timingConflict" },
        });
      } else if (timing.status === "check" || timing.status === "unavailable") {
        warnings.push({
          entryIndex: index,
          severity: "caution",
          note: { key: "scenario.timingCheck" },
        });
      }
    }
  });

  return { warnings, cropCount, fallowCount, undecidedCount, legumeCount };
}

export function updateScenarioEntry(
  entries: ScenarioEntry[],
  index: number,
  crop: ScenarioCrop,
): ScenarioEntry[] {
  return entries.map((entry, entryIndex) => (entryIndex === index ? { ...entry, crop } : entry));
}

export function entriesCrops(entries: ScenarioEntry[]): ScenarioCrop[] {
  return entries.map((entry) => entry.crop);
}
