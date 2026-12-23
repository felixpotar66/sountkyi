"use client";

import { useState } from "react";
import { Box, ChevronRight, Map as MapIcon } from "lucide-react";
import { NationalMap } from "@/components/map/NationalMap";
import { usePublicJson } from "@/lib/data/hooks";
import type { NationalPredictions, RegionIndexFile } from "@/lib/data/types";
import { usePrefs } from "@/stores/prefs";
import { MyanmarScene } from "./MyanmarScene";
import { metricLabel, metricValue, type NationalMetric } from "./metrics";
import { ScoreBar } from "./NationalWidgets";
import { useScope } from "./Scope";

export function NationalMapPanel({ predictions, metric, rows, defaultView = "2d", scoreOverrides, title = "National district atlas" }: {
  predictions: NationalPredictions;
  metric: NationalMetric;
  rows: NationalPredictions["districts"];
  defaultView?: "2d" | "3d";
  scoreOverrides?: Record<string, number>;
  title?: string;
}) {
  const [view, setView] = useState(defaultView);
  const theme = usePrefs((state) => state.theme);
  const regions = usePublicJson<RegionIndexFile>("/data/national/regions-index.json").data?.regions;
  const { area, district, choose } = useScope();
  const scores = (id: string) => scoreOverrides?.[id] ?? metricValue(predictions.districts.find((row) => row.id === id)!, metric);
  return (
    <section className="national-map-panel" aria-label={title}>
      <div className="national-panel-heading">
        <div><span className="national-eyebrow">{view === "3d" ? "IMMERSIVE EARTH VIEW" : "NATIONAL DISTRICT ATLAS"}</span><h2>{title}</h2></div>
        <div className="national-view-toggle" role="group" aria-label="Map rendering">
          <button type="button" aria-pressed={view === "2d"} onClick={() => setView("2d")}><MapIcon size={13} />2D atlas</button>
          <button type="button" aria-pressed={view === "3d"} onClick={() => setView("3d")}><Box size={13} />3D Earth</button>
        </div>
      </div>
      <div className="national-map-layout">
        <div className="national-map-canvas">
          {view === "3d" ? <MyanmarScene predictions={predictions} metric={metric} selected={area} onSelect={(id) => choose(area === id ? "" : id)} fallback={regions && <NationalMap theme={theme} regions={regions} selectedRegionId={area || null} focusDistricts={area ? rows.map((row) => row.id).join(",") : undefined} onSelectRegion={choose} onSelectDistrict={(id) => { const row = predictions.districts.find((item) => item.id === id); if (row) choose(row.region_id, row.id); }} scoreMode={metric === "crop" ? "crop" : "hazard"} districtScores={Object.fromEntries(predictions.districts.map((row) => [row.id, scores(row.id)]))} districtMeta={Object.fromEntries(predictions.districts.map((row) => [row.id, { name: row.name, region: predictions.regions.find((region) => region.id === row.region_id)?.name ?? "", level: metricLabel(metric, predictions) }]))} />} /> : regions && <NationalMap theme={theme} regions={regions} selectedRegionId={area || null} focusDistricts={area ? rows.map((row) => row.id).join(",") : undefined} onSelectRegion={choose} onSelectDistrict={(id) => { const row = predictions.districts.find((item) => item.id === id); if (row) choose(row.region_id, row.id); }} scoreMode={metric === "crop" ? "crop" : "hazard"} districtScores={Object.fromEntries(predictions.districts.map((row) => [row.id, scores(row.id)]))} districtMeta={Object.fromEntries(predictions.districts.map((row) => [row.id, { name: row.name, region: predictions.regions.find((region) => region.id === row.region_id)?.name ?? "", level: metricLabel(metric, predictions) }]))} />}
          <div className="national-map-status"><span className="national-live-dot" />14 states & regions <i />74 districts<span>{predictions.anchor_date}</span></div>
          <div className="national-map-legend"><span>{metricLabel(metric, predictions)}</span><div className={metric === "crop" ? "is-crop" : ""} /><small>0</small><small>100</small></div>
          <div className="national-map-hint">{view === "3d" ? "Drag to orbit · Scroll to zoom · Select a region" : "Select a region or district to inspect"}</div>
        </div>
        <div className="national-ranking">
          <div className="national-ranking-head"><span>{area ? predictions.regions.find((region) => region.id === area)?.name : "Myanmar"}</span><small>{metricLabel(metric, predictions)} / 100</small></div>
          <div className="national-ranking-list">
            {[...rows].sort((a, b) => scores(b.id) - scores(a.id)).map((row, index) => (
              <button key={row.id} type="button" aria-pressed={district === row.id} onClick={() => choose(row.region_id, district === row.id ? "" : row.id)}>
                <span className="national-ranking-index">{String(index + 1).padStart(2, "0")}</span>
                <span className="national-ranking-name">{row.name}<small>{predictions.regions.find((region) => region.id === row.region_id)?.name}</small></span>
                <ScoreBar score={scores(row.id)} mode={metric === "crop" ? "crop" : "hazard"} height={4} className="national-ranking-bar" />
                <strong>{scores(row.id).toFixed(1)}</strong><ChevronRight size={12} />
              </button>
            ))}
          </div>
          <p className="national-ranking-foot">0–100 model score · {rows.length} districts in view</p>
        </div>
      </div>
    </section>
  );
}
