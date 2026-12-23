/**
 * Pure NASA POWER URL construction shared by the client adapters and the
 * server proxy routes. No browser APIs here so server code can import it.
 */
import type { LatLon } from "../types";

export const POWER_API_ROOT = "https://power.larc.nasa.gov/api";
/** Browser-facing origin: the server proxy adds shared edge caching. */
export const NASA_PROXY_ROOT = "/api/nasa";
export const MONTHLY_START_YEAR = 2016;

export interface ImergRange {
  start: string;
  end: string;
}

const ymd = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, "");

export function buildPowerMonthlyUrl(centroid: LatLon, endYear: number): string {
  const params = new URLSearchParams({
    parameters: "T2M,PRECTOTCORR",
    community: "AG",
    longitude: String(centroid.lon),
    latitude: String(centroid.lat),
    start: String(MONTHLY_START_YEAR),
    end: String(endYear),
    format: "JSON",
  });
  return `${POWER_API_ROOT}/temporal/monthly/point?${params.toString()}`;
}

export function buildPowerImergUrl(centroid: LatLon, range: ImergRange): string {
  const params = new URLSearchParams({
    parameters: "IMERG_PRECTOT",
    community: "AG",
    longitude: String(centroid.lon),
    latitude: String(centroid.lat),
    start: range.start,
    end: range.end,
    format: "JSON",
    "time-standard": "UTC",
  });
  return `${POWER_API_ROOT}/temporal/daily/point?${params.toString()}`;
}

/** Last 30 complete days ending yesterday (soil wetness, GEOS-IT model). */
export function buildPowerSoilUrl(lat: number, lon: number, today = new Date()): string {
  const end = new Date(today);
  end.setUTCDate(end.getUTCDate() - 1);
  const start = new Date(today);
  start.setUTCDate(start.getUTCDate() - 30);
  const params = new URLSearchParams({
    parameters: "GWETTOP,GWETROOT,PRECTOTCORR,T2M",
    community: "AG",
    latitude: lat.toFixed(4),
    longitude: lon.toFixed(4),
    start: ymd(start),
    end: ymd(end),
    format: "JSON",
  });
  return `${POWER_API_ROOT}/temporal/daily/point?${params.toString()}`;
}

/**
 * Client-facing proxy URLs. The browser calls our own origin; the route
 * validates the coordinates, adds the POWER parameter set server-side, and
 * responds with a shared edge cache so identical field lookups across devices
 * hit NASA once.
 */
export function buildMonthlyUrl(centroid: LatLon, endYear: number): string {
  const params = new URLSearchParams({
    latitude: String(centroid.lat),
    longitude: String(centroid.lon),
    end: String(endYear),
  });
  return `${NASA_PROXY_ROOT}/monthly?${params.toString()}`;
}

export function buildImergUrl(centroid: LatLon, range: ImergRange): string {
  const params = new URLSearchParams({
    latitude: String(centroid.lat),
    longitude: String(centroid.lon),
    start: range.start,
    end: range.end,
  });
  return `${NASA_PROXY_ROOT}/imerg?${params.toString()}`;
}

export function buildSoilUrl(lat: number, lon: number): string {
  const params = new URLSearchParams({
    latitude: lat.toFixed(4),
    longitude: lon.toFixed(4),
  });
  return `${NASA_PROXY_ROOT}/soil?${params.toString()}`;
}

/** Route-level validation helper: bounded lat/lon or null. */
export function readBoundedCoordinate(
  searchParams: URLSearchParams,
  key: "lat" | "lon",
): number | null {
  const value = Number(searchParams.get(key));
  if (!Number.isFinite(value)) return null;
  if (key === "lat" && (value < -90 || value > 90)) return null;
  if (key === "lon" && (value < -180 || value > 180)) return null;
  return value;
}
