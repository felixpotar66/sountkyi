import type { StyleSpecification } from "maplibre-gl";
import type { MapTheme } from "@/lib/data/types";

/** National backdrop bounds written by scripts/data/fetch_national_backdrop.py (must match national-backdrop.json). */
export const NATIONAL_BACKDROP_BOUNDS: [number, number, number, number] = [92.0, 9.3, 103.0, 28.8];
export const NATIONAL_BACKDROP_COORDS: [[number, number], [number, number], [number, number], [number, number]] = [
  [92.0, 28.8],
  [103.0, 28.8],
  [103.0, 9.3],
  [92.0, 9.3],
];
export const MYANMAR_FIT_BOUNDS: [[number, number], [number, number]] = [
  [92.1, 9.7],
  [101.3, 28.6],
];

export interface MapPalette {
  bg: string;
  land: string;
  landOpacity: number;
  regionLine: string;
  regionLineOpacity: number;
  districtLine: string;
  districtLineOpacity: number;
  outline: string;
  backdropOpacity: number;
  selectedFill: string;
  selectedLine: string;
  caseFlood: string;
  caseAgri: string;
}

export const MAP_PALETTE: Record<MapTheme, MapPalette> = {
  dark: {
    bg: "#101918",
    land: "#111820",
    landOpacity: 0.18,
    regionLine: "#8ea3bd",
    regionLineOpacity: 0.62,
    districtLine: "#64748b",
    districtLineOpacity: 0.32,
    outline: "#dbe5f0",
    backdropOpacity: 0.85,
    selectedFill: "#6bc8ef",
    selectedLine: "#f5fcff",
    caseFlood: "#4fc5ff",
    caseAgri: "#b7ea75",
  },
  light: {
    bg: "#dce5ee",
    land: "#f4f7fa",
    landOpacity: 0.22,
    regionLine: "#41556c",
    regionLineOpacity: 0.7,
    districtLine: "#7a8ea4",
    districtLineOpacity: 0.42,
    outline: "#1f2f42",
    backdropOpacity: 0.92,
    selectedFill: "#2563eb",
    selectedLine: "#1d4ed8",
    caseFlood: "#0284c7",
    caseAgri: "#1f7a5c",
  },
};

/** Base national style: real VIIRS backdrop + geoBoundaries polygons. No external tiles, labels are HTML markers. */
export function buildNationalStyle(theme: MapTheme): StyleSpecification {
  const p = MAP_PALETTE[theme];
  return {
    version: 8,
    name: `SountKyi National (${theme})`,
    sources: {
      backdrop: {
        type: "image",
        url: "/data/national/national-backdrop.webp",
        coordinates: NATIONAL_BACKDROP_COORDS,
      },
      regions: { type: "geojson", data: "/data/national/myanmar-regions.geojson" },
      districts: { type: "geojson", data: "/data/national/myanmar-districts.geojson" },
      outline: { type: "geojson", data: "/data/national/myanmar-outline.geojson" },
    },
    layers: [
      { id: "bg", type: "background", paint: { "background-color": p.bg } },
      {
        id: "backdrop",
        type: "raster",
        source: "backdrop",
        paint: { "raster-opacity": p.backdropOpacity, "raster-fade-duration": 0 },
      },
      {
        id: "regions-fill",
        type: "fill",
        source: "regions",
        paint: { "fill-color": p.land, "fill-opacity": p.landOpacity },
      },
      {
        id: "districts-line",
        type: "line",
        source: "districts",
        minzoom: 6.2,
        layout: { "line-join": "round", "line-cap": "round" },
        paint: { "line-color": p.districtLine, "line-opacity": p.districtLineOpacity, "line-width": ["interpolate", ["linear"], ["zoom"], 6.2, 0.4, 9, 1.0] },
      },
      {
        id: "regions-line",
        type: "line",
        source: "regions",
        layout: { "line-join": "round", "line-cap": "round" },
        paint: { "line-color": p.regionLine, "line-opacity": p.regionLineOpacity, "line-width": ["interpolate", ["linear"], ["zoom"], 4.5, 0.9, 8, 1.8] },
      },
      {
        id: "outline-line",
        type: "line",
        source: "outline",
        layout: { "line-join": "round", "line-cap": "round" },
        paint: { "line-color": p.outline, "line-opacity": 0.85, "line-width": ["interpolate", ["linear"], ["zoom"], 4.5, 1.2, 8, 2.2] },
      },
    ],
  };
}

/** Shared empty GeoJSON FeatureCollections used for dynamic highlight sources. */
export const EMPTY_FC = { type: "FeatureCollection" as const, features: [] };
