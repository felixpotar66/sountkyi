import type { StyleSpecification } from "maplibre-gl";
import type { AgriCase, FloodCase, MapTheme } from "@/lib/data/types";
import type { MessageKey } from "@/lib/i18n/dictionary";
import { MAP_PALETTE, NATIONAL_BACKDROP_COORDS } from "./config";

/** Map style for case-study AOI maps: map-void background + dimmed national backdrop. AOI/image/draw layers are added imperatively. */
export function buildCaseStyle(theme: MapTheme): StyleSpecification {
  const p = MAP_PALETTE[theme];
  return {
    version: 8,
    name: `SountKyi Case (${theme})`,
    sources: {
      backdrop: {
        type: "image",
        url: "/data/national/national-backdrop.webp",
        coordinates: NATIONAL_BACKDROP_COORDS,
      },
    },
    layers: [
      { id: "bg", type: "background", paint: { "background-color": p.bg } },
      {
        id: "backdrop",
        type: "raster",
        source: "backdrop",
        paint: {
          "raster-opacity": theme === "dark" ? 0.34 : 0.42,
          "raster-saturation": theme === "dark" ? -0.35 : -0.1,
          "raster-contrast": -0.08,
          "raster-fade-duration": 0,
        },
      },
    ],
  };
}

/** Bottom → top order of case overlay layers. */
export const CASE_LAYER_ORDER: Record<string, string[]> = {
  "bago-flood-yagi-2024": ["s2-post", "s1-pre", "s1-post", "cropland", "permanent-water", "flood-prob", "flood-mask", "exposure-mask"],
  "magway-vegetation-2026": ["s2-mar", "s2-nov", "ndvi-base-mar", "ndvi-mar", "ndvi-nov", "anomaly-mar", "anomaly-nov"],
};

/** Classified / mask layers use nearest-neighbour resampling to stay crisp. */
export const CASE_NEAREST_LAYERS = new Set([
  "flood-mask",
  "exposure-mask",
  "cropland",
  "permanent-water",
  "flood-prob",
  "ndvi-base-mar",
  "ndvi-mar",
  "ndvi-nov",
  "anomaly-mar",
  "anomaly-nov",
]);

export const SWIPE_CONFIG: Record<string, { before: string[]; after: string[] }> = {
  "bago-flood-yagi-2024": { before: ["s1-pre"], after: ["s1-post", "flood-mask", "exposure-mask"] },
  "magway-vegetation-2026": { before: ["s2-mar", "anomaly-mar"], after: ["s2-nov", "anomaly-nov"] },
};

export interface TimeStop {
  key: string;
  labelKey: MessageKey;
  layersOn: string[];
  layersOff: string[];
}

export const TIME_STOPS: Record<string, TimeStop[]> = {
  "bago-flood-yagi-2024": [
    { key: "pre", labelKey: "explore.stop.pre", layersOn: ["s1-pre"], layersOff: ["s1-post", "s2-post", "flood-mask", "exposure-mask", "flood-prob"] },
    { key: "post", labelKey: "explore.stop.post", layersOn: ["s1-post", "flood-mask", "exposure-mask"], layersOff: ["s1-pre", "s2-post", "flood-prob"] },
    { key: "optical", labelKey: "explore.stop.optical", layersOn: ["s2-post", "flood-mask", "exposure-mask"], layersOff: ["s1-pre", "s1-post", "flood-prob"] },
  ],
  "magway-vegetation-2026": [
    { key: "mar", labelKey: "explore.stop.mar", layersOn: ["s2-mar", "anomaly-mar"], layersOff: ["s2-nov", "anomaly-nov", "ndvi-mar", "ndvi-nov", "ndvi-base-mar"] },
    { key: "nov", labelKey: "explore.stop.nov", layersOn: ["s2-nov", "anomaly-nov"], layersOff: ["s2-mar", "anomaly-mar", "ndvi-mar", "ndvi-nov", "ndvi-base-mar"] },
  ],
};

export const DEFAULT_STOP: Record<string, string> = {
  "bago-flood-yagi-2024": "post",
  "magway-vegetation-2026": "mar",
};

export const DEFAULT_SELECTED_LAYER: Record<string, string> = {
  "bago-flood-yagi-2024": "flood-mask",
  "magway-vegetation-2026": "anomaly-mar",
};

export const CASE_PLACES: Record<string, { name: string; name_my?: string; coord: [number, number] }[]> = {
  "bago-flood-yagi-2024": [
    { name: "Taungoo", name_my: "တောင်ငူ", coord: [96.4341, 18.9429] },
    { name: "Oktwin", name_my: "အုတ်တွင်း", coord: [96.43, 18.83] },
  ],
  "magway-vegetation-2026": [
    { name: "Magway", name_my: "မကွေး", coord: [94.932, 20.152] },
    { name: "Minbu", name_my: "မင်းဘူး", coord: [94.874, 20.181] },
    { name: "Yenangyaung", name_my: "ရေနံချောင်း", coord: [94.872, 20.463] },
  ],
};

export const LAYER_LEGEND_KEYS: Record<string, { color: string; labelKey: MessageKey }> = {
  "flood-mask": { color: "#38BDF8", labelKey: "legend.flood" },
  "exposure-mask": { color: "#F59E0B", labelKey: "legend.exposure" },
  cropland: { color: "#2D9D78", labelKey: "legend.cropland" },
  "permanent-water": { color: "#2563EB", labelKey: "legend.permanent" },
  "flood-prob": { color: "#60A5FA", labelKey: "legend.probability" },
};

export interface LayerStateMap {
  [id: string]: { visible: boolean; opacity: number };
}

/** Default visibility/opacity for a case, then apply the default (or given) time stop. */
export function initialLayerState(caseData: FloodCase | AgriCase, stopKey?: string): LayerStateMap {
  const state: LayerStateMap = {};
  for (const l of caseData.layers) state[l.id] = { visible: l.visible_default, opacity: l.opacity };
  const key = stopKey ?? DEFAULT_STOP[caseData.id];
  return applyStopToState(state, caseData, key);
}

export function applyStopToState(state: LayerStateMap, caseData: FloodCase | AgriCase, stopKey: string): LayerStateMap {
  const stop = TIME_STOPS[caseData.id]?.find((s) => s.key === stopKey);
  if (!stop) return state;
  const next: LayerStateMap = { ...state };
  for (const id of stop.layersOn) if (next[id]) next[id] = { ...next[id], visible: true };
  for (const id of stop.layersOff) if (next[id]) next[id] = { ...next[id], visible: false };
  return next;
}
