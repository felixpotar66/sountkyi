"use client";

import L from "leaflet";
import { useEffect, useMemo, useRef, useState } from "react";
import type { AtlasCopy } from "../../data/atlas-copy";
import { bilingual } from "../../lib/bilingual";
import type { Language, LatLon, NasaStatus } from "../../types";
import { ContextStatusBadge } from "./ContextStatusBadge";

interface SatelliteHistoryProps {
  centroid: LatLon;
  copy: AtlasCopy;
  language: Language;
}

const ESRI_URL =
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";

function gibsUrl(date: string): string {
  return `https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/MODIS_Terra_CorrectedReflectance_TrueColor/default/${date}/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg`;
}

function dateForIndex(index: number): string {
  // Start with the previous complete month: MODIS true-colour imagery lags a
  // few days, so the 1st of the current month is not always published yet.
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth() + 1;
  return new Date(Date.UTC(y, m - index - 2, 1)).toISOString().slice(0, 10);
}

export function SatelliteHistory({ centroid, copy, language }: SatelliteHistoryProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const baseRef = useRef<L.TileLayer | null>(null);
  const gibsRef = useRef<L.TileLayer | null>(null);
  const observerRef = useRef<ResizeObserver | null>(null);

  const [index, setIndex] = useState(0);
  const [failed, setFailed] = useState(false);
  const loadedCountRef = useRef(0);
  const errorCountRef = useRef(0);

  // The badge reflects this card's own tile state: GIBS serves dated archive
  // imagery, and failed/offline tiles show an honest unavailable status.
  const status: NasaStatus = failed ? "unavailable" : "cached";

  const date = useMemo(() => dateForIndex(index), [index]);

  // Create the map, the Esri base layer and the resize observer once per centroid.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let map: L.Map;
    try {
      map = L.map(container, {
        center: [centroid.lat, centroid.lon],
        zoom: 12,
        zoomControl: false,
        attributionControl: true,
      });
    } catch {
      setFailed(true);
      return;
    }
    mapRef.current = map;
    loadedCountRef.current = 0;
    errorCountRef.current = 0;
    setFailed(false);
    try {
      const base = L.tileLayer(ESRI_URL, { maxZoom: 19, attribution: "Imagery © Esri" });
      base.on("tileload", () => {
        loadedCountRef.current += 1;
        setFailed(false);
      });
      base.on("tileerror", () => {
        errorCountRef.current += 1;
        if (loadedCountRef.current === 0 && errorCountRef.current >= 2) {
          setFailed(true);
        }
      });
      base.addTo(map);
      baseRef.current = base;
      const observer = new ResizeObserver(() => {
        map.invalidateSize();
      });
      observer.observe(container);
      observerRef.current = observer;
    } catch {
      setFailed(true);
    }
    return () => {
      observerRef.current?.disconnect();
      observerRef.current = null;
      if (gibsRef.current) {
        map.removeLayer(gibsRef.current);
        gibsRef.current = null;
      }
      if (baseRef.current) {
        map.removeLayer(baseRef.current);
        baseRef.current = null;
      }
      map.remove();
      mapRef.current = null;
    };
  }, [centroid.lat, centroid.lon]);

  // Swap the dated NASA GIBS layer whenever the slider date (or centroid) changes.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (gibsRef.current) {
      map.removeLayer(gibsRef.current);
      gibsRef.current = null;
    }
    try {
      const layer = L.tileLayer(gibsUrl(date), {
        maxZoom: 18,
        maxNativeZoom: 9,
        opacity: 0.92,
        attribution: "NASA GIBS / EOSDIS",
      });
      layer.on("tileload", () => {
        loadedCountRef.current += 1;
        setFailed(false);
      });
      layer.on("tileerror", () => {
        errorCountRef.current += 1;
        if (loadedCountRef.current === 0 && errorCountRef.current >= 2) {
          setFailed(true);
        }
      });
      layer.addTo(map);
      gibsRef.current = layer;
    } catch {
      setFailed(true);
    }
  }, [date, centroid.lat, centroid.lon]);

  return (
    <article className="context-card">
      <div className="context-card-head">
        <h3 className="context-card-title">{copy.satelliteTitle}</h3>
        <ContextStatusBadge status={status} copy={copy} />
      </div>
      <p className="context-card-note">{copy.satelliteHint}</p>

      <div
        className="satellite-map"
        ref={containerRef}
        style={{ height: failed ? 0 : 220, display: failed ? "none" : "block" }}
        role="region"
        aria-label={bilingual(language, "Satellite history map", "ဂြိုဟ်တု မှတ်တမ်း မြေပုံ")}
      />

      {failed ? (
        <div className="context-empty">
          <p>
            {bilingual(
              language,
              `Satellite map tiles are unreachable offline. Field coordinates: ${centroid.lat.toFixed(4)}°N, ${centroid.lon.toFixed(4)}°E.`,
              `အင်တာနက်မရှိသဖြင့် ဂြိုဟ်တုပုံများ မဖော်ပြနိုင်ပါ။ တည်နေရာ - ${centroid.lat.toFixed(4)}°N, ${centroid.lon.toFixed(4)}°E။`,
            )}
          </p>
        </div>
      ) : (
        <div className="satellite-controls">
          <input
            className="satellite-slider"
            type="range"
            min={0}
            max={11}
            value={index}
            onChange={(event) => setIndex(Number(event.currentTarget.value))}
            aria-label={bilingual(language, "Satellite month", "ဂြိုဟ်တု လ")}
          />
          <span className="satellite-date">{date}</span>
        </div>
      )}
    </article>
  );
}
