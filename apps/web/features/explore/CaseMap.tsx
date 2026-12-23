"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { GeoJSONSource, Map as MlMap, MapMouseEvent } from "maplibre-gl";
import type { Feature, FeatureCollection, LineString, Polygon } from "geojson";
import {
  Download,
  Hand,
  Maximize2,
  MoveHorizontal,
  Pentagon,
  Ruler,
  Square,
  Trash2,
  X,
} from "lucide-react";
import { IconButton } from "@/components/ui/IconButton";
import { Tip } from "@/components/ui/Tooltip";
import { useLocale, useT } from "@/lib/i18n";
import { useUI } from "@/stores/ui";
import { cn } from "@/lib/utils";
import { dedupePoints, haversineKm, lineLengthKm, polygonAreaKm2, type LngLat } from "@/lib/geo";
import {
  CASE_LAYER_ORDER,
  CASE_NEAREST_LAYERS,
  CASE_PLACES,
  LAYER_LEGEND_KEYS,
  SWIPE_CONFIG,
  buildCaseStyle,
} from "@/lib/map/caseStyle";
import { MAP_PALETTE } from "@/lib/map/config";
import type { AgriCase, FloodCase, LayerDef, MapTheme } from "@/lib/data/types";

type MlModule = typeof import("maplibre-gl");

export interface LayerState {
  visible: boolean;
  opacity: number;
}

export type ExploreTool = "pan" | "aoi" | "distance" | "area";

interface DrawResult {
  kind: "aoi" | "distance" | "area";
  area_km2?: number;
  km?: number;
  vertices: LngLat[];
}

export interface CaseMapProps {
  caseData: FloodCase | AgriCase;
  theme: MapTheme;
  layers: LayerDef[];
  layerState: Record<string, LayerState>;
  basemap: "satellite" | "plain";
  swipe: boolean;
  fitRequest?: { bounds: [number, number, number, number]; nonce: number } | null;
  showToolbar?: boolean;
  showLegend?: boolean;
  showCoords?: boolean;
}

interface MarkerHandle {
  marker: { remove: () => void; getLngLat?: () => { lng: number; lat: number }; setLngLat?: (ll: LngLat) => void };
  el?: HTMLElement;
}

const EMPTY_FC: FeatureCollection = { type: "FeatureCollection", features: [] };

function boundsCoords(b: [number, number, number, number]): [[number, number], [number, number], [number, number], [number, number]] {
  return [
    [b[0], b[3]],
    [b[2], b[3]],
    [b[2], b[1]],
    [b[0], b[1]],
  ];
}

function aoiFeature(bbox: [number, number, number, number]): Feature<Polygon> {
  const [w, s, e, n] = bbox;
  return {
    type: "Feature",
    properties: { kind: "case_aoi" },
    geometry: {
      type: "Polygon",
      coordinates: [
        [
          [w, s],
          [e, s],
          [e, n],
          [w, n],
          [w, s],
        ],
      ],
    },
  };
}

function fmtKm(n: number): string {
  return n >= 100 ? n.toFixed(0) : n >= 10 ? n.toFixed(1) : n.toFixed(2);
}

export function CaseMap({ caseData, theme, layers, layerState, basemap, swipe, fitRequest, showToolbar = true, showLegend = true, showCoords = true }: CaseMapProps) {
  const t = useT();
  const locale = useLocale();
  const pushToast = useUI((s) => s.pushToast);

  const wrapRef = useRef<HTMLDivElement>(null);
  const mapARef = useRef<HTMLDivElement>(null);
  const mapBRef = useRef<HTMLDivElement>(null);
  const mapA = useRef<MlMap | null>(null);
  const mapB = useRef<MlMap | null>(null);
  const mlRef = useRef<MlModule | null>(null);
  const appliedThemeRef = useRef<MapTheme>(theme);
  const [ready, setReady] = useState(false);
  const [mapBReady, setMapBReady] = useState(false);

  const [tool, setTool] = useState<ExploreTool>("pan");
  const [points, setPoints] = useState<LngLat[]>([]);
  const [result, setResult] = useState<DrawResult | null>(null);
  const [cursor, setCursor] = useState<LngLat | null>(null);
  const [zoom, setZoom] = useState<number | null>(null);
  const [split, setSplit] = useState(50);

  const ctx = useRef({ caseData, layers, layerState, basemap, swipe, theme, caseId: caseData.id });
  ctx.current = { caseData, layers, layerState, basemap, swipe, theme, caseId: caseData.id };
  const pointsRef = useRef(points);
  pointsRef.current = points;
  const resultRef = useRef(result);
  resultRef.current = result;
  const toolRef = useRef(tool);
  toolRef.current = tool;

  const placesARef = useRef<MarkerHandle[]>([]);
  const placesBRef = useRef<MarkerHandle[]>([]);
  const vertexMarkersRef = useRef<MarkerHandle[]>([]);
  const measureMarkerRef = useRef<MarkerHandle | null>(null);

  // -------------------------------------------------------------------------
  // Layer plumbing
  // -------------------------------------------------------------------------
  const addCaseLayers = useCallback((map: MlMap, mode: "A" | "B") => {
    const { caseData: cd, basemap: bm, theme: th } = ctx.current;
    const palette = MAP_PALETTE[th];

    try {
      if (map.getLayer("backdrop")) {
        map.setLayoutProperty("backdrop", "visibility", mode === "A" && bm === "plain" ? "none" : "visible");
      }
      if (!map.getSource("aoi-outline")) {
        map.addSource("aoi-outline", { type: "geojson", data: { type: "FeatureCollection", features: [aoiFeature(cd.aoi.bbox)] } as never });
      }
      if (!map.getLayer("aoi-outline-line")) {
        map.addLayer({
          id: "aoi-outline-line",
          type: "line",
          source: "aoi-outline",
          paint: {
            "line-color": th === "dark" ? "#dbe5f0" : "#1f2f42",
            "line-width": 1.2,
            "line-dasharray": [3, 2.5],
            "line-opacity": 0.8,
          },
        });
      }
      if (mode === "A") {
        if (!map.getSource("sk-draw-poly")) map.addSource("sk-draw-poly", { type: "geojson", data: EMPTY_FC as never });
        if (!map.getSource("sk-draw-line")) map.addSource("sk-draw-line", { type: "geojson", data: EMPTY_FC as never });
        if (!map.getLayer("sk-draw-poly-fill")) {
          map.addLayer({ id: "sk-draw-poly-fill", type: "fill", source: "sk-draw-poly", paint: { "fill-color": palette.selectedFill, "fill-opacity": 0.16 } });
        }
        if (!map.getLayer("sk-draw-poly-line")) {
          map.addLayer({ id: "sk-draw-poly-line", type: "line", source: "sk-draw-poly", paint: { "line-color": palette.selectedLine, "line-width": 2 } });
        }
        if (!map.getLayer("sk-draw-line-line")) {
          map.addLayer({
            id: "sk-draw-line-line",
            type: "line",
            source: "sk-draw-line",
            paint: { "line-color": palette.selectedLine, "line-width": 2, "line-dasharray": [2, 1.4] },
          });
        }
        try {
          map.moveLayer("sk-draw-poly-fill");
          map.moveLayer("sk-draw-poly-line");
          map.moveLayer("sk-draw-line-line");
        } catch {
          /* noop */
        }
      }
    } catch {
      /* style mid-swap: next style.load re-applies */
    }
  }, []);

  const applyVisibility = useCallback((map: MlMap, mode: "A" | "B") => {
    const { caseData: cd, layers: defs, layerState: ls, swipe: sw } = ctx.current;
    const swipeCfg = SWIPE_CONFIG[cd.id];
    // Insert on first use in reverse stacking order, below outlines and drawings.
    // Hidden layers keep their source so toggling back avoids another decode.
    const order = CASE_LAYER_ORDER[cd.id] ?? defs.map(d => d.id);
    const defMap = new Map(defs.map(d => [d.id, d]));
    if (!map.getLayer("aoi-outline-line")) return;
    let before = "aoi-outline-line";
    for (const id of [...order].reverse()) {
      const def = defMap.get(id);
      if (!def) continue;
      let visible = false;
      let opacity = def.opacity;
      if (sw && swipeCfg) {
        visible = (mode === "A" ? swipeCfg.before : swipeCfg.after).includes(def.id);
        opacity = def.opacity;
      } else if (mode === "A") {
        const st = ls[def.id];
        visible = st ? st.visible : def.visible_default;
        opacity = st ? st.opacity : def.opacity;
      }
      try {
        if (!map.getLayer(id)) {
          if (!visible) continue;
          const source = `img-${id}`;
          if (!map.getSource(source)) {
            map.addSource(source, { type: "image", url: def.src, coordinates: boundsCoords(def.bounds) });
          }
          map.addLayer({ id, type: "raster", source, paint: {
            "raster-opacity": opacity,
            "raster-fade-duration": 0,
            "raster-resampling": CASE_NEAREST_LAYERS.has(id) ? "nearest" : "linear",
          }}, before);
        } else {
          const next = visible ? "visible" : "none";
          if (map.getLayoutProperty(id, "visibility") !== next) map.setLayoutProperty(id, "visibility", next);
          if (visible && map.getPaintProperty(id, "raster-opacity") !== opacity) map.setPaintProperty(id, "raster-opacity", opacity);
        }
        before = id;
      } catch {
        /* noop */
      }
    }
  }, []);

  // -------------------------------------------------------------------------
  // Place labels
  // -------------------------------------------------------------------------
  const renderPlaces = useCallback(() => {
    const ML = mlRef.current;
    if (!ML || !mapA.current) return;
    const isMy = locale === "my";
    const clear = (store: MarkerHandle[]) => {
      for (const m of store) m.marker.remove();
      store.length = 0;
    };
    clear(placesARef.current);
    clear(placesBRef.current);
    const addTo = (map: MlMap | null, store: MarkerHandle[]) => {
      if (!map) return;
      for (const p of CASE_PLACES[ctx.current.caseId] ?? []) {
        const el = document.createElement("div");
        el.className = "sk-place";
        el.textContent = isMy && p.name_my ? p.name_my : p.name;
        const marker = new ML.Marker({ element: el, anchor: "left", offset: [7, 0] }).setLngLat(p.coord).addTo(map);
        store.push({ marker, el });
      }
    };
    addTo(mapA.current, placesARef.current);
    addTo(mapB.current, placesBRef.current);
  }, [locale]);

  useEffect(() => {
    if (ready) renderPlaces();
  }, [ready, mapBReady, locale, caseData.id, renderPlaces]);

  // -------------------------------------------------------------------------
  // Create map A once
  // -------------------------------------------------------------------------
  const applyAllRef = useRef<() => void>(() => undefined);
  applyAllRef.current = () => {
    const map = mapA.current;
    if (!map) return;
    try {
      if (!map.getStyle()) return;
    } catch {
      return;
    }
    addCaseLayers(map, "A");
    applyVisibility(map, "A");
  };

  const clickHandlerRef = useRef<(e: MapMouseEvent) => void>(() => undefined);
  const dblClickHandlerRef = useRef<(e: MapMouseEvent) => void>(() => undefined);

  useEffect(() => {
    let cancelled = false;
    let ro: ResizeObserver | null = null;
    (async () => {
      const mod = (await import("maplibre-gl")) as unknown as MlModule & { default?: MlModule };
      if (cancelled || !mapARef.current) return;
      const ML: MlModule = mod.default ?? mod;
      mlRef.current = ML;
      const map = new ML.Map({
        container: mapARef.current,
        style: buildCaseStyle(ctx.current.theme),
        center: ctx.current.caseData.aoi.center,
        zoom: 10,
        minZoom: 6,
        maxZoom: 16,
        attributionControl: false,
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
      });
      appliedThemeRef.current = ctx.current.theme;
      mapA.current = map;
      map.touchZoomRotate.disableRotation();
      const [w, s, e, n] = ctx.current.caseData.aoi.bbox;
      map.fitBounds(
        [
          [w, s],
          [e, n],
        ],
        { padding: 28, duration: 0 },
      );
      setZoom(Math.round(map.getZoom() * 10) / 10);
      map.addControl(new ML.NavigationControl({ showCompass: false, visualizePitch: false }), "top-right");
      map.addControl(new ML.ScaleControl({ maxWidth: 96, unit: "metric" }), "bottom-left");
      map.on("style.load", () => applyAllRef.current());
      map.on("load", () => {
        setReady(true);
        setZoom(Math.round(map.getZoom() * 10) / 10);
      });
      map.on("click", (e) => clickHandlerRef.current(e));
      map.on("dblclick", (e) => dblClickHandlerRef.current(e));
      map.on("mousemove", (e) => {
        const lon = Math.round(e.lngLat.lng * 1e4) / 1e4;
        const lat = Math.round(e.lngLat.lat * 1e4) / 1e4;
        setCursor((prev) => (prev && prev[0] === lon && prev[1] === lat ? prev : [lon, lat]));
      });
      map.on("zoom", () => setZoom(Math.round(map.getZoom() * 10) / 10));
      ro = new ResizeObserver(() => map.resize());
      ro.observe(mapARef.current);
    })();
    return () => {
      cancelled = true;
      ro?.disconnect();
      for (const m of placesARef.current) m.marker.remove();
      placesARef.current = [];
      for (const m of placesBRef.current) m.marker.remove();
      placesBRef.current = [];
      for (const m of vertexMarkersRef.current) m.marker.remove();
      vertexMarkersRef.current = [];
      measureMarkerRef.current?.marker.remove();
      measureMarkerRef.current = null;
      mapA.current?.remove();
      mapA.current = null;
    };
  }, []);

  // external "fit to layer" requests
  useEffect(() => {
    if (!fitRequest) return;
    const map = mapA.current;
    if (!map || !ready) return;
    const [w, s, e, n] = fitRequest.bounds;
    map.fitBounds(
      [
        [w, s],
        [e, n],
      ],
      { padding: 20, duration: 450 },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitRequest?.nonce, ready]);

  // theme → rebuild style (layers re-added on style.load)
  useEffect(() => {
    const map = mapA.current;
    if (!map || appliedThemeRef.current === theme) return;
    appliedThemeRef.current = theme;
    map.setStyle(buildCaseStyle(theme));
    if (mapB.current) mapB.current.setStyle(buildCaseStyle(theme));
  }, [theme, ready]);

  // basemap / layer state / swipe state → visibility
  useEffect(() => {
    const map = mapA.current;
    if (!map || !ready) return;
    try {
      if (map.getLayer("backdrop")) {
        map.setLayoutProperty("backdrop", "visibility", basemap === "plain" ? "none" : "visible");
      }
    } catch {
      /* noop */
    }
    applyVisibility(map, "A");
    if (mapB.current) applyVisibility(mapB.current, "B");
  }, [layerState, basemap, swipe, ready, applyVisibility]);

  // case change → clear drawings, refit, rebuild layers
  useEffect(() => {
    setTool("pan");
    setPoints([]);
    setResult(null);
    for (const m of vertexMarkersRef.current) m.marker.remove();
    vertexMarkersRef.current = [];
    measureMarkerRef.current?.marker.remove();
    measureMarkerRef.current = null;
    const map = mapA.current;
    if (!map) return;
    const [w, s, e, n] = ctx.current.caseData.aoi.bbox;
    map.fitBounds(
      [
        [w, s],
        [e, n],
      ],
      { padding: 20, duration: 0 },
    );
    map.setStyle(buildCaseStyle(ctx.current.theme));
    if (mapB.current) mapB.current.setStyle(buildCaseStyle(ctx.current.theme));
  }, [caseData.id]);

  // -------------------------------------------------------------------------
  // Swipe compare (second, clipped map synced to map A)
  // -------------------------------------------------------------------------
  useEffect(() => {
    if (!swipe) {
      setSplit(50);
      return;
    }
    const ML = mlRef.current;
    const a = mapA.current;
    const container = mapBRef.current;
    if (!ready || !ML || !a || !container) return;
    let cancelled = false;
    const b = new ML.Map({
      container,
      style: buildCaseStyle(ctx.current.theme),
      interactive: false,
      attributionControl: false,
      center: a.getCenter(),
      zoom: a.getZoom(),
      pitch: 0,
      bearing: 0,
    });
    mapB.current = b;
    b.on("style.load", () => {
      if (cancelled) return;
      addCaseLayers(b, "B");
      applyVisibility(b, "B");
    });
    const sync = () => {
      const mb = mapB.current;
      const ma = mapA.current;
      if (!mb || !ma) return;
      mb.jumpTo({ center: ma.getCenter(), zoom: ma.getZoom(), bearing: ma.getBearing(), pitch: ma.getPitch() });
    };
    a.on("move", sync);
    const ro = new ResizeObserver(() => b.resize());
    ro.observe(container);
    const settle = () => {
      if (cancelled) return;
      b.resize();
      sync();
      setMapBReady(true);
      renderPlaces();
    };
    if (b.loaded()) settle();
    else b.once("load", settle);
    return () => {
      cancelled = true;
      a.off("move", sync);
      ro.disconnect();
      mapB.current = null;
      b.remove();
      setMapBReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [swipe, ready]);

  // -------------------------------------------------------------------------
  // Drawing & measurement
  // -------------------------------------------------------------------------
  const clearDraw = useCallback(() => {
    setPoints([]);
    setResult(null);
    for (const m of vertexMarkersRef.current) m.marker.remove();
    vertexMarkersRef.current = [];
    measureMarkerRef.current?.marker.remove();
    measureMarkerRef.current = null;
  }, []);

  const finishDraw = useCallback(() => {
    const tp = toolRef.current;
    if (tp === "pan" || resultRef.current) return;
    const deduped = dedupePoints(pointsRef.current);
    if (tp === "distance") {
      if (deduped.length < 2) return;
      setPoints(deduped);
      setResult({ kind: "distance", km: lineLengthKm(deduped), vertices: deduped });
    } else {
      if (deduped.length < 3) return;
      setPoints(deduped);
      setResult({ kind: tp, area_km2: polygonAreaKm2(deduped), vertices: deduped });
    }
  }, []);

  clickHandlerRef.current = (e: MapMouseEvent) => {
    if (toolRef.current === "pan" || resultRef.current) return;
    setPoints((prev) => [...prev, [Number(e.lngLat.lng.toFixed(6)), Number(e.lngLat.lat.toFixed(6))]]);
  };
  dblClickHandlerRef.current = () => {
    if (toolRef.current === "pan" || resultRef.current) return;
    // defer so the click handler's second point is included, then finish (duplicates get removed)
    window.setTimeout(() => finishDraw(), 0);
  };

  // cursor + double-click zoom behaviour per tool
  useEffect(() => {
    const map = mapA.current;
    if (!map || !ready) return;
    try {
      map.getCanvas().style.cursor = tool === "pan" ? "" : "crosshair";
      if (tool === "pan") map.doubleClickZoom.enable();
      else map.doubleClickZoom.disable();
    } catch {
      /* noop */
    }
  }, [tool, ready]);

  // clear when switching tools
  useEffect(() => {
    clearDraw();
  }, [tool, caseData.id, clearDraw]);

  // keyboard: Enter finish · Esc cancel · Backspace remove last vertex
  useEffect(() => {
    if (tool === "pan") return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      if (e.key === "Enter") {
        e.preventDefault();
        finishDraw();
      } else if (e.key === "Escape") {
        e.preventDefault();
        clearDraw();
      } else if (e.key === "Backspace" && !resultRef.current) {
        e.preventDefault();
        setPoints((prev) => prev.slice(0, -1));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [tool, finishDraw, clearDraw]);

  // vertex markers follow points
  useEffect(() => {
    const ML = mlRef.current;
    const map = mapA.current;
    if (!ML || !map || !ready) return;
    while (vertexMarkersRef.current.length > points.length) {
      vertexMarkersRef.current.pop()?.marker.remove();
    }
    for (let i = vertexMarkersRef.current.length; i < points.length; i++) {
      const idx = i;
      const el = document.createElement("div");
      el.className = "sk-vertex";
      const marker = new ML.Marker({ element: el, draggable: true }).setLngLat(points[i]).addTo(map);
      marker.on("drag", () => {
        const pos = marker.getLngLat();
        setPoints((prev) => prev.map((p, j) => (j === idx ? ([pos.lng, pos.lat] as LngLat) : p)));
      });
      vertexMarkersRef.current.push({ marker, el });
    }
    // NOTE: markers are appended in order; indices remain stable because points are only appended/truncated
  }, [points.length, ready]); // eslint-disable-line react-hooks/exhaustive-deps

  // recompute result while dragging vertices + render geometry & measure chip
  useEffect(() => {
    const map = mapA.current;
    if (!map || !ready) return;
    // live recompute while editing
    const res = resultRef.current;
    if (res && points.length >= (res.kind === "distance" ? 2 : 3)) {
      if (res.kind === "distance") {
        const km = lineLengthKm(points);
        if (Math.abs(km - (res.km ?? 0)) > 1e-4) setResult({ ...res, km, vertices: points });
      } else {
        const area = polygonAreaKm2(points);
        if (Math.abs(area - (res.area_km2 ?? 0)) > 1e-4) setResult({ ...res, area_km2: area, vertices: points });
      }
    }
    // geometry sources
    const polySrc = map.getSource("sk-draw-poly") as GeoJSONSource | undefined;
    const lineSrc = map.getSource("sk-draw-line") as GeoJSONSource | undefined;
    const isPolyTool = tool === "aoi" || tool === "area";
    let polyFc: FeatureCollection = EMPTY_FC;
    let lineFc: FeatureCollection = EMPTY_FC;
    if (isPolyTool && points.length >= 3) {
      const ring = [...points, points[0]];
      polyFc = { type: "FeatureCollection", features: [{ type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [ring] } as Polygon }] };
    }
    const showLine = tool === "distance" ? points.length >= 2 : points.length >= 2 && (points.length < 3 || !isPolyTool);
    if (showLine) {
      lineFc = { type: "FeatureCollection", features: [{ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: points } as LineString }] };
    }
    try {
      polySrc?.setData(polyFc as never);
      lineSrc?.setData(lineFc as never);
    } catch {
      /* noop */
    }
    // measure chip
    const ML = mlRef.current;
    if (ML && points.length > 0) {
      let text: string | null = null;
      if (res?.kind === "distance" && res.km !== undefined) text = `${fmtKm(res.km)} km`;
      else if (res && res.area_km2 !== undefined) text = `${fmtKm(res.area_km2)} km²`;
      else if (tool === "distance" && points.length >= 2) text = `${fmtKm(lineLengthKm(points))} km`;
      else if (isPolyTool && points.length >= 3) text = `${fmtKm(polygonAreaKm2(points))} km²`;
      if (text) {
        let anchor: LngLat;
        if (res && res.kind !== "distance" && points.length >= 3) {
          anchor = [points.reduce((s, p) => s + p[0], 0) / points.length, points.reduce((s, p) => s + p[1], 0) / points.length];
        } else {
          anchor = points[points.length - 1];
        }
        if (!measureMarkerRef.current) {
          const el = document.createElement("div");
          el.className = "sk-measure-chip";
          const marker = new ML.Marker({ element: el, anchor: "bottom", offset: [0, -10] }).setLngLat(anchor).addTo(map);
          measureMarkerRef.current = { marker, el };
        }
        if (measureMarkerRef.current.el) measureMarkerRef.current.el.textContent = text;
        measureMarkerRef.current.marker.setLngLat?.(anchor);
      } else {
        measureMarkerRef.current?.marker.remove();
        measureMarkerRef.current = null;
      }
    } else {
      measureMarkerRef.current?.marker.remove();
      measureMarkerRef.current = null;
    }
  }, [points, result, tool, ready]);

  const fitAoi = useCallback(() => {
    const map = mapA.current;
    if (!map) return;
    const [w, s, e, n] = ctx.current.caseData.aoi.bbox;
    map.fitBounds(
      [
        [w, s],
        [e, n],
      ],
      { padding: 20, duration: 450 },
    );
  }, []);

  const exportAoi = useCallback(() => {
    const res = resultRef.current;
    if (!res || res.kind === "distance" || res.vertices.length < 3) return;
    const ring = [...res.vertices, res.vertices[0]];
    const fc: FeatureCollection = {
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          properties: {
            name: "SountKyi user AOI",
            case_id: ctx.current.caseId,
            area_km2: res.area_km2 !== undefined ? Number(res.area_km2.toFixed(3)) : null,
            vertices: res.vertices.length,
            crs: "EPSG:4326",
            created_at: new Date().toISOString(),
            note: "Drawn in the SountKyi Explore workspace. Area computed on a local equirectangular projection (approximate).",
          },
          geometry: { type: "Polygon", coordinates: [ring] },
        },
      ],
    };
    const blob = new Blob([JSON.stringify(fc, null, 2)], { type: "application/geo+json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sountkyi-aoi-${ctx.current.caseId}.geojson`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    pushToast({ title: t("explore.draw.exported"), tone: "ok" });
  }, [pushToast, t]);

  // swipe divider drag
  const onDividerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const rect = wrap.getBoundingClientRect();
    const move = (clientX: number) => {
      const pct = ((clientX - rect.left) / rect.width) * 100;
      setSplit(Math.min(96, Math.max(4, pct)));
    };
    move(e.clientX);
    const onMove = (ev: PointerEvent) => move(ev.clientX);
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  // -------------------------------------------------------------------------
  // Legends (derived from visible layers / swipe preset)
  // -------------------------------------------------------------------------
  const legend = useMemo(() => {
    const agri = caseData.kind === "vegetation" ? (caseData as AgriCase) : null;
    const items: { label: string; color: string; soft?: boolean }[] = [];
    let title = t("explore.legend");
    const isVisible = (id: string) => {
      if (swipe) {
        const cfg = SWIPE_CONFIG[caseData.id];
        return (cfg?.before.includes(id) || cfg?.after.includes(id)) ?? false;
      }
      return layerState[id]?.visible ?? false;
    };
    if (caseData.kind === "flood") {
      for (const id of ["exposure-mask", "flood-mask", "permanent-water", "cropland", "flood-prob"]) {
        if (isVisible(id) && LAYER_LEGEND_KEYS[id]) items.push({ label: t(LAYER_LEGEND_KEYS[id].labelKey), color: LAYER_LEGEND_KEYS[id].color });
      }
    } else if (agri) {
      const anyAnomaly = ["anomaly-mar", "anomaly-nov"].some(isVisible);
      const anyNdvi = ["ndvi-mar", "ndvi-nov", "ndvi-base-mar"].some(isVisible);
      if (anyAnomaly) {
        title = agri.legends.anomaly.title;
        for (const it of agri.legends.anomaly.items) items.push({ label: it.label, color: it.color, soft: true });
      } else if (anyNdvi) {
        title = agri.legends.ndvi.title;
        for (const it of agri.legends.ndvi.items) items.push({ label: it.label, color: it.color, soft: true });
      }
    }
    return { title, items };
  }, [caseData, layerState, swipe, t]);

  const hintKey =
    tool === "aoi" ? "explore.draw.hint.aoi" : tool === "distance" ? "explore.draw.hint.distance" : tool === "area" ? "explore.draw.hint.area" : null;

  const tools: { tool: ExploreTool; icon: React.ReactNode; label: string }[] = [
    { tool: "pan", icon: <Hand size={15} />, label: t("explore.tool.pan") },
    { tool: "aoi", icon: <Pentagon size={15} />, label: t("explore.tool.aoi") },
    { tool: "distance", icon: <Ruler size={15} />, label: t("explore.tool.distance") },
    { tool: "area", icon: <Square size={15} />, label: t("explore.tool.area") },
  ];

  return (
    <div ref={wrapRef} className="relative h-full w-full overflow-hidden bg-[var(--map-void)]">
      <div ref={mapARef} className="h-full w-full" aria-label={`${caseData.title} map`} />
      {swipe ? (
        <>
          <div className="pointer-events-none absolute inset-0 z-[5]" style={{ clipPath: `inset(0 0 0 ${split}%)` }} aria-hidden>
            <div ref={mapBRef} className="h-full w-full" />
          </div>
          <div
            className={cn(
              "absolute top-2.5 z-20 rounded-xs border border-line bg-panel/92 px-2 py-1 text-[0.625rem] font-medium text-ink shadow-card backdrop-blur",
              showToolbar ? "left-16" : "left-2.5",
            )}
            style={{ maxWidth: "38%" }}
          >
            {t(caseData.kind === "flood" ? "explore.swipe.flood.before" : "explore.swipe.agri.before")}
          </div>
          <div
            className="absolute right-14 top-2.5 z-20 rounded-xs border border-line bg-panel/92 px-2 py-1 text-right text-[0.625rem] font-medium text-ink shadow-card backdrop-blur"
            style={{ maxWidth: "42%" }}
          >
            {t(caseData.kind === "flood" ? "explore.swipe.flood.after" : "explore.swipe.agri.after")}
          </div>
          <div
            className="absolute bottom-0 top-0 z-[14] w-8 -translate-x-1/2 cursor-ew-resize touch-none"
            style={{ left: `${split}%` }}
            onPointerDown={onDividerPointerDown}
          >
            <div className="absolute bottom-0 left-1/2 top-0 w-[2px] -translate-x-1/2 bg-white/90 shadow-[0_0_0_1px_rgba(0,0,0,0.35)]" />
            <button
              type="button"
              role="slider"
              aria-label={t("explore.swipe")}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(split)}
              onKeyDown={(e) => {
                if (e.key === "ArrowLeft") setSplit((s) => Math.max(4, s - 2));
                if (e.key === "ArrowRight") setSplit((s) => Math.min(96, s + 2));
              }}
              className="absolute left-1/2 top-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-line-strong bg-panel text-ink shadow-pop outline-none transition-transform hover:scale-105"
            >
              <MoveHorizontal size={15} />
            </button>
          </div>
        </>
      ) : null}

      {/* map toolbar */}
      {showToolbar ? (
      <div className="absolute left-2.5 top-2.5 z-20 flex flex-col gap-0.5 rounded-md border border-line bg-panel/95 p-1 shadow-pop backdrop-blur">
        {tools.map((item) => (
          <Tip key={item.tool} label={item.label} side="right">
            <IconButton
              label={item.label}
              active={tool === item.tool}
              size="icon-sm"
              variant="ghost"
              onClick={() => setTool(item.tool)}
              disabled={swipe && item.tool !== "pan"}
            >
              {item.icon}
            </IconButton>
          </Tip>
        ))}
        <div className="my-0.5 h-px bg-line" aria-hidden />
        <Tip label={t("explore.fitAoi")} side="right">
          <IconButton label={t("explore.fitAoi")} size="icon-sm" variant="ghost" onClick={fitAoi}>
            <Maximize2 size={15} />
          </IconButton>
        </Tip>
        <Tip label={t("explore.tool.clear")} side="right">
          <IconButton
            label={t("explore.tool.clear")}
            size="icon-sm"
            variant="ghost"
            onClick={clearDraw}
            disabled={points.length === 0 && !result}
          >
            <Trash2 size={15} />
          </IconButton>
        </Tip>
      </div>
      ) : null}

      {/* north arrow */}
      <div className="pointer-events-none absolute right-2.5 top-[6.4rem] z-20 flex h-9 w-9 flex-col items-center justify-center rounded-md border border-line bg-panel/95 shadow-card backdrop-blur" aria-hidden>
        <svg width="12" height="14" viewBox="0 0 12 14" fill="none">
          <path d="M6 1L10.5 12L6 9.6L1.5 12L6 1Z" fill="var(--accent)" />
        </svg>
        <span className="telemetry -mt-0.5 text-[0.5rem] font-semibold leading-none text-muted">N</span>
      </div>

      {/* drawing hint */}
      {!swipe && hintKey && !result ? (
        <div className="pointer-events-none absolute left-1/2 top-2.5 z-20 max-w-[70%] -translate-x-1/2 rounded-md border border-accent-line bg-panel/95 px-3 py-1.5 text-center text-[0.6875rem] leading-snug text-ink shadow-pop backdrop-blur">
          {t(hintKey)}
        </div>
      ) : null}

      {/* draw result chip */}
      {result ? (
        <div className="absolute bottom-3 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-md border border-line bg-panel/95 py-1 pl-3 pr-1 text-[0.6875rem] text-ink shadow-pop backdrop-blur">
          <span className="telemetry whitespace-nowrap font-medium">
            {result.kind === "distance"
              ? t("explore.draw.distance.result", { km: fmtKm(result.km ?? 0) })
              : t(result.kind === "aoi" ? "explore.draw.aoi.result" : "explore.draw.area.result", {
                  area: fmtKm(result.area_km2 ?? 0),
                  n: result.vertices.length,
                })}
          </span>
          {result.kind !== "distance" ? (
            <button
              type="button"
              onClick={exportAoi}
              className="inline-flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-sm bg-accent px-2 text-[0.6875rem] font-medium text-[var(--accent-ink)] transition-[filter] hover:brightness-110"
            >
              <Download size={12} />
              {t("explore.draw.export")}
            </button>
          ) : null}
          <IconButton label={t("explore.tool.clear")} size="icon-sm" variant="ghost" onClick={clearDraw}>
            <X size={13} />
          </IconButton>
        </div>
      ) : null}

      {/* legend */}
      {showLegend && legend.items.length > 0 ? (
        <div className="absolute bottom-7 right-2.5 z-10 max-w-[16rem] rounded-md border border-line bg-panel/92 p-2.5 shadow-card backdrop-blur">
          <p className="eyebrow !text-[0.5625rem]">{legend.title}</p>
          <ul className="mt-1.5 flex flex-col gap-1">
            {legend.items.map((it) => (
              <li key={it.label} className="flex items-center gap-1.5 text-[0.625rem] leading-tight text-ink">
                <span
                  aria-hidden
                  className="h-2.5 w-2.5 shrink-0 rounded-[2px] border border-black/20"
                  style={{ background: it.color }}
                />
                <span>{it.label}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {/* cursor / zoom readout */}
      {showCoords ? (
      <div className="pointer-events-none absolute bottom-[2.35rem] left-2.5 z-20 flex items-center gap-2 rounded-xs border border-line bg-panel/90 px-2 py-1 text-[0.625rem] text-muted shadow-card backdrop-blur">
        <span className="telemetry">
          {cursor ? `${cursor[1].toFixed(4)}°N · ${cursor[0].toFixed(4)}°E` : "—"}
        </span>
        <span className="h-2.5 w-px bg-line" aria-hidden />
        <span className="telemetry">z {zoom !== null ? zoom.toFixed(1) : "—"}</span>
      </div>
      ) : null}

      {/* attribution */}
      <div className="pointer-events-none absolute bottom-1 right-2 z-10 text-right text-[0.5625rem] leading-tight text-faint">
        {t("map.attribution")}
      </div>

      <span className="sr-only" role="status" aria-live="polite">
        {result
          ? result.kind === "distance"
            ? t("explore.draw.distance.result", { km: fmtKm(result.km ?? 0) })
            : t(result.kind === "aoi" ? "explore.draw.aoi.result" : "explore.draw.area.result", { area: fmtKm(result.area_km2 ?? 0), n: result.vertices.length })
          : ""}
      </span>
    </div>
  );
}

export { haversineKm };
