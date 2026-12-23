import { rankForField } from "./planning";
import type { PlanningEvidence } from "../types";
import { CROP_ORDER, CROPS, getCrop, getWindows, previousSeason } from "../data/crops";
import { getMarketReference, hasFreshOrderingSignal, isMarketFresh } from "../data/market";
import type {
  CandidateEvaluation,
  CropFamily,
  CropId,
  CropWindow,
  FarmSetup,
  NoteRef,
  RotationPlan,
  RotationSet,
  Season,
  StrategyKey,
  TagRef,
  TimingResult,
  TimingStatus,
} from "../types";

// The rotation model uses a canonical 365-day year: windows carry month-day
// ranges without years, and whole-year shifts step by exactly 365 days. Dated,
// year-aware display (leap years included) lives in next-year.ts datedCropWindow,
// which works on real calendar months; this abstraction may drift by one day
// per leap cycle in the coarse planning fit/label only, never in the UI dates.
const DAYS_IN_YEAR = 365;
const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const MONTH_START = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];

export function dayOfYear(month: number, day: number): number {
  const monthIndex = Math.max(0, Math.min(11, month - 1));
  return (MONTH_START[monthIndex] ?? 0) + Math.max(1, Math.min(MONTH_DAYS[monthIndex] ?? 31, day)) - 1;
}

export function isRainfedOrUnsure(water: FarmSetup["water"]): boolean {
  return water === "rainfed" || water === "not-sure";
}

export function rainfedSummerBlocked(setup: FarmSetup): boolean {
  return setup.planningSeason === "summer" && isRainfedOrUnsure(setup.water);
}

export function defaultPlanningSeason(now: Date = new Date()): Season {
  const month = now.getMonth() + 1;
  if (month >= 2 && month <= 4) return "summer";
  if (month >= 5 && month <= 7) return "monsoon";
  return "post-monsoon";
}

export function inferCurrentWindow(cropId: CropId, planningSeason: Season): CropWindow | undefined {
  const windows = CROPS[cropId].windows;
  if (windows.length === 0) return undefined;
  const preferredSeason = previousSeason(planningSeason);
  const sameSeason = windows.filter((w) => w.season === preferredSeason);
  const pool = sameSeason.length > 0 ? sameSeason : windows.filter((w) => w.season === planningSeason);
  const candidates = pool.length > 0 ? pool : windows;
  return [...candidates].sort(
    (a, b) => dayOfYear(b.sow.start.month, b.sow.start.day) - dayOfYear(a.sow.start.month, a.sow.start.day),
  )[0];
}

interface TimingWindowStatus {
  status: TimingStatus;
}

function evaluateSingleWindow(
  currentWindow: CropWindow,
  planningSeason: Season,
  candidateWindow: CropWindow,
): TimingWindowStatus {
  if (currentWindow.broadHarvest) return { status: "check" };

  const currentSowStart = dayOfYear(currentWindow.sow.start.month, currentWindow.sow.start.day);
  let harvestStart = dayOfYear(currentWindow.harvest.start.month, currentWindow.harvest.start.day);
  let harvestEnd = dayOfYear(currentWindow.harvest.end.month, currentWindow.harvest.end.day);

  if (harvestStart < currentSowStart) {
    harvestStart += DAYS_IN_YEAR;
    harvestEnd += DAYS_IN_YEAR;
  }
  if (harvestEnd < harvestStart) harvestEnd += DAYS_IN_YEAR;

  const candidateStartBase = dayOfYear(candidateWindow.sow.start.month, candidateWindow.sow.start.day);
  let candidateEnd = dayOfYear(candidateWindow.sow.end.month, candidateWindow.sow.end.day);
  if (candidateEnd < candidateStartBase) candidateEnd += DAYS_IN_YEAR;

  let shift = currentWindow.season === planningSeason ? DAYS_IN_YEAR : 0;
  while (candidateStartBase + shift < currentSowStart) shift += DAYS_IN_YEAR;

  const candidateStart = candidateStartBase + shift;
  candidateEnd += shift;

  if (candidateStart > harvestEnd) return { status: "fit" };
  if (candidateEnd < harvestStart) return { status: "conflict" };
  return { status: "check" };
}

export function evaluateTiming(
  currentWindow: CropWindow | undefined,
  planningSeason: Season,
  candidateWindows: CropWindow[],
): TimingResult {
  if (!currentWindow || candidateWindows.length === 0) {
    return {
      status: "unavailable",
      currentWindow,
      candidateWindows,
      currentBroadHarvest: Boolean(currentWindow?.broadHarvest),
    };
  }

  const statuses = candidateWindows.map(
    (candidate) => evaluateSingleWindow(currentWindow, planningSeason, candidate).status,
  );

  let status: TimingStatus;
  if (statuses.every((s) => s === "fit")) status = "fit";
  else if (statuses.every((s) => s === "conflict")) status = "conflict";
  else if (statuses.some((s) => s === "check")) status = "check";
  else if (statuses.some((s) => s === "fit")) status = "check";
  else status = "unavailable";

  if (currentWindow.broadHarvest) status = "check";

  return {
    status,
    currentWindow,
    candidateWindows,
    currentBroadHarvest: Boolean(currentWindow.broadHarvest),
  };
}

function timingRank(status: TimingStatus): number {
  switch (status) {
    case "fit":
      return 0;
    case "check":
      return 1;
    case "unavailable":
      return 2;
    case "conflict":
      return 3;
  }
}

function hasBroadHarvest(windows: CropWindow[]): boolean {
  return windows.some((w) => w.broadHarvest);
}

export function buildCandidateEvaluation(
  cropId: CropId,
  setup: FarmSetup,
  currentFamily: CropFamily,
  currentWindow: CropWindow | undefined,
  now: Date,
): CandidateEvaluation {
  const crop = getCrop(cropId);
  const windows = getWindows(cropId, setup.planningSeason);
  const timing = evaluateTiming(currentWindow, setup.planningSeason, windows);
  const ref = getMarketReference(cropId);
  const familyDifferent = crop.family !== currentFamily;
  const sameFamily = crop.family === currentFamily;
  const repeatedCrop = cropId === setup.currentCrop;
  const legumeIntroduction = !getCrop(setup.currentCrop).legume && crop.legume;
  const marketFresh = Boolean(ref && ref.eligibleForOrdering && isMarketFresh(ref, now));
  const marketStale = Boolean(ref && !isMarketFresh(ref, now));
  const warningCount =
    timingRank(timing.status) + (hasBroadHarvest(windows) ? 1 : 0) + (marketFresh ? 0 : 1);

  return {
    cropId,
    windows,
    timing,
    familyDifferent,
    legumeIntroduction,
    repeatedCrop,
    sameFamily,
    marketFresh,
    marketStale,
    warningCount,
  };
}

export function getCandidatePool(
  setup: FarmSetup,
  currentWindow: CropWindow | undefined,
  now: Date = new Date(),
): CandidateEvaluation[] {
  if (rainfedSummerBlocked(setup)) return [];
  const currentFamily = getCrop(setup.currentCrop).family;
  return CROP_ORDER.filter((cropId) => {
    const crop = getCrop(cropId);
    if (!crop.legume && crop.family !== "Pedaliaceae") return false;
    return getWindows(cropId, setup.planningSeason).length > 0;
  }).map((cropId) => buildCandidateEvaluation(cropId, setup, currentFamily, currentWindow, now));
}

function cropOrderIndex(cropId: CropId): number {
  const index = CROP_ORDER.indexOf(cropId);
  return index === -1 ? 999 : index;
}

function baselineCropId(setup: FarmSetup): CropId | undefined {
  if (setup.usualNext.kind === "same") return setup.currentCrop;
  if (setup.usualNext.kind === "crop") return setup.usualNext.cropId;
  return undefined;
}

function prioritizeForDiversity(
  candidates: CandidateEvaluation[],
  setup: FarmSetup,
): CandidateEvaluation[] {
  const currentCrop = getCrop(setup.currentCrop);
  return [...candidates].sort((a, b) => {
    if (a.familyDifferent !== b.familyDifferent) return a.familyDifferent ? -1 : 1;
    if (setup.priorities.includes("soil") && !currentCrop.legume) {
      if (a.legumeIntroduction !== b.legumeIntroduction) return a.legumeIntroduction ? -1 : 1;
    }
    const aBroad = hasBroadHarvest(a.windows);
    const bBroad = hasBroadHarvest(b.windows);
    if (aBroad !== bBroad) return aBroad ? 1 : -1;
    const timingDiff = timingRank(a.timing.status) - timingRank(b.timing.status);
    if (timingDiff !== 0) return timingDiff;
    return cropOrderIndex(a.cropId) - cropOrderIndex(b.cropId);
  });
}

function prioritizeForPriority(
  candidates: CandidateEvaluation[],
  priority: FarmSetup["priorities"][number],
): CandidateEvaluation[] {
  return [...candidates].sort((a, b) => {
    if (priority === "market") {
      if (a.marketFresh !== b.marketFresh) return a.marketFresh ? -1 : 1;
    }
    if (priority === "soil") {
      if (a.familyDifferent !== b.familyDifferent) return a.familyDifferent ? -1 : 1;
      if (a.legumeIntroduction !== b.legumeIntroduction) return a.legumeIntroduction ? -1 : 1;
    }
    if (priority === "uncertainty") {
      const aBroad = hasBroadHarvest(a.windows);
      const bBroad = hasBroadHarvest(b.windows);
      if (aBroad !== bBroad) return aBroad ? 1 : -1;
    }
    if (priority === "water") {
      const aBroad = hasBroadHarvest(a.windows);
      const bBroad = hasBroadHarvest(b.windows);
      if (aBroad !== bBroad) return aBroad ? 1 : -1;
    }
    const timingDiff = timingRank(a.timing.status) - timingRank(b.timing.status);
    if (timingDiff !== 0) return timingDiff;
    if (a.familyDifferent !== b.familyDifferent) return a.familyDifferent ? -1 : 1;
    return cropOrderIndex(a.cropId) - cropOrderIndex(b.cropId);
  });
}

function dedupeNotes(notes: NoteRef[]): NoteRef[] {
  const seen = new Set<string>();
  return notes.filter((note) => {
    const key = `${note.key}:${JSON.stringify(note.params ?? {})}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function dedupeTags(tags: TagRef[]): TagRef[] {
  const seen = new Set<string>();
  return tags.filter((tag) => {
    if (seen.has(tag.key)) return false;
    seen.add(tag.key);
    return true;
  });
}

function timingTag(status: TimingStatus): TagRef {
  if (status === "fit") return { key: "tag.timingFit" };
  if (status === "conflict") return { key: "tag.timingConflict" };
  if (status === "unavailable") return { key: "tag.timingReview" };
  return { key: "tag.timingCheck" };
}

function timingCaution(timing: TimingResult): NoteRef | null {
  if (timing.status === "conflict") return { key: "caution.timingConflict" };
  if (timing.status === "unavailable") return { key: "caution.timingUnavailable" };
  if (timing.status === "check") return { key: "caution.timingCheck" };
  return null;
}

function priorityReason(priority: FarmSetup["priorities"][number]): NoteRef {
  switch (priority) {
    case "soil":
      return { key: "reason.prioritySoil" };
    case "water":
      return { key: "reason.priorityWater" };
    case "uncertainty":
      return { key: "reason.priorityUncertainty" };
    case "cost":
      return { key: "reason.priorityCost" };
    case "market":
      return { key: "reason.priorityMarket" };
  }
}

function cropPlanNotes(
  cropId: CropId,
  setup: FarmSetup,
  timing: TimingResult,
  source: "baseline" | "alternative-1" | "alternative-2" | "custom",
): { reasons: NoteRef[]; cautions: NoteRef[]; gaps: NoteRef[]; tags: TagRef[] } {
  const crop = getCrop(cropId);
  const currentCrop = getCrop(setup.currentCrop);
  const windows = getWindows(cropId, setup.planningSeason);
  const market = getMarketReference(cropId);
  const fresh = hasFreshOrderingSignal(cropId);
  const reasons: NoteRef[] = [];
  const cautions: NoteRef[] = [];
  const gaps: NoteRef[] = [];

  if (source === "baseline") {
    reasons.push({ key: "reason.yourPlan" });
  } else if (source === "alternative-1") {
    reasons.push({
      key: crop.family !== currentCrop.family ? "reason.altDiversity" : "reason.altDiversitySameFamily",
    });
  } else {
    const focus = setup.priorities[1] ?? setup.priorities[0] ?? "uncertainty";
    reasons.push(priorityReason(focus));
  }

  if (!currentCrop.legume && crop.legume) {
    reasons.push({ key: "reason.legumeIntro", params: { crop: cropId } });
    cautions.push({ key: "caution.legumeConditional" });
    gaps.push({ key: "gap.legumeResidue" });
  } else if (crop.family !== currentCrop.family) {
    reasons.push({ key: "reason.differentFamily" });
  } else if (cropId !== setup.currentCrop) {
    reasons.push({ key: "reason.differentCropSameFamily" });
  }

  if (setup.priorities.includes("water")) reasons.push({ key: "reason.priorityWater" });
  if (setup.priorities.includes("cost")) reasons.push({ key: "reason.priorityCost" });

  if (cropId === setup.currentCrop) {
    cautions.push({ key: "caution.repeatCrop" });
  }
  if (crop.family === currentCrop.family && cropId !== setup.currentCrop) {
    cautions.push({ key: "caution.sameFamily" });
  }

  const tCaution = timingCaution(timing);
  if (tCaution) cautions.push(tCaution);
  if (hasBroadHarvest(windows)) {
    cautions.push({ key: "caution.broadHarvest", params: { crop: cropId } });
    gaps.push({ key: "gap.broadHarvest", params: { crop: cropId } });
  }
  if (!market) {
    cautions.push({ key: "caution.noMarket", params: { crop: cropId } });
    gaps.push({ key: "gap.market", params: { crop: cropId } });
  } else if (!fresh) {
    if (market.vintage) {
      cautions.push({ key: "caution.oldCropMarket", params: { crop: cropId } });
      gaps.push({ key: "gap.oldCropMarket", params: { crop: cropId } });
    } else {
      cautions.push({ key: "caution.marketStale", params: { crop: cropId } });
      gaps.push({ key: "gap.marketStale", params: { crop: cropId } });
    }
  }

  if (setup.drainage === "unsure" || setup.soilTexture === "unsure") {
    gaps.push({ key: "gap.soil" });
  }
  if (!setup.localMarket) gaps.push({ key: "gap.localPrice" });

  cautions.push({ key: "caution.referenceWindows" });
  gaps.push({ key: "gap.localTiming" });

  const tags: TagRef[] = [];
  tags.push(crop.legume ? { key: "tag.legume" } : { key: "tag.oilseed" });
  tags.push(
    crop.family !== currentCrop.family ? { key: "tag.differentFamily" } : { key: "tag.sameFamily" },
  );
  if (hasBroadHarvest(windows)) tags.push({ key: "tag.broadHarvest" });
  else tags.push(timingTag(timing.status));
  if (fresh) tags.push({ key: "tag.marketReference" });
  else
    tags.push({
      key: `tag.${setup.planningSeason === "post-monsoon" ? "postMonsoon" : setup.planningSeason}`,
    });

  return {
    reasons: dedupeNotes(reasons),
    cautions: dedupeNotes(cautions),
    gaps: dedupeNotes(gaps),
    tags: dedupeTags(tags).slice(0, 3),
  };
}

function makeCropPlan(
  cropId: CropId,
  setup: FarmSetup,
  currentWindow: CropWindow | undefined,
  source: RotationPlan["source"],
  key: StrategyKey,
): RotationPlan {
  const windows = getWindows(cropId, setup.planningSeason);
  const timing = evaluateTiming(currentWindow, setup.planningSeason, windows);
  const notes = cropPlanNotes(cropId, setup, timing, source);
  return {
    key,
    kind: "crop",
    cropId,
    season: setup.planningSeason,
    windows,
    timing,
    tags: notes.tags,
    reasons: notes.reasons,
    cautions: notes.cautions,
    gaps: notes.gaps,
    source,
    manualNoWindow: windows.length === 0,
  };
}

function makeBaselinePlan(setup: FarmSetup, currentWindow: CropWindow | undefined): RotationPlan {
  if (setup.usualNext.kind === "fallow") {
    return {
      key: "baseline",
      kind: "fallow",
      season: setup.planningSeason,
      windows: [],
      timing: {
        status: "unavailable",
        currentWindow,
        candidateWindows: [],
        currentBroadHarvest: Boolean(currentWindow?.broadHarvest),
      },
      tags: dedupeTags([
        { key: "tag.fallow" },
        {
          key: `tag.${setup.planningSeason === "post-monsoon" ? "postMonsoon" : setup.planningSeason}`,
        },
      ]),
      reasons: [{ key: "reason.baselineFallow" }],
      cautions: [{ key: "caution.fallowMonitor" }, { key: "caution.referenceWindows" }],
      gaps: [{ key: "gap.localTiming" }],
      source: "baseline",
    };
  }

  if (setup.usualNext.kind === "unknown") {
    return {
      key: "baseline",
      kind: "undecided",
      season: setup.planningSeason,
      windows: [],
      timing: {
        status: "unavailable",
        currentWindow,
        candidateWindows: [],
        currentBroadHarvest: Boolean(currentWindow?.broadHarvest),
      },
      tags: dedupeTags([
        { key: "tag.undecided" },
        {
          key: `tag.${setup.planningSeason === "post-monsoon" ? "postMonsoon" : setup.planningSeason}`,
        },
      ]),
      reasons: [{ key: "reason.baselineUndecided" }],
      cautions: [{ key: "caution.openPlan" }, { key: "caution.referenceWindows" }],
      gaps: [{ key: "gap.localTiming" }],
      source: "baseline",
    };
  }

  const cropId = setup.usualNext.kind === "same" ? setup.currentCrop : setup.usualNext.cropId;
  const plan = makeCropPlan(cropId, setup, currentWindow, "baseline", "baseline");
  if (plan.windows.length === 0) {
    plan.cautions = dedupeNotes([
      { key: "caution.noReferenceWindow", params: { crop: cropId } },
      ...plan.cautions,
    ]);
    plan.gaps = dedupeNotes([{ key: "gap.noReferenceWindow", params: { crop: cropId } }, ...plan.gaps]);
    plan.manualNoWindow = true;
  }
  if (isRainfedOrUnsure(setup.water) && setup.planningSeason === "summer") {
    plan.cautions = dedupeNotes([{ key: "caution.rainfedSummer" }, ...plan.cautions]);
  }
  return plan;
}

export function buildRotationSet(
  setup: FarmSetup,
  currentWindowOverride?: CropWindow,
  now: Date = new Date(),
  evidence?: PlanningEvidence,
): RotationSet {
  const currentCrop = getCrop(setup.currentCrop);
  const currentWindow =
    currentWindowOverride ??
    (setup.currentCropSeason
      ? getWindows(setup.currentCrop, setup.currentCropSeason).sort(
          (a, b) =>
            dayOfYear(b.sow.start.month, b.sow.start.day) - dayOfYear(a.sow.start.month, a.sow.start.day),
        )[0]
      : undefined) ??
    inferCurrentWindow(setup.currentCrop, setup.planningSeason);

  const baseline = makeBaselinePlan(setup, currentWindow);
  const blocked = rainfedSummerBlocked(setup);
  const pool = getCandidatePool(setup, currentWindow, now);
  const baselineCrop = baselineCropId(setup);
  // Keep agronomic eligibility and rotation diversity. Within compatible
  // timing and family groups, order by district, soil and market fit.
  const ranked = evidence ? rankForField(setup, evidence) : [];
  const score = (c: CandidateEvaluation) => ranked.find((r) => r.cropId === c.cropId)?.score ?? 0;
  const localOrder = (a: CandidateEvaluation, b: CandidateEvaluation) =>
    timingRank(a.timing.status) - timingRank(b.timing.status) || score(b) - score(a);
  const available = pool.filter(
    (candidate) => candidate.cropId !== setup.currentCrop && candidate.cropId !== baselineCrop,
  );

  const alternatives: RotationPlan[] = [];
  if (!blocked) {
    const diversity = prioritizeForDiversity(available, setup);
    if (evidence)
      diversity.sort((a, b) => Number(b.familyDifferent) - Number(a.familyDifferent) || localOrder(a, b));
    const first = diversity[0];
    if (first) {
      alternatives.push(makeCropPlan(first.cropId, setup, currentWindow, "alternative-1", "alt-1"));
      const secondFocus = setup.priorities[1] ?? setup.priorities[0] ?? "uncertainty";
      const remaining = prioritizeForPriority(
        available.filter((candidate) => candidate.cropId !== first.cropId),
        secondFocus,
      );
      if (evidence && (secondFocus === "water" || secondFocus === "market")) remaining.sort(localOrder);
      const second = remaining[0];
      if (second) {
        alternatives.push(makeCropPlan(second.cropId, setup, currentWindow, "alternative-2", "alt-2"));
      }
    }
  }

  return {
    baseline,
    alternatives,
    eligible: pool,
    rainfedSummerBlocked: blocked,
    currentFamily: currentCrop.family,
    currentWindow,
    currentCycleSeason: currentWindow?.season,
  };
}

export function findPlan(set: RotationSet, key: StrategyKey): RotationPlan | undefined {
  if (key === "baseline") return set.baseline;
  return set.alternatives.find((plan) => plan.key === key);
}

export function needsBuildOwn(set: RotationSet): boolean {
  return set.alternatives.length < 2;
}

export function formatTimingStatusKey(status: TimingStatus): string {
  switch (status) {
    case "fit":
      return "timing.fit";
    case "check":
      return "timing.check";
    case "conflict":
      return "timing.conflict";
    case "unavailable":
      return "timing.unavailable";
  }
}
