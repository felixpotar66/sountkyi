import demoSnapshotJson from "../data/cached/nasa-demo-snapshot.json";
import { daysInMonth, isoDate } from "./dates";
import {
  latestCompleteMonthKey,
  splitMonthKey,
  summarizePowerMonthly,
  aggregateImergMonthly,
  latestImergSummary,
} from "./weather";
import type { ImergDailyResponse, PowerMonthlyResponse } from "./weather";
import type { ImergMonthSummary, LatLon, NasaClimate } from "../types";
import { buildImergUrl, buildMonthlyUrl, MONTHLY_START_YEAR } from "./nasa-urls";
import { NASA_CLIMATE_CACHE_KEY } from "./cache-keys";

// The browser fetches NASA data through our own proxy routes so identical
// field lookups share an edge cache and never trip POWER per-device limits.
export { buildImergUrl, buildMonthlyUrl } from "./nasa-urls";

const CACHE_KEY = NASA_CLIMATE_CACHE_KEY;
const CACHE_TTL_MS = 12 * 60 * 60 * 1000;
/** Bounded like the soil cache: evict the least recently stored cells. */
const CACHE_LIMIT = 24;

export interface NasaOptions {
  isDemo?: boolean | undefined;
  now?: Date | undefined;
  forceRefresh?: boolean | undefined;
  fetchImpl?: typeof fetch | undefined;
}

interface MonthlyRange {
  startYear: number;
  endYear: number;
}

interface ImergRange {
  start: string;
  end: string;
}

interface CacheEntry {
  storedAt: number;
  retrievalDate: string;
  monthlyRaw: PowerMonthlyResponse;
  imergRaw: ImergDailyResponse | null;
  monthlyRange: MonthlyRange;
  imergRange: ImergRange;
}

interface DemoSnapshot {
  metadata: {
    source: string;
    latitude: number;
    longitude: number;
    retrievedAt: string;
    monthlyUrl: string;
    imergUrl: string;
    note: string;
  };
  monthly: PowerMonthlyResponse;
  imerg: ImergDailyResponse;
}

const demoSnapshot = demoSnapshotJson as unknown as DemoSnapshot;

export class NasaRequestError extends Error {
  code: "rate-limit" | "network" | "invalid" | "no-values";
  constructor(code: NasaRequestError["code"], message: string) {
    super(message);
    this.code = code;
  }
}

export function nasaGridCell(centroid: LatLon): { lat: number; lon: number; key: string } {
  // Grouping key only; requests always use the field's actual centroid.
  const latCell = (Math.floor(centroid.lat / 0.5) + 0.5) * 0.5;
  const lonCell = (Math.floor(centroid.lon / 0.625) + 0.5) * 0.625;
  return {
    lat: Number(latCell.toFixed(3)),
    lon: Number(lonCell.toFixed(3)),
    key: `${latCell.toFixed(3)}_${lonCell.toFixed(3)}`,
  };
}

export function imergRequestRange(now: Date = new Date()): ImergRange {
  const latest = splitMonthKey(latestCompleteMonthKey(now));
  if (!latest) throw new Error("Could not calculate a complete month");
  let year = latest.year;
  let month = latest.month;
  const months: { year: number; month: number }[] = [];
  for (let index = 0; index < 3; index += 1) {
    months.unshift({ year, month });
    month -= 1;
    if (month === 0) {
      month = 12;
      year -= 1;
    }
  }
  const first = months[0];
  const last = months[months.length - 1];
  if (!first || !last) throw new Error("No complete months");
  return {
    start: isoDate(first.year, first.month, 1),
    end: isoDate(last.year, last.month, daysInMonth(last.year, last.month)),
  };
}

function cacheCellKey(centroid: LatLon): string {
  return `${nasaGridCell(centroid).key}:${MONTHLY_START_YEAR}`;
}

function readCache(key: string): CacheEntry | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const all = JSON.parse(raw) as Record<string, CacheEntry>;
    return all[key] ?? null;
  } catch {
    return null;
  }
}

function writeCache(key: string, entry: CacheEntry): void {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    const all = raw ? (JSON.parse(raw) as Record<string, CacheEntry>) : {};
    all[key] = entry;
    // Keep the cache bounded: every new 0.5°x0.625° cell carries a full
    // 10-year monthly payload, so an unbounded map would grow forever.
    const keys = Object.keys(all);
    if (keys.length > CACHE_LIMIT) {
      const ordered = keys.sort((a, b) => (all[a]?.storedAt ?? 0) - (all[b]?.storedAt ?? 0));
      for (const stale of ordered.slice(0, keys.length - CACHE_LIMIT)) delete all[stale];
    }
    localStorage.setItem(CACHE_KEY, JSON.stringify(all));
  } catch {
    // Storage may be full or disabled. NASA results still work for this session.
  }
}

function isFresh(entry: CacheEntry, now: Date): boolean {
  return now.getTime() - entry.storedAt < CACHE_TTL_MS;
}

async function fetchJson(url: string, fetchImpl: typeof fetch): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30_000);
  let response: Response;
  try {
    response = await fetchImpl(url, {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
  } catch (error) {
    throw new NasaRequestError(
      "network",
      error instanceof Error ? error.message : "NASA request failed",
    );
  } finally {
    clearTimeout(timer);
  }

  if (response.status === 429) {
    throw new NasaRequestError("rate-limit", "NASA POWER rate limit reached");
  }
  if (!response.ok) {
    throw new NasaRequestError("network", `NASA POWER returned HTTP ${response.status}`);
  }
  try {
    return await response.json();
  } catch {
    throw new NasaRequestError("invalid", "NASA POWER returned invalid JSON");
  }
}

export async function fetchPowerMonthly(
  centroid: LatLon,
  endYear: number,
  fetchImpl: typeof fetch = fetch,
): Promise<PowerMonthlyResponse> {
  const raw = (await fetchJson(
    buildMonthlyUrl(centroid, endYear),
    fetchImpl,
  )) as PowerMonthlyResponse;
  if (!raw.properties?.parameter?.PRECTOTCORR || !raw.properties?.parameter?.T2M) {
    throw new NasaRequestError("invalid", "NASA monthly response is missing expected parameters");
  }
  return raw;
}

export async function fetchImergDaily(
  centroid: LatLon,
  range: ImergRange,
  fetchImpl: typeof fetch = fetch,
): Promise<ImergDailyResponse> {
  const raw = (await fetchJson(buildImergUrl(centroid, range), fetchImpl)) as ImergDailyResponse;
  if (!raw.properties?.parameter?.IMERG_PRECTOT) {
    throw new NasaRequestError("invalid", "NASA IMERG response is missing expected parameters");
  }
  return raw;
}

function buildResult(
  monthlyRaw: PowerMonthlyResponse,
  imergRaw: ImergDailyResponse | null,
  now: Date,
  status: NasaClimate["status"],
  source: NasaClimate["source"],
  retrievalDate: string,
  monthlyRange: MonthlyRange,
  imergRange: ImergRange,
  errorCode?: NasaClimate["errorCode"],
  error?: string,
): NasaClimate {
  const monthly = summarizePowerMonthly(monthlyRaw, now);
  const imergMonths: ImergMonthSummary[] | undefined = imergRaw
    ? aggregateImergMonthly(imergRaw)
    : undefined;
  const imerg = imergRaw ? latestImergSummary(imergRaw) : null;
  const partialError = imergRaw ? errorCode : (errorCode ?? "imerg-unavailable");
  return {
    monthly,
    imerg,
    imergMonths,
    status: monthly ? status : "unavailable",
    source,
    retrievalDate,
    errorCode: monthly ? partialError : (errorCode ?? "no-values"),
    error: error ?? (imergRaw ? undefined : "IMERG rainfall is not available for this request."),
    gridCell: undefined,
    monthlyRequestedRange: {
      start: String(monthlyRange.startYear),
      end: String(monthlyRange.endYear),
    },
    imergRequestedRange: {
      start: imergRange.start,
      end: imergRange.end,
    },
  };
}

const inFlight = new Map<string, Promise<NasaClimate>>();

const MONTH_ABBR = [
  "JAN", "FEB", "MAR", "APR", "MAY", "JUN",
  "JUL", "AUG", "SEP", "OCT", "NOV", "DEC",
] as const;

interface AtlasClimateFile {
  period?: string;
  regions?: Array<{
    name: string;
    iso: string;
    points?: Array<{ lat: number; lon: number }>;
    climatology?: {
      PRECTOTCORR?: Record<string, number>;
      T2M?: Record<string, number>;
    };
  }>;
}

async function loadRegionalClimateFallback(
  centroid: LatLon,
  now: Date,
  fetchImpl: typeof fetch,
): Promise<{ monthlyRaw: PowerMonthlyResponse; startYear: number; endYear: number } | null> {
  try {
    const response = await fetchImpl("/atlas/climate.json", {
      cache: "force-cache",
      headers: { Accept: "application/json" },
    });
    if (!response.ok) return null;
    const data = (await response.json()) as AtlasClimateFile;
    const regions = data.regions ?? [];
    if (!regions.length) return null;

    let best = regions[0]!;
    let bestDist = Infinity;
    for (const region of regions) {
      for (const point of region.points ?? []) {
        const dist = (point.lat - centroid.lat) ** 2 + (point.lon - centroid.lon) ** 2;
        if (dist < bestDist) {
          bestDist = dist;
          best = region;
        }
      }
    }

    const rainMap = best.climatology?.PRECTOTCORR;
    const tempMap = best.climatology?.T2M;
    if (!rainMap || !tempMap) return null;

    const endYear = now.getUTCFullYear();
    const startYear = endYear - 4;
    const prect: Record<string, number> = {};
    const t2m: Record<string, number> = {};
    for (let year = startYear; year <= endYear; year += 1) {
      MONTH_ABBR.forEach((abbr, idx) => {
        const key = `${year}${String(idx + 1).padStart(2, "0")}`;
        const r = rainMap[abbr];
        const t = tempMap[abbr];
        if (typeof r === "number" && Number.isFinite(r)) prect[key] = r;
        if (typeof t === "number" && Number.isFinite(t)) t2m[key] = t;
      });
    }

    return {
      monthlyRaw: { properties: { parameter: { PRECTOTCORR: prect, T2M: t2m } } },
      startYear,
      endYear,
    };
  } catch {
    return null;
  }
}

export async function getNasaClimate(
  centroid: LatLon,
  options: NasaOptions = {},
): Promise<NasaClimate> {
  const now = options.now ?? new Date();
  const fetchImpl = options.fetchImpl ?? fetch;
  const cell = nasaGridCell(centroid);
  const cellKey = cacheCellKey(centroid);
  const monthlyRange: MonthlyRange = {
    startYear: MONTHLY_START_YEAR,
    endYear: now.getFullYear(),
  };
  const imergRange = imergRequestRange(now);

  const cached = readCache(cellKey);
  if (!options.forceRefresh && cached && isFresh(cached, now)) {
    const result = buildResult(
      cached.monthlyRaw,
      cached.imergRaw,
      now,
      "cached",
      "cache",
      cached.retrievalDate,
      cached.monthlyRange,
      cached.imergRange,
    );
    return { ...result, gridCell: `${cell.lat}, ${cell.lon}` };
  }

  const existing = inFlight.get(cellKey);
  if (existing) return existing;

  const task = (async (): Promise<NasaClimate> => {
    try {
      const [monthlyResult, imergResult] = await Promise.allSettled([
        fetchPowerMonthly(centroid, monthlyRange.endYear, fetchImpl),
        fetchImergDaily(centroid, imergRange, fetchImpl),
      ]);

      if (monthlyResult.status === "rejected") throw monthlyResult.reason;
      const monthlyRaw = monthlyResult.value;
      const imergRaw = imergResult.status === "fulfilled" ? imergResult.value : null;
      const summary = summarizePowerMonthly(monthlyRaw, now);
      if (!summary)
        throw new NasaRequestError("no-values", "NASA monthly data has no usable values");

      const nowIso = now.toISOString();
      writeCache(cellKey, {
        storedAt: now.getTime(),
        retrievalDate: nowIso,
        monthlyRaw,
        imergRaw,
        monthlyRange,
        imergRange,
      });

      const result = buildResult(
        monthlyRaw,
        imergRaw,
        now,
        "live",
        "live",
        nowIso,
        monthlyRange,
        imergRange,
        imergRaw ? undefined : "imerg-unavailable",
        imergRaw
          ? undefined
          : imergResult.status === "rejected" && imergResult.reason instanceof Error
            ? imergResult.reason.message
            : "IMERG rainfall is not available for this request.",
      );
      return { ...result, gridCell: `${cell.lat}, ${cell.lon}` };
    } catch (error) {
      const code =
        error instanceof NasaRequestError
          ? error.code
          : error instanceof Error && error.name === "AbortError"
            ? "network"
            : "invalid";
      const stale = readCache(cellKey);

      if (stale) {
        const result = buildResult(
          stale.monthlyRaw,
          stale.imergRaw,
          now,
          "cached",
          "cache",
          stale.retrievalDate,
          stale.monthlyRange,
          stale.imergRange,
          code,
          error instanceof Error ? error.message : "Live NASA refresh failed",
        );
        return { ...result, gridCell: `${cell.lat}, ${cell.lon}` };
      }

      const regionalFallback = await loadRegionalClimateFallback(centroid, now, fetchImpl);
      if (regionalFallback) {
        const result = buildResult(
          regionalFallback.monthlyRaw,
          null,
          now,
          "cached",
          "cache",
          now.toISOString(),
          { startYear: regionalFallback.startYear, endYear: regionalFallback.endYear },
          imergRange,
          undefined,
          "Cached regional ERA5/NASA POWER climatology.",
        );
        return { ...result, errorCode: undefined, gridCell: `${cell.lat}, ${cell.lon}` };
      }

      if (options.isDemo) {
        const result = buildResult(
          demoSnapshot.monthly,
          demoSnapshot.imerg,
          now,
          "cached",
          "demo-snapshot",
          demoSnapshot.metadata.retrievedAt,
          { startYear: 2016, endYear: 2026 },
          imergRequestRange(new Date("2026-11-13T00:00:00Z")),
          undefined,
          "Cached Magway reference snapshot.",
        );
        return { ...result, errorCode: undefined, gridCell: `${cell.lat}, ${cell.lon}` };
      }

      return {
        monthly: null,
        imerg: null,
        status: "unavailable",
        source: "none",
        errorCode: code,
        error: error instanceof Error ? error.message : "NASA data unavailable",
        gridCell: `${cell.lat}, ${cell.lon}`,
        monthlyRequestedRange: {
          start: String(monthlyRange.startYear),
          end: String(monthlyRange.endYear),
        },
        imergRequestedRange: { start: imergRange.start, end: imergRange.end },
      };
    } finally {
      inFlight.delete(cellKey);
    }
  })();

  inFlight.set(cellKey, task);
  return task;
}

export function clearNasaCache(): void {
  try {
    localStorage.removeItem(CACHE_KEY);
  } catch {
    // no-op
  }
}

export function cacheKeyFor(centroid: LatLon): string {
  return cacheCellKey(centroid);
}

export function demoSnapshotMetadata(): DemoSnapshot["metadata"] {
  return demoSnapshot.metadata;
}
