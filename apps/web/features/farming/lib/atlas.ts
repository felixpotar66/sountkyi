import type { NationalPredictions } from "@/lib/data/types";
import { atlasCode, type DistrictShapes } from "@/lib/data/places";
import type { Language } from "../types";

/**
 * Myanmar ADM1 atlas data, adapted from the standalone immersive prototype.
 * The two JSON files are served from /public/atlas and are fetched on the
 * client only (see AtlasScene / ExplorePage). No Vite-only env access here.
 */

export const MONTHS = [
  "ANN",
  "JAN",
  "FEB",
  "MAR",
  "APR",
  "MAY",
  "JUN",
  "JUL",
  "AUG",
  "SEP",
  "OCT",
  "NOV",
  "DEC",
] as const;

export type AtlasLayer = "PRECTOTCORR" | "T2M" | "GWETROOT";

export const ATLAS_LAYERS: AtlasLayer[] = ["PRECTOTCORR", "T2M", "GWETROOT"];

export interface RegionFeature {
  type: "Feature";
  properties: {
    shapeName: string;
    shapeISO: string;
    shapeID?: string;
    shapeGroup?: string;
    shapeType?: string;
  };
  geometry: {
    type: "Polygon" | "MultiPolygon";
    coordinates: number[][][] | number[][][][];
  };
}

export interface RegionClimate {
  name: string;
  iso: string;
  points: { lat: number; lon: number }[];
  climatology: Record<AtlasLayer, Record<string, number>>;
}

export interface AtlasDataset {
  regions: RegionClimate[];
  features: RegionFeature[];
  period: string;
  fetched: string;
  attribution: string;
}

export const REGION_NAMES: Record<string, [string, string]> = {
  "MM-01": ["Sagaing", "စစ်ကိုင်း"],
  "MM-02": ["Bago", "ပဲခူး"],
  "MM-03": ["Magway", "မကွေး"],
  "MM-04": ["Mandalay", "မန္တလေး"],
  "MM-05": ["Tanintharyi", "တနင်္သာရီ"],
  "MM-06": ["Yangon", "ရန်ကုန်"],
  "MM-07": ["Ayeyarwady", "ဧရာဝတီ"],
  "MM-11": ["Kachin", "ကချင်"],
  "MM-12": ["Kayah", "ကယား"],
  "MM-13": ["Kayin", "ကရင်"],
  "MM-14": ["Chin", "ချင်း"],
  "MM-15": ["Mon", "မွန်"],
  "MM-16": ["Rakhine", "ရခိုင်"],
  "MM-17": ["Shan", "ရှမ်း"],
  "MM-18": ["Nay Pyi Taw", "နေပြည်တော်"],
};

export function regionLabel(iso: string, language: Language): string {
  const entry = REGION_NAMES[iso];
  if (!entry) return language === "my" ? "မြန်မာ" : "Myanmar";
  return language === "my" ? entry[1] : entry[0];
}

export function atlasValue(
  region: RegionClimate | undefined,
  layer: AtlasLayer,
  month: number,
): number | null {
  if (!region) return null;
  const key = MONTHS[month];
  if (!key) return null;
  const value = region.climatology[layer]?.[key];
  return typeof value === "number" && Number.isFinite(value) && value > -900 ? value : null;
}

/** Equirectangular-ish projection onto the flat XZ scene plane. */
export function projectAtlas(coords: number[]): [number, number] {
  const lon = coords[0] ?? 96;
  const lat = coords[1] ?? 21;
  return [(lon - 96) * Math.cos((21 * Math.PI) / 180) * 1.2, -(lat - 21) * 1.2];
}

/** Cheap point decimation so 11,900+ coordinate pairs do not become 11,900 triangles. */
export function simplifyRing(ring: number[][], minDistance: number): number[][] {
  const point = (p: number[] | undefined): [number, number] => [p?.[0] ?? 0, p?.[1] ?? 0];
  if (ring.length <= 4) return ring.map(point);
  const first = point(ring[0]);
  const last = point(ring[ring.length - 1]);
  const result: number[][] = [first];
  let [lastX, lastY] = first;
  for (let i = 1; i < ring.length - 1; i += 1) {
    const [x, y] = point(ring[i]);
    if (Math.hypot(x - lastX, y - lastY) >= minDistance) {
      result.push([x, y]);
      lastX = x;
      lastY = y;
    }
  }
  result.push(last);
  return result;
}

function ringArea(ring: number[][]): number {
  let sum = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const a = ring[i];
    const b = ring[j];
    if (!a || !b) continue;
    sum += (b[0] ?? 0) * (a[1] ?? 0) - (a[0] ?? 0) * (b[1] ?? 0);
  }
  return Math.abs(sum) / 2;
}

/**
 * Normalize Polygon / MultiPolygon into a list of polygons (each a list of
 * rings). Optional decimation drops tiny islands that slow down extrusion.
 */
export function regionPolygons(feature: RegionFeature, minDistance = 0): number[][][][] {
  const raw: number[][][][] =
    feature.geometry.type === "MultiPolygon"
      ? (feature.geometry.coordinates as number[][][][])
      : [feature.geometry.coordinates as number[][][]];
  if (minDistance <= 0) return raw;
  return raw
    .map((polygon) => polygon.map((ring) => simplifyRing(ring, minDistance)))
    .filter((polygon) => {
      const outer = polygon[0];
      return outer !== undefined && outer.length >= 4 && ringArea(outer) >= 0.002;
    });
}

// /atlas/regions.json is ~300 KB. Cache the parsed dataset for the session so
// revisiting /explore (or retrying a region) doesn't re-download and re-parse it.
let atlasDataset: AtlasDataset | null = null;

/** Drop the session cache (used by tests and by an explicit atlas retry). */
export function clearAtlasCache(): void {
  atlasDataset = null;
}

export async function loadAtlas(signal?: AbortSignal): Promise<AtlasDataset> {
  if (atlasDataset) return atlasDataset;

  const [geo, climate] = await Promise.all(
    ["regions", "climate"].map(async (name): Promise<unknown> => {
      const init: RequestInit = { cache: "force-cache" };
      if (signal) init.signal = signal;
      const response = await fetch(`/atlas/${name}.json`, init);
      if (!response.ok) throw new Error("Atlas data unavailable");
      return response.json() as Promise<unknown>;
    }),
  );

  const geoRecord = geo as { features?: unknown } | null;
  const climateRecord = climate as {
    regions?: unknown;
    period?: unknown;
    fetched?: unknown;
    attribution?: unknown;
  } | null;
  const features = geoRecord?.features;
  const regions = climateRecord?.regions;
  if (!Array.isArray(features) || !Array.isArray(regions)) {
    throw new Error("Invalid atlas coverage");
  }
  if (!features.length || !regions.length) {
    throw new Error("Invalid atlas coverage");
  }

  // The ADM1 source includes the Union Territory in Mandalay. Draw both
  // from the same ADM2 edges so they are independently selectable.
  const [res, predictionResponse] = await Promise.all([
    fetch("/data/national/myanmar-districts.geojson", { signal }),
    fetch("/data/national/predictions.json", { signal }),
  ]);
  if (!res.ok || !predictionResponse.ok) throw new Error("District boundaries unavailable");
  const shapes: DistrictShapes = await res.json();
  const predictions: NationalPredictions = await predictionResponse.json();
  const codes = new Map(predictions.districts.map((d) => [d.id, atlasCode(d)]));
  const overlays = (["MM-04", "MM-18"] as const).map(
    (iso): RegionFeature => ({
      type: "Feature",
      properties: { shapeISO: iso, shapeName: regionLabel(iso, "en") },
      geometry: {
        type: "MultiPolygon",
        coordinates: shapes.features
          .filter((f) => codes.get(f.properties.id) === iso)
          .flatMap(({ geometry: g }) => (g.type === "Polygon" ? [g.coordinates] : g.coordinates)),
      },
    }),
  );
  atlasDataset = {
    features: [
      ...(features as RegionFeature[]).filter((f) => f.properties.shapeISO !== "MM-04"),
      ...overlays,
    ],
    regions: regions as RegionClimate[],
    period: typeof climateRecord?.period === "string" ? climateRecord.period : "",
    fetched: typeof climateRecord?.fetched === "string" ? climateRecord.fetched : "",
    attribution: typeof climateRecord?.attribution === "string" ? climateRecord.attribution : "",
  };
  return atlasDataset;
}
