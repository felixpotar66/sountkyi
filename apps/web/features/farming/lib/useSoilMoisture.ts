import { useEffect, useState } from "react";
import { analyzeSoil, parseSoil } from "./soil-moisture";
import { buildSoilUrl } from "./nasa-urls";
import { SOIL_CACHE_KEY } from "./cache-keys";
import type { LatLon } from "../types";

export type SoilState =
  | { status: "loading" }
  | { status: "error" }
  | {
      status: "ok";
      a: ReturnType<typeof analyzeSoil>;
      checkedAt: string;
      source?: "live" | "regional-cache";
      regionName?: string;
    };

const CACHE_KEY = SOIL_CACHE_KEY;
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const CACHE_LIMIT = 24;
const inFlight = new Map<string, Promise<SoilState>>();

interface CacheEntry {
  storedAt: number;
  state: SoilState;
}

/** Bounded, persistent cache: a reload shouldn't re-hit NASA POWER for the same field. */
function readCache(url: string): SoilState | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const all = JSON.parse(raw) as Record<string, CacheEntry>;
    const entry = all[url];
    if (!entry || entry.state.status !== "ok") return null;
    if (Date.now() - entry.storedAt > CACHE_TTL_MS) return null;
    return entry.state;
  } catch {
    return null;
  }
}

function writeCache(url: string, state: SoilState): void {
  if (state.status !== "ok") return;
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    const all = raw ? (JSON.parse(raw) as Record<string, CacheEntry>) : {};
    all[url] = { storedAt: Date.now(), state };
    const keys = Object.keys(all);
    if (keys.length > CACHE_LIMIT) {
      for (const key of keys.slice(0, keys.length - CACHE_LIMIT)) delete all[key];
    }
    localStorage.setItem(CACHE_KEY, JSON.stringify(all));
  } catch {
    // Storage may be full or disabled; the session still works.
  }
}

const MONTH_ABBR = [
  "JAN", "FEB", "MAR", "APR", "MAY", "JUN",
  "JUL", "AUG", "SEP", "OCT", "NOV", "DEC",
] as const;

interface AtlasClimateSoilFile {
  regions?: Array<{
    name: string;
    points?: Array<{ lat: number; lon: number }>;
    climatology?: {
      GWETTOP?: Record<string, number>;
      GWETROOT?: Record<string, number>;
      PRECTOTCORR?: Record<string, number>;
      T2M?: Record<string, number>;
    };
  }>;
}

async function loadRegionalSoilFallback(lat: number, lon: number): Promise<SoilState | null> {
  try {
    const response = await fetch("/atlas/climate.json", {
      cache: "force-cache",
      headers: { Accept: "application/json" },
    });
    if (!response.ok) return null;
    const data = (await response.json()) as AtlasClimateSoilFile;
    const regions = data.regions ?? [];
    if (!regions.length) return null;

    let best = regions[0]!;
    let bestDist = Infinity;
    for (const region of regions) {
      for (const point of region.points ?? []) {
        const dist = (point.lat - lat) ** 2 + (point.lon - lon) ** 2;
        if (dist < bestDist) {
          bestDist = dist;
          best = region;
        }
      }
    }

    const now = new Date();
    const abbr = MONTH_ABBR[now.getUTCMonth()] ?? "JAN";
    const top = best.climatology?.GWETTOP?.[abbr];
    const root = best.climatology?.GWETROOT?.[abbr];
    const rain = best.climatology?.PRECTOTCORR?.[abbr];
    const temp = best.climatology?.T2M?.[abbr];
    if (typeof top !== "number" || typeof root !== "number") return null;

    const topMap: Record<string, number> = {};
    const rootMap: Record<string, number> = {};
    const rainMap: Record<string, number> = {};
    const tempMap: Record<string, number> = {};
    for (let offset = 14; offset >= 1; offset -= 1) {
      const d = new Date(now);
      d.setUTCDate(d.getUTCDate() - offset);
      const key = d.toISOString().slice(0, 10).replace(/-/g, "");
      topMap[key] = top;
      rootMap[key] = root;
      if (typeof rain === "number") rainMap[key] = rain;
      if (typeof temp === "number") tempMap[key] = temp;
    }

    const a = analyzeSoil(
      parseSoil({
        properties: {
          parameter: {
            GWETTOP: topMap,
            GWETROOT: rootMap,
            PRECTOTCORR: rainMap,
            T2M: tempMap,
          },
        },
      }),
      now,
    );
    if (!a.latest) return null;
    return {
      status: "ok",
      a,
      checkedAt: now.toISOString(),
      source: "regional-cache",
      regionName: best.name,
    };
  } catch {
    return null;
  }
}

function requestSoil(url: string, lat: number, lon: number, force: boolean): Promise<SoilState> {
  const cached = force ? null : readCache(url);
  if (cached) return Promise.resolve(cached);

  const existing = inFlight.get(url);
  if (existing) return existing;

  const task = fetch(url, { signal: AbortSignal.timeout(25000) })
    .then(async (response): Promise<SoilState> => {
      if (!response.ok) throw new Error("NASA unavailable");
      const a = analyzeSoil(parseSoil(await response.json()));
      if (!a.latest) throw new Error("No valid soil readings");
      const state: SoilState = {
        status: "ok",
        a,
        checkedAt: new Date().toISOString(),
        source: "live",
      };
      writeCache(url, state);
      return state;
    })
    .catch(async (): Promise<SoilState> => {
      const fallback = await loadRegionalSoilFallback(lat, lon);
      return fallback ?? { status: "error" };
    })
    .finally(() => {
      inFlight.delete(url);
    });

  inFlight.set(url, task);
  return task;
}

export function useSoilMoisture(centroid: LatLon | undefined) {
  const [state, setState] = useState<SoilState>({ status: "loading" });
  const [token, setToken] = useState(0);

  const lat = centroid?.lat;
  const lon = centroid?.lon;

  useEffect(() => {
    let cancelled = false;
    setState({ status: "loading" });
    // Mirrors useNasaClimate: farm-gated pages can render before hydration
    // completes, so an absent centroid simply stays idle.
    if (lat !== undefined && lon !== undefined) {
      const url = buildSoilUrl(lat, lon);
      void requestSoil(url, lat, lon, token > 0).then((result) => {
        if (!cancelled) setState(result);
      });
    }
    return () => {
      cancelled = true;
    };
  }, [lat, lon, token]);

  return { state, refresh: () => setToken((value) => value + 1) };
}
