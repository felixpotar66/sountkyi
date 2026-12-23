"use client";

import "@/features/farming/styles/leaflet.css";
import { Button } from "@/features/farming/ui/button";
import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import { Map as MapIcon, Plus, Satellite } from "lucide-react";
import { BASEMAPS, DEFAULT_BASEMAP, MAP_CENTER, MAP_ZOOM, type BasemapId } from "../../config/basemaps";
import { atlasCode, type DistrictShapes } from "@/lib/data/places";
import type { NationalPredictions } from "@/lib/data/types";
import { loadAtlas } from "../../lib/atlas";
import { useI18n } from "../../lib/useI18n";
import type { Boundary, LatLon } from "../../types";

interface FieldMapProps {
  regionCode?: string;
  points: Boundary;
  drawing: boolean;
  onPointsChange: (points: Boundary) => void;
  onAddPoint: (lat: number, lon: number) => void;
  focusTarget?: (LatLon & { nonce: number; zoom?: number }) | null;
  className?: string;
}

function toLatLngs(points: Boundary): L.LatLngExpression[] {
  return points.map(([lon, lat]) => [lat, lon]);
}

export function FieldMap({
  points,
  drawing,
  onPointsChange,
  onAddPoint,
  focusTarget,
  regionCode,
  className = "",
}: FieldMapProps) {
  const { t, language } = useI18n();
  const [overview, setOverview] = useState(true);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const vectorGroupRef = useRef<L.LayerGroup | null>(null);
  const tileRef = useRef<L.TileLayer | null>(null);
  const [basemap, setBasemap] = useState<BasemapId>(DEFAULT_BASEMAP);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [tileError, setTileError] = useState(false);
  const pointsRef = useRef(points);
  const drawingRef = useRef(drawing);
  const onAddPointRef = useRef(onAddPoint);
  const onPointsChangeRef = useRef(onPointsChange);
  // Only auto-fit fields already saved. Reframing during a new drawing moves
  // the fourth corner away from the place the user intended to tap.
  const didInitialFit = useRef(points.length < 3);

  pointsRef.current = points;
  drawingRef.current = drawing;
  onAddPointRef.current = onAddPoint;
  onPointsChangeRef.current = onPointsChange;

  useEffect(() => {
    const container = containerRef.current;
    if (!container || mapRef.current) return;
    let map: L.Map;
    try {
      map = L.map(container, {
        center: MAP_CENTER,
        zoom: MAP_ZOOM,
        zoomControl: false,
        attributionControl: true,
        minZoom: 5,
        maxZoom: 19,
        worldCopyJump: true,
      });
    } catch {
      setFailed(true);
      return;
    }

    mapRef.current = map;
    didInitialFit.current = pointsRef.current.length < 3;
    L.control.zoom({ position: "bottomright" }).addTo(map);
    L.control.scale({ position: "bottomleft", imperial: true, metric: true }).addTo(map);
    vectorGroupRef.current = L.layerGroup().addTo(map);
    layerGroupRef.current = L.layerGroup().addTo(map);
    map.on("zoomend", () => setOverview(map.getZoom() < 13));
    map.on("click", (event: L.LeafletMouseEvent) => {
      if (!drawingRef.current) return;
      if (map.getZoom() < 13) {
        map.setView(event.latlng, Math.min(15, map.getZoom() + 3));
        return;
      }
      onAddPointRef.current(event.latlng.lat, event.latlng.lng);
    });
    setReady(true);

    const observer = new ResizeObserver(() => {
      map.invalidateSize();
    });
    observer.observe(container);

    return () => {
      observer.disconnect();
      map.remove();
      mapRef.current = null;
      vectorGroupRef.current = null;
      layerGroupRef.current = null;
      tileRef.current = null;
      setReady(false);
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const vectorGroup = vectorGroupRef.current;
    if (!map || !vectorGroup) return;
    const controller = new AbortController();
    let cancelled = false;
    vectorGroup.clearLayers();

    Promise.all([
      fetch("/data/national/myanmar-districts.geojson", {
        cache: "force-cache",
        signal: controller.signal,
      }).then((r) => (r.ok ? (r.json() as Promise<DistrictShapes>) : null)),
      fetch("/data/national/predictions.json", {
        cache: "force-cache",
        signal: controller.signal,
      })
        .then((r) => (r.ok ? (r.json() as Promise<NationalPredictions>) : null))
        .catch(() => null),
    ])
      .then(([shapes, predictions]) => {
        if (cancelled || !shapes) return;
        const scope = containerRef.current?.closest(".nasa-scope") ?? document.documentElement;
        const styles = getComputedStyle(scope);
        const accentColor = styles.getPropertyValue("--accent").trim() || "#c0ef78";
        const lineColor = styles.getPropertyValue("--line-strong").trim() || "#556861";
        const panelFill = styles.getPropertyValue("--panel-3").trim() || "#25302d";
        const codes = new Map(predictions?.districts.map((d) => [d.id, atlasCode(d)]) ?? []);

        const outline = L.geoJSON(shapes as unknown as GeoJSON.GeoJsonObject, {
          interactive: false,
          style: (feature) => {
            const id = (feature?.properties as { id?: string } | undefined)?.id ?? "";
            const inRegion = Boolean(regionCode && codes.get(id) === regionCode);
            return {
              weight: inRegion ? 1.8 : 1,
              color: inRegion ? accentColor : lineColor,
              fillColor: inRegion ? accentColor : panelFill,
              fillOpacity: tileError ? (inRegion ? 0.14 : 0.08) : inRegion ? 0.06 : 0.02,
              opacity: tileError ? 0.9 : inRegion ? 0.85 : 0.45,
            };
          },
        }).addTo(vectorGroup);

        shapes.features.forEach((feature) => {
          const [lon, lat] = feature.properties.label;
          if (!Number.isFinite(lon) || !Number.isFinite(lat)) return;
          const inRegion = Boolean(regionCode && codes.get(feature.properties.id) === regionCode);
          if (!tileError && !inRegion) return;
          L.marker([lat, lon], {
            interactive: false,
            keyboard: false,
            icon: L.divIcon({
              className: "district-vector-label",
              html: `<span>${feature.properties.name}</span>`,
              iconSize: [0, 0],
            }),
          }).addTo(vectorGroup);
        });

        // Keep vector outlines underneath the drawn field vertices/polygon.
        outline.bringToBack();
      })
      .catch(() => {
        /* Safe offline fallback if district vectors are unavailable. */
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [regionCode, tileError, ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !regionCode || pointsRef.current.length || focusTarget) return;
    const controller = new AbortController();
    let layer: L.GeoJSON | undefined;
    loadAtlas(controller.signal)
      .then((dataset) => {
        const feature = dataset.features.find((f) => f.properties.shapeISO === regionCode);
        if (!feature || controller.signal.aborted || pointsRef.current.length) return;
        layer = L.geoJSON(feature as GeoJSON.Feature, {
          interactive: false,
          style: { weight: 2, color: "#65dbaf", fillOpacity: 0.04, dashArray: "6 5" },
        }).addTo(map);
        map.fitBounds(layer.getBounds(), { padding: [18, 18], maxZoom: 12, animate: false });
      })
      .catch(() => {
        /* Search and manual drawing still work without the outline. */
      });
    return () => {
      controller.abort();
      layer?.remove();
    };
  }, [regionCode, focusTarget, ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (tileRef.current) {
      map.removeLayer(tileRef.current);
    }
    setTileError(false);
    const config = BASEMAPS[basemap];
    const layer = L.tileLayer(config.url, {
      attribution: config.attribution,
      maxZoom: config.maxZoom,
      maxNativeZoom: config.maxZoom,
    });
    layer.on("tileerror", () => setTileError(true));
    layer.addTo(map);
    tileRef.current = layer;
  }, [basemap, ready]);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;
    group.clearLayers();

    if (points.length >= 3) {
      const scope = containerRef.current?.closest(".nasa-scope") ?? document.documentElement;
      const styles = getComputedStyle(scope);
      const strokeColor = styles.getPropertyValue("--accent").trim() || "#b7ea75";
      const fillColor = styles.getPropertyValue("--primary").trim() || strokeColor;
      L.polygon(toLatLngs(points), {
        color: strokeColor,
        weight: 2.5,
        opacity: 1,
        fillColor,
        fillOpacity: 0.25,
        dashArray: drawing ? "7 5" : undefined,
        interactive: false,
      }).addTo(group);
    }

    points.forEach(([lon, lat], index) => {
      const marker = L.marker([lat, lon], {
        draggable: true,
        keyboard: true,
        title: t("draw.finishedHint"),
        alt: t("draw.vertices", { count: index + 1 }),
        icon: L.divIcon({
          className: "vertex-marker-wrap",
          html: `<span class="vertex-dot" aria-hidden="true"></span>`,
          iconSize: [44, 44],
          iconAnchor: [22, 22],
        }),
        zIndexOffset: 1000,
      }).addTo(group);

      marker.on("dragend", () => {
        const position = marker.getLatLng();
        const next = pointsRef.current.map(([pointLon, pointLat], pointIndex) =>
          pointIndex === index
            ? ([position.lng, position.lat] as [number, number])
            : ([pointLon, pointLat] as [number, number]),
        );
        onPointsChangeRef.current(next);
      });
    });

    if (!didInitialFit.current && points.length >= 3) {
      didInitialFit.current = true;
      map.fitBounds(L.latLngBounds(toLatLngs(points)), { padding: [60, 60], maxZoom: 17 });
    }
  }, [points, drawing, ready, t]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusTarget) return;
    map.flyTo([focusTarget.lat, focusTarget.lon], focusTarget.zoom ?? 15, { duration: 0.7 });
  }, [focusTarget]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    container.classList.toggle("is-drawing", drawing);
  }, [drawing]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const container = map.getContainer();
    const zoomIn = container.querySelector<HTMLElement>(".leaflet-control-zoom-in");
    const zoomOut = container.querySelector<HTMLElement>(".leaflet-control-zoom-out");
    if (zoomIn) {
      zoomIn.setAttribute("title", t("draw.zoomIn"));
      zoomIn.setAttribute("aria-label", t("draw.zoomIn"));
    }
    if (zoomOut) {
      zoomOut.setAttribute("title", t("draw.zoomOut"));
      zoomOut.setAttribute("aria-label", t("draw.zoomOut"));
    }
  }, [ready, t]);

  const addCenterPoint = () => {
    const map = mapRef.current;
    if (!map) return;
    const center = map.getCenter();
    if (overview) map.zoomIn(3);
    else onAddPointRef.current(center.lat, center.lng);
  };

  if (failed) {
    return (
      <div className={`field-map field-map--failed ${className}`}>
        <div className="map-failed-message">
          <MapIcon size={28} aria-hidden="true" />
          <p>{t("draw.mapUnavailable")}</p>
        </div>
      </div>
    );
  }

  return (
    <div className={`field-map ${className}`}>
      <div ref={containerRef} className="field-map-canvas" role="region" aria-label={t("draw.mapAria")} />
      {!ready && (
        <div className="map-loading" role="status">
          <span className="map-loading-pulse" aria-hidden="true" />
          {t("draw.loadingMap")}
        </div>
      )}
      <div className="map-basemap-toggle" role="group" aria-label={t("draw.basemap")}>
        <Button
          variant="ghost"
          type="button"
          className={basemap === "satellite" ? "is-active" : ""}
          onClick={() => setBasemap("satellite")}
          aria-pressed={basemap === "satellite"}
        >
          <Satellite size={15} aria-hidden="true" />
          {t("draw.satellite")}
        </Button>
        <Button
          variant="ghost"
          type="button"
          className={basemap === "street" ? "is-active" : ""}
          onClick={() => setBasemap("street")}
          aria-pressed={basemap === "street"}
        >
          <MapIcon size={15} aria-hidden="true" />
          {t("draw.street")}
        </Button>
      </div>
      {drawing && (
        <Button variant="ghost" type="button" className="map-add-center" onClick={addCenterPoint}>
          <Plus size={16} aria-hidden="true" />
          {overview ? t("draw.zoomIn") : t("draw.addCenter")}
        </Button>
      )}
      {drawing && points.length === 0 && (
        <div className="map-instruction-bubble" aria-live="polite">
          {overview
            ? language === "my"
              ? "စိုက်ခင်းကို ချဲ့ရန် မြေပုံကို နှိပ်ပါ"
              : "Tap the map to zoom in on your field"
            : t("draw.instructions")}
        </div>
      )}
      {tileError && <p className="map-tile-note">{t("draw.noBasemapNote")}</p>}
    </div>
  );
}
