import { CROP_IDS } from "../data/crops";
import type { FieldFarm, Language, StoredState } from "../types";

export const STORAGE_KEY = "fieldshift-magway.v1";

const KNOWN_CROPS = new Set<string>(CROP_IDS);

export function defaultState(): StoredState {
  return {
    version: 1,
    language: "my",
    activeFarmId: null,
    farms: [],
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isBoundaryPoint(value: unknown): value is [number, number] {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    typeof value[0] === "number" &&
    Number.isFinite(value[0]) &&
    typeof value[1] === "number" &&
    Number.isFinite(value[1])
  );
}

function isFarm(value: unknown): value is FieldFarm {
  if (!isRecord(value)) return false;
  return (
    typeof value["id"] === "string" &&
    Array.isArray(value["boundary"]) &&
    value["boundary"].length >= 3 &&
    value["boundary"].every(isBoundaryPoint) &&
    isRecord(value["centroid"]) &&
    typeof value["centroid"]["lat"] === "number" &&
    typeof value["centroid"]["lon"] === "number" &&
    typeof value["areaAcres"] === "number" &&
    typeof value["updatedAt"] === "string"
  );
}

/**
 * A corrupt setup (for example a currentCrop that is no longer a modelled
 * crop id) would crash rotation lookups at render time. Instead of dropping
 * the whole farm, the invalid setup is removed and the farm survives as a
 * reference field with its weather context.
 */
function sanitizeFarm(farm: FieldFarm): FieldFarm {
  if (!farm.setup) return farm;
  const cropOk =
    typeof farm.setup.currentCrop === "string" && KNOWN_CROPS.has(farm.setup.currentCrop);
  return cropOk ? farm : { ...farm, setup: undefined, scenarios: undefined };
}

export function validateStoredState(value: unknown): StoredState {
  if (!isRecord(value)) return defaultState();
  const language: Language = value["language"] === "en" ? "en" : "my";
  const farms = Array.isArray(value["farms"])
    ? value["farms"].filter(isFarm).map(sanitizeFarm)
    : [];
  const activeFarmId =
    typeof value["activeFarmId"] === "string" &&
    farms.some((farm) => farm.id === value["activeFarmId"])
      ? value["activeFarmId"]
      : null;
  return {
    version: 1,
    language,
    activeFarmId,
    farms,
  };
}

export function loadStoredState(storage: Storage | undefined = safeStorage()): StoredState {
  if (!storage) return defaultState();
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    return validateStoredState(JSON.parse(raw));
  } catch {
    return defaultState();
  }
}

export function saveStoredState(
  state: StoredState,
  storage: Storage | undefined = safeStorage(),
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function clearStoredState(storage: Storage | undefined = safeStorage()): void {
  if (!storage) return;
  try {
    storage.removeItem(STORAGE_KEY);
  } catch {
    // no-op
  }
}

export function upsertFarm(state: StoredState, farm: FieldFarm): StoredState {
  const exists = state.farms.some((candidate) => candidate.id === farm.id);
  return {
    ...state,
    activeFarmId: farm.id,
    farms: exists
      ? state.farms.map((candidate) => (candidate.id === farm.id ? farm : candidate))
      : [...state.farms, farm],
  };
}

export function removeFarm(state: StoredState, farmId: string): StoredState {
  return {
    ...state,
    activeFarmId: state.activeFarmId === farmId ? null : state.activeFarmId,
    farms: state.farms.filter((farm) => farm.id !== farmId),
  };
}

export function updateFarm(
  state: StoredState,
  farmId: string,
  updater: (farm: FieldFarm) => FieldFarm,
): StoredState {
  return {
    ...state,
    farms: state.farms.map((farm) => (farm.id === farmId ? updater(farm) : farm)),
  };
}

export function makeFarmId(now: Date = new Date()): string {
  const random =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : Math.random().toString(36).slice(2);
  return `farm-${now.getTime().toString(36)}-${random.slice(0, 8)}`;
}

function safeStorage(): Storage | undefined {
  try {
    return typeof localStorage !== "undefined" ? localStorage : undefined;
  } catch {
    return undefined;
  }
}
