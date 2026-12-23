"use client";

import Link from "next/link";
import { Activity, ArrowUpRight, CloudRain, Droplets, Flame, Mountain, Sprout, Sun, Waves, Wheat, Wind } from "lucide-react";
import type { HazardId, NationalPredictions } from "@/lib/data/types";
import { useScope } from "./Scope";
import { average, compactNumber, metricLabel, signed, type NationalMetric } from "./metrics";
import { LEVEL_COLORS, ScoreBar } from "./NationalWidgets";

export const HAZARD_ICONS = { flood: Waves, drought: Sun, cyclone: Wind, earthquake: Activity, wildfire: Flame, landslide: Mountain };

export function NationalInspector({ predictions }: { predictions: NationalPredictions }) {
  const { area, district } = useScope();
  const region = predictions.regions.find((row) => row.id === area);
  const selected = predictions.districts.find((row) => row.id === district);
  const rows = predictions.districts.filter((row) => !area || row.region_id === area);
  const name = selected ? selected.name : region?.name ?? "Myanmar";
  const cci = selected ? selected.crop.cci : region ? region.crop.cci : predictions.national.mean_cci;
  const yieldRegions = region ? [region] : predictions.regions;
  const yieldValue = selected ? selected.yield.t_per_ha : yieldRegions.reduce((sum, row) => sum + row.yield.t_per_ha, 0) / (yieldRegions.length || 1);
  const production = selected ? selected.yield.production_t : region ? region.yield.production_t : predictions.national.production_forecast_t;
  const rain90 = region?.crop.rain90_mm ?? yieldRegions.reduce((sum, row) => sum + row.crop.rain90_mm, 0) / (yieldRegions.length || 1);
  const ranked = [...rows].sort((a, b) => b.composite.score - a.composite.score);
  return (
    <aside className="national-inspector">
      <div className="national-inspector-place"><span className="national-live-dot" /><div><p>{selected ? "DISTRICT INTELLIGENCE" : region ? "REGIONAL INTELLIGENCE" : "NATIONAL INTELLIGENCE"}</p><h2>{name}</h2><small>{selected ? region?.name : `${rows.length} districts in view`}</small></div></div>
      <div className="national-inspector-primary"><div><span>Crop Condition Index</span><strong>{cci.toFixed(1)}<small>/100</small></strong><ScoreBar score={cci} mode="crop" height={5} /></div><Sprout size={38} strokeWidth={1} /></div>
      <div className="national-inspector-stats">
        <div><Wheat size={14} /><span>Yield</span><strong>{yieldValue.toFixed(2)} <small>t/ha</small></strong></div>
        <div title={region ? "Regional 90-day rainfall total" : "Unweighted mean of 14 regional 90-day rainfall totals"}><CloudRain size={14} /><span>90-day rain{!region ? " · regional mean" : ""}</span><strong>{Math.round(rain90)} <small>mm</small></strong></div>
        <div><Droplets size={14} /><span>Production</span><strong>{compactNumber(production)} <small>t</small></strong></div>
      </div>
      <div className="national-inspector-hazards"><p>Leading risk signals</p>{predictions.hazards.slice().sort((a, b) => {
        const get = (id: HazardId) => selected ? selected.hazard[id] : region ? region.hazard[id].score : average(rows, (row) => row.hazard[id]);
        return get(b.id) - get(a.id);
      }).slice(0, 3).map((hazard) => {
        const value = selected ? selected.hazard[hazard.id] : region ? region.hazard[hazard.id].score : average(rows, (row) => row.hazard[hazard.id]);
        const Icon = HAZARD_ICONS[hazard.id];
        return <div key={hazard.id}><Icon size={14} /><span>{hazard.label}</span><ScoreBar score={value} height={4} /><strong style={{ color: LEVEL_COLORS[value >= 75 ? "high" : value >= 55 ? "elevated" : value >= 35 ? "moderate" : "low"] }}>{value.toFixed(0)}</strong></div>;
      })}</div>
      {ranked.length > 0 && <div className="national-watch-place"><span>Attention in this view</span><strong>{ranked[0].name} · {ranked[0].composite.top}</strong><small>Composite exposure {ranked[0].composite.score.toFixed(1)} / 100</small></div>}
      <Link className="national-investigate-link" href={`/investigations${area ? `?region=${area}${district ? `&district=${district}` : ""}` : ""}`}>Investigate {name}<ArrowUpRight size={15} /></Link>
      <p className="national-inspector-source">National model suite · {predictions.anchor_date}<br />Inputs: ERA5 · USGS · VIIRS · geography</p>
    </aside>
  );
}

export function HazardCards({ predictions, onSelect, active }: { predictions: NationalPredictions; onSelect?: (metric: NationalMetric) => void; active?: NationalMetric }) {
  const { area, district } = useScope();
  const region = predictions.regions.find((row) => row.id === area);
  const selected = predictions.districts.find((row) => row.id === district);
  const rows = predictions.districts.filter((row) => !area || row.region_id === area);
  return (
    <section className="national-hazards-section" aria-labelledby="all-hazards-title">
      <div className="national-section-heading"><div><p className="national-eyebrow">SIX SIGNALS · ONE COMMON SCALE</p><h2 id="all-hazards-title">Every hazard. Always in view.</h2></div><span>Low 0–34 · Moderate 35–54 · Elevated 55–74 · High 75–100</span></div>
      <div className="national-hazard-grid">{predictions.hazards.map((hazard) => {
        const score = selected ? selected.hazard[hazard.id] : region ? region.hazard[hazard.id].score : average(rows, (row) => row.hazard[hazard.id]);
        const leader = [...rows].sort((a, b) => b.hazard[hazard.id] - a.hazard[hazard.id])[0];
        const Icon = HAZARD_ICONS[hazard.id];
        const content = <><div className="national-hazard-card-top"><span className={`national-hazard-icon is-${hazard.id}`}><Icon size={19} /></span><span className="national-hazard-card-label">{hazard.label}</span><ArrowUpRight size={14} /></div><div className="national-hazard-score"><strong>{score.toFixed(1)}</strong><span>/100</span><span className="national-hazard-level">{score >= 75 ? "High" : score >= 55 ? "Elevated" : score >= 35 ? "Moderate" : "Low"}</span></div><ScoreBar score={score} height={6} /><div className="national-hazard-card-bottom"><span>{leader?.name}</span><strong>{leader?.hazard[hazard.id].toFixed(0)} peak</strong></div></>;
        return onSelect ? <button type="button" className={`national-hazard-card ${active === hazard.id ? "is-active" : ""}`} aria-pressed={active === hazard.id} key={hazard.id} onClick={() => onSelect(hazard.id)}>{content}</button> : <Link className="national-hazard-card" href={`/disasters?hazard=${hazard.id}${area ? `&region=${area}` : ""}${district ? `&district=${district}` : ""}`} key={hazard.id}>{content}</Link>;
      })}</div>
    </section>
  );
}

export function OutlookStrip({ predictions }: { predictions: NationalPredictions }) {
  const { area } = useScope();
  const region = predictions.regions.find((row) => row.id === area);
  const months = region?.outlook ?? predictions.regions[0]?.outlook.map((month, index) => {
    const regional = predictions.regions.map((row) => row.outlook[index]).filter((row) => row?.month === month.month);
    const mean = (read: (row: (typeof regional)[number]) => number) => Number((regional.reduce((sum, row) => sum + read(row), 0) / (regional.length || 1)).toFixed(1));
    const forecasts = regional.map((row) => row.forecast_16d_rain_mm).filter((value): value is number => value != null);
    return { ...month, base: undefined, expected_rain_mm: mean((row) => row.expected_rain_mm), forecast_16d_rain_mm: forecasts.length ? Number((forecasts.reduce((sum, value) => sum + value, 0) / forecasts.length).toFixed(1)) : null, flood: mean((row) => row.flood), drought: mean((row) => row.drought), cyclone: mean((row) => row.cyclone), wildfire: mean((row) => row.wildfire), earthquake: mean((row) => row.earthquake), landslide: mean((row) => row.landslide) };
  });
  if (!months?.length) return null;
  return (
    <section className="national-outlook-strip"><div className="national-panel-heading"><div><span className="national-eyebrow">THREE-MONTH TRAJECTORY</span><h2>{region?.name ?? "Myanmar · regional mean"}</h2></div><Link href={`/disasters${region ? `?region=${region.id}` : ""}`}>Full hazard analysis<ArrowUpRight size={13} /></Link></div><div className="national-outlook-months">{months.map((month) => <div key={month.month}><span>{month.label}</span><strong>{month.expected_rain_mm.toFixed(0)} <small>mm expected rain</small></strong><div><span>Flood <b>{month.flood}</b></span><ScoreBar score={month.flood} height={4} /></div><div><span>Drought <b>{month.drought}</b></span><ScoreBar score={month.drought} height={4} /></div><div><span>Cyclone <b>{month.cyclone}</b></span><ScoreBar score={month.cyclone} height={4} /></div><small>{month.forecast_16d_rain_mm != null ? `${month.forecast_16d_rain_mm.toFixed(0)} mm ${region ? "in" : "regional mean in"} the 16-day forecast` : "ERA5 seasonal climatology"}</small></div>)}</div><p className="national-method-note">{predictions.methods.outlook}{!region && " National values are the unweighted mean of all 14 regional outlooks."}</p></section>
  );
}

export function CropAnomaly({ value }: { value: number }) {
  return <span className={value >= 0 ? "is-positive" : "is-negative"}>{signed(value, 3)}</span>;
}

export { metricLabel };
