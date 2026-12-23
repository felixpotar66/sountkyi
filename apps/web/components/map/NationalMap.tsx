"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { GeoJSONSource, Map as MlMap } from "maplibre-gl";
import type { Feature, FeatureCollection, Geometry } from "geojson";
import { EMPTY_FC, MAP_PALETTE, MYANMAR_FIT_BOUNDS, buildNationalStyle } from "@/lib/map/config";
import type { MapTheme, RegionIndex } from "@/lib/data/types";
import { useLocale, useT } from "@/lib/i18n";
import { Plus, Minus, Scan } from "lucide-react";
import { cn } from "@/lib/utils";

function fitCountry(map: MlMap) {
  map.fitBounds(MYANMAR_FIT_BOUNDS, { padding: 18, duration: 0 });
}

const MINOR_LABELS = new Set(["kachin", "sagaing", "chin", "shan", "ayeyarwady", "tanintharyi"]);
const CITY_IDS = new Set(["yangon", "mandalay"]);
const CITIES: { name: string; name_my: string; coord: [number, number] }[] = [
  { name: "Nay Pyi Taw", name_my: "နေပြည်တော်", coord: [96.13, 19.75] },
  { name: "Yangon", name_my: "ရန်ကုန်", coord: [96.16, 16.87] },
  { name: "Mandalay", name_my: "မန္တလေး", coord: [96.08, 21.97] },
];

type MlModule = typeof import("maplibre-gl");

interface MarkerEntry {
  marker: { remove: () => void };
  el: HTMLElement;
  regionId: string;
}

export interface DistrictMeta {
  name: string;
  region: string;
  level: string;
  note?: string;
}

export interface NationalMapProps {
  theme: MapTheme;
  regions: RegionIndex[];
  selectedRegionId: string | null;
  focusDistricts?: string;
  onSelectRegion: (id: string) => void;
  onSelectDistrict?: (id: string) => void;
  className?: string;
  showAttribution?: boolean;
  /** District id → 0–100 score. When set, districts render as a choropleth. */
  districtScores?: Record<string, number> | null;
  /** Ramp direction: hazard (high = red) or crop (high = green). */
  scoreMode?: "hazard" | "crop";
  /** Display-ready tooltip lines for the district choropleth (hover). */
  districtMeta?: Record<string, DistrictMeta> | null;
}

const HAZARD_RAMP = ["#2f9e63", "#d9a521", "#e2712a", "#d94343"];
const CROP_RAMP = ["#d94343", "#e2b93b", "#7cb342", "#2f9e63"];

function districtFillExpression(mode: "hazard" | "crop") {
  const ramp = mode === "crop" ? CROP_RAMP : HAZARD_RAMP;
  return [
    "interpolate",
    ["linear"],
    ["coalesce", ["get", "score"], 0],
    0,
    ramp[0],
    35,
    ramp[1],
    55,
    ramp[2],
    75,
    ramp[3],
    100,
    ramp[3],
  ] as never;
}

const REGION_OFFSETS: Record<string, [number, number]> = {
  chin: [-4, -14],
  ayeyarwady: [-16, 12],
  shan: [12, 0],
  sagaing: [0, -6],
  kachin: [0, 0],
  tanintharyi: [6, 0],
};

const CITY_PLACEMENTS: Record<string, { anchor: "left" | "right"; offset: [number, number]; leftClass?: boolean }> = {
  Mandalay: { anchor: "left", offset: [6, -10] },
  "Nay Pyi Taw": { anchor: "left", offset: [6, 2] },
  Yangon: { anchor: "left", offset: [6, 6] },
};

export function NationalMap({
  theme,
  regions,
  selectedRegionId,
  focusDistricts,
  onSelectRegion,
  onSelectDistrict,
  className,
  showAttribution = true,
  districtScores = null,
  scoreMode = "hazard",
  districtMeta = null,
}: NationalMapProps) {
  const t = useT();
  const locale = useLocale();
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MlMap | null>(null);
  const mlRef = useRef<MlModule | null>(null);
  const regionsRef = useRef(regions);
  const selectedRef = useRef(selectedRegionId);
  const themeRef = useRef(theme);
  const onSelectRef = useRef(onSelectRegion);
  const districtSelect = useRef(onSelectDistrict);
  districtSelect.current = onSelectDistrict;
  const markersRef = useRef<MarkerEntry[]>([]);
  const geomsRef = useRef<Record<string, Feature<Geometry>>>({});
  const districtGeomsRef = useRef<Record<string, Feature<Geometry>>>({});
  const districtScoresRef = useRef<Record<string, number> | null>(districtScores);
  const districtMetaRef = useRef<Record<string, DistrictMeta> | null>(districtMeta);
  const scoreModeRef = useRef<"hazard" | "crop">(scoreMode);
  const tipRef = useRef<HTMLDivElement>(null);
  const [geoLoaded, setGeoLoaded] = useState(0);
  const [districtsLoaded, setDistrictsLoaded] = useState(0);
  const [mapReady, setMapReady] = useState(false);
  const appliedThemeRef = useRef<MapTheme>(theme);

  regionsRef.current = regions;
  selectedRef.current = selectedRegionId;
  themeRef.current = theme;
  onSelectRef.current = onSelectRegion;
  districtScoresRef.current = districtScores;
  districtMetaRef.current = districtMeta;
  scoreModeRef.current = scoreMode;

  // Load ADM1 geometries once for highlight sources
  useEffect(() => {
    let cancelled = false;
    fetch("/data/national/myanmar-regions.geojson")
      .then((r) => (r.ok ? r.json() : null))
      .then((gj: FeatureCollection | null) => {
        if (cancelled || !gj) return;
        const m: Record<string, Feature<Geometry>> = {};
        for (const f of gj.features) {
          const id = String(f.properties?.id ?? f.id ?? "");
          if (id) m[id] = f;
        }
        geomsRef.current = m;
        setGeoLoaded((n) => n + 1);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  // Load ADM2 district geometries for the national choropleth
  useEffect(() => {
    let cancelled = false;
    fetch("/data/national/myanmar-districts.geojson")
      .then((r) => (r.ok ? r.json() : null))
      .then((gj: FeatureCollection | null) => {
        if (cancelled || !gj) return;
        const m: Record<string, Feature<Geometry>> = {};
        for (const f of gj.features) {
          const id = String(f.properties?.id ?? f.id ?? "");
          if (id) m[id] = f;
        }
        districtGeomsRef.current = m;
        setDistrictsLoaded((n) => n + 1);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  const focusRef = useRef(focusDistricts);
  focusRef.current = focusDistricts;
  const focusedFeatures = useCallback(
    () =>
      focusRef.current
        ?.split(",")
        .map((id) => districtGeomsRef.current[id])
        .filter(Boolean) ?? [],
    [],
  );
  const updateSelected = useCallback(
    (map: MlMap) => {
      const src = map.getSource("regions-selected") as GeoJSONSource | undefined;
      if (!src) return;
      const id = selectedRef.current;
      const g = id ? geomsRef.current[id] : undefined;
      const features = focusRef.current ? focusedFeatures() : g ? [g] : [];
      try {
        src.setData({ type: "FeatureCollection", features } as never);
      } catch {
        /* source removed during style swap */
      }
    },
    [focusedFeatures],
  );

  const updateDistrictScores = useCallback((map: MlMap) => {
    const src = map.getSource("districts-score") as GeoJSONSource | undefined;
    if (!src) return;
    const scores = districtScoresRef.current;
    const features = Object.values(districtGeomsRef.current).map((f) => {
      const id = String(f.properties?.id ?? "");
      const score = scores?.[id];
      return { ...f, properties: { ...(f.properties ?? {}), score: score === undefined ? null : score } };
    });
    try {
      src.setData({ type: "FeatureCollection", features } as never);
    } catch {
      /* source removed during style swap */
    }
  }, []);

  const applyHighlights = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    let styleReady = false;
    try {
      styleReady = Boolean(map.getStyle());
    } catch {
      styleReady = false;
    }
    if (!styleReady) return;
    const palette = MAP_PALETTE[themeRef.current];
    try {
      if (!map.getSource("regions-selected")) {
        map.addSource("regions-selected", { type: "geojson", data: EMPTY_FC as never });
        map.addLayer({
          id: "regions-selected-fill",
          type: "fill",
          source: "regions-selected",
          paint: { "fill-color": palette.selectedFill, "fill-opacity": 0.22 },
        });
        map.addLayer({
          id: "regions-selected-line",
          type: "line",
          source: "regions-selected",
          paint: { "line-color": palette.selectedLine, "line-width": 2.4 },
        });
      }
      // National district choropleth (score-driven fill, inserted under district lines)
      if (!map.getSource("districts-score")) {
        map.addSource("districts-score", {
          type: "geojson",
          data: { type: "FeatureCollection", features: [] } as never,
        });
        map.addLayer(
          {
            id: "districts-score-fill",
            type: "fill",
            source: "districts-score",
            paint: {
              "fill-color": districtFillExpression(scoreModeRef.current),
              "fill-opacity": ["case", ["==", ["get", "score"], null], 0, 0.55],
            },
          },
          "districts-line",
        );
      }
      updateDistrictScores(map);
      updateSelected(map);
    } catch {
      /* style mid-swap; next style.load will retry */
    }
  }, [updateSelected, updateDistrictScores]);

  const applyRef = useRef(applyHighlights);
  applyRef.current = applyHighlights;

  // Create the map once
  useEffect(() => {
    let cancelled = false;
    let resizeObs: ResizeObserver | null = null;
    (async () => {
      const mod = (await import("maplibre-gl")) as unknown as MlModule & { default?: MlModule };
      if (cancelled || !containerRef.current) return;
      const ML: MlModule = mod.default ?? mod;
      mlRef.current = ML;
      const map = new ML.Map({
        container: containerRef.current,
        style: buildNationalStyle(themeRef.current),
        center: [96.0, 19.6],
        zoom: 4.8,
        minZoom: 2.5,
        maxZoom: 9,
        attributionControl: false,
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
      });
      appliedThemeRef.current = themeRef.current;
      mapRef.current = map;
      map.touchZoomRotate.disableRotation();
      fitCountry(map);
      map.on("style.load", () => applyRef.current());
      map.on("click", (e) => {
        const activeLayers = ["districts-score-fill", "regions-fill"].filter((id) => Boolean(map.getLayer(id)));
        if (!activeLayers.length) return;
        const hits = map.queryRenderedFeatures(e.point, { layers: activeLayers });
        if (!hits.length) return;
        const districtHit = hits.find(
          (f) =>
            f.layer.id === "districts-score-fill" &&
            typeof f.properties?.id === "string" &&
            f.properties?.score !== null &&
            f.properties?.score !== undefined,
        );
        if (districtHit && typeof districtHit.properties?.id === "string" && districtSelect.current) {
          districtSelect.current(districtHit.properties.id);
          return;
        }
        const regionHit = hits.find((f) => f.layer.id === "regions-fill" && typeof f.properties?.id === "string");
        if (regionHit && typeof regionHit.properties?.id === "string") {
          onSelectRef.current(regionHit.properties.id);
        }
      });
      map.on("mouseenter", "regions-fill", () => {
        map.getCanvas().style.cursor = "pointer";
      });
      map.on("mouseleave", "regions-fill", () => {
        map.getCanvas().style.cursor = "";
      });
      // District choropleth hover tooltip
      const hideTip = () => {
        if (tipRef.current) tipRef.current.style.display = "none";
      };
      map.on("mousemove", "districts-score-fill", (e) => {
        const tip = tipRef.current;
        const f = e.features?.[0];
        if (!tip || !f) return;
        const props = (f.properties ?? {}) as { id?: string; name?: string; score?: number | null };
        const score = props.score;
        if (score === null || score === undefined) {
          hideTip();
          return;
        }
        map.getCanvas().style.cursor = "pointer";
        const id = String(props.id ?? "");
        const meta = districtMetaRef.current?.[id];
        const name = meta?.name ?? String(props.name ?? "");
        tip.replaceChildren();
        const title = document.createElement("div");
        title.className = "nat-tip-title";
        title.textContent = name;
        const row = document.createElement("div");
        row.className = "nat-tip-row";
        const scoreEl = document.createElement("span");
        scoreEl.className = "nat-tip-score";
        scoreEl.textContent = String(Math.round(score));
        const levelEl = document.createElement("span");
        levelEl.textContent = [meta?.level, meta?.note].filter(Boolean).join(" · ");
        row.append(scoreEl, levelEl);
        tip.append(title, row);
        if (meta?.region) {
          const reg = document.createElement("div");
          reg.className = "nat-tip-region";
          reg.textContent = meta.region;
          tip.append(reg);
        }
        tip.style.display = "block";
        const canvasRect = map.getCanvasContainer().getBoundingClientRect();
        const x = Math.max(6, Math.min(e.point.x + 14, canvasRect.width - 196));
        const y = Math.max(6, Math.min(e.point.y - 12, canvasRect.height - 96));
        tip.style.transform = `translate(${x}px, ${y}px)`;
      });
      map.on("mouseleave", "districts-score-fill", () => {
        map.getCanvas().style.cursor = "";
        hideTip();
      });
      let manualView = false;
      map.on("movestart", (e) => {
        if (e.originalEvent) manualView = true;
      });
      resizeObs = new ResizeObserver(() => {
        map.resize();
        if (!manualView && !focusRef.current) fitCountry(map);
      });
      resizeObs.observe(containerRef.current);
      setMapReady(true);
    })();
    return () => {
      cancelled = true;
      resizeObs?.disconnect();
      for (const m of markersRef.current) m.marker.remove();
      markersRef.current = [];
      mapRef.current?.remove();
      mapRef.current = null;
    };
  }, []);

  // Re-apply highlights when geometries arrive
  useEffect(() => {
    if (geoLoaded > 0) applyRef.current();
  }, [geoLoaded]);

  // Re-apply when district geometries arrive
  useEffect(() => {
    if (districtsLoaded > 0) applyRef.current();
  }, [districtsLoaded]);

  // Live score updates when the prediction data changes
  useEffect(() => {
    districtScoresRef.current = districtScores;
    const map = mapRef.current;
    if (map) updateDistrictScores(map);
  }, [districtScores, updateDistrictScores]);

  // Live ramp switch without remounting WebGL when toggling hazard <-> crop
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    try {
      if (map.getLayer("districts-score-fill")) {
        map.setPaintProperty("districts-score-fill", "fill-color", districtFillExpression(scoreMode));
      }
    } catch {
      /* style mid-swap; applyHighlights will set the current ramp */
    }
  }, [scoreMode, mapReady]);

  // Theme → rebuild style (highlight layers are re-added on style.load)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || appliedThemeRef.current === theme) return;
    appliedThemeRef.current = theme;
    map.setStyle(buildNationalStyle(theme));
  }, [theme, mapReady]);

  // Selection → highlight source + marker classes
  useEffect(() => {
    for (const m of markersRef.current) {
      m.el.dataset.selected = String(m.regionId === selectedRegionId);
    }
    const map = mapRef.current;
    if (!map || !mapReady) return;
    updateSelected(map);
    if (!focusDistricts) {
      fitCountry(map);
      return;
    }
    const bounds = new mlRef.current!.LngLatBounds();
    for (const { geometry: g } of focusedFeatures()) {
      if (g.type !== "Polygon" && g.type !== "MultiPolygon") continue;
      const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
      for (const poly of polys) for (const ring of poly) for (const [x, y] of ring) bounds.extend([x, y]);
    }
    if (!bounds.isEmpty()) map.fitBounds(bounds, { padding: 34, duration: 350, maxZoom: 8 });
  }, [selectedRegionId, focusDistricts, districtsLoaded, mapReady, focusedFeatures, updateSelected]);

  // HTML markers (region labels, cities)
  useEffect(() => {
    const map = mapRef.current;
    const ML = mlRef.current;
    if (!map || !ML || !mapReady) return;
    for (const m of markersRef.current) m.marker.remove();
    markersRef.current = [];
    const isMy = locale === "my";

    for (const r of regions) {
      const el = document.createElement("button");
      el.type = "button";
      if (!CITY_IDS.has(r.id) && MINOR_LABELS.has(r.id)) {
        el.className = "sk-map-label sk-map-label--minor";
        el.dataset.regionId = r.id;
        el.dataset.selected = String(r.id === selectedRef.current);
        el.textContent = isMy && r.name_my ? r.name_my : r.name;
        const offset = REGION_OFFSETS[r.id] ?? [0, 0];
        const marker = new ML.Marker({ element: el, anchor: "center", offset }).setLngLat(r.label).addTo(map);
        el.addEventListener("click", (ev) => {
          ev.stopPropagation();
          onSelectRef.current(r.id);
        });
        markersRef.current.push({ marker, el, regionId: r.id });
      }
    }
    const cities: MarkerEntry["marker"][] = [];
    for (const c of CITIES) {
      const el = document.createElement("div");
      const placement = CITY_PLACEMENTS[c.name] ?? { anchor: "left" as const, offset: [5, 0] as [number, number] };
      el.className = placement.leftClass ? "sk-map-city sk-map-city--left" : "sk-map-city";
      el.textContent = isMy ? c.name_my : c.name;
      cities.push(
        new ML.Marker({ element: el, anchor: placement.anchor, offset: placement.offset }).setLngLat(c.coord).addTo(map),
      );
    }
    return () => {
      for (const marker of cities) marker.remove();
    };
  }, [mapReady, regions, locale, t]);

  const bgHex = MAP_PALETTE[theme].bg;

  return (
    <div className={cn("relative h-full w-full overflow-hidden", className)}>
      <div ref={containerRef} className="h-full w-full" aria-label={t("overview.map.title")} />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 z-[1]"
        style={{
          background: `radial-gradient(ellipse 68% 78% at 50% 50%, transparent 52%, ${bgHex} 100%)`,
          boxShadow: `inset 0 0 28px 8px ${bgHex}`,
        }}
      />
      <div ref={tipRef} className="nat-tip" style={{ display: "none" }} aria-hidden />
      <div className="map-buttons">
        <button
          title={t("studio.zoomIn")}
          aria-label={t("studio.zoomIn")}
          onClick={() => mapRef.current?.zoomIn()}
        >
          <Plus size={17} />
        </button>
        <button
          title={t("studio.zoomOut")}
          aria-label={t("studio.zoomOut")}
          onClick={() => mapRef.current?.zoomOut()}
        >
          <Minus size={17} />
        </button>
        <button
          title={t("studio.reset")}
          aria-label={t("studio.reset")}
          onClick={() => mapRef.current?.fitBounds(MYANMAR_FIT_BOUNDS, { padding: 20, duration: 0 })}
        >
          <Scan size={17} />
        </button>
      </div>
      {showAttribution ? (
        <div className="pointer-events-none absolute bottom-1.5 right-2 z-10 max-w-[70%] rounded-xs bg-[var(--overlay)] px-1.5 py-0.5 text-right text-[0.5625rem] leading-tight text-muted backdrop-blur-sm">
          {t("map.attribution")}
        </div>
      ) : null}
    </div>
  );
}
