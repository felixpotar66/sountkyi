"use client";

import { useState } from "react";
import { CalendarRange, Download, Satellite, TrendingDown, TrendingUp } from "lucide-react";
import { usePublicJson } from "@/lib/data/hooks";
import { vegetationTrend, type Product, type Satellite as SatelliteData } from "@/lib/data/satellite";
import { SatellitePanel } from "./SatellitePanel";
import { signed } from "./metrics";

export function ViirsExplorer({ ids, name, kind }: { ids: string[]; name: string; kind: Product }) {
  const meta = usePublicJson<SatelliteData>("/data/national/viirs/index.json");
  const [range, setRange] = useState(36);
  const [cursor, setCursor] = useState(0);
  const trend = meta.data ? vegetationTrend(meta.data, ids).reverse().filter((row): row is { month: string; ndvi: number } => row.ndvi !== null) : [];
  const visible = trend.slice(-range);
  const selected = visible[visible.length - 1 - cursor];
  const latest = trend.at(-1);
  const previous = trend.at(-13);
  const change = latest && previous ? latest.ndvi - previous.ndvi : 0;
  const low = Math.min(...visible.map((row) => row.ndvi));
  const high = Math.max(...visible.map((row) => row.ndvi));
  const mean = visible.reduce((sum, row) => sum + row.ndvi, 0) / (visible.length || 1);
  const points = visible.map((row, index) => `${index / Math.max(1, visible.length - 1) * 900},${185 - (row.ndvi - low) / (high - low || 1) * 140}`).join(" ");
  const download = () => {
    const csv = ["month,cropland_ndvi,scope", ...trend.map((row) => `${row.month},${row.ndvi},\"${name}\"`)].join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `sountkyi-viirs-${name.toLowerCase().replaceAll(" ", "-")}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  };
  return (
    <section className="viirs-explorer" aria-labelledby="viirs-title">
      <div className="viirs-heading">
        <div><p className="national-eyebrow"><Satellite size={14} />NASA / NOAA-20 · EARTH OBSERVATORY</p><h2 id="viirs-title">Vegetation, observed through time.</h2><p>Monthly VIIRS cropland NDVI for {name}. Each monthly composite is aggregated using its valid-pixel weight.</p></div>
        <button className="national-button" type="button" onClick={download} disabled={!trend.length}><Download size={14} />Export series</button>
      </div>
      <div className="viirs-kpis">
        <div><span>Latest monthly NDVI</span><strong>{latest?.ndvi.toFixed(3) ?? "—"}</strong><small>{latest?.month ?? "Reading observations"}</small></div>
        <div><span>12-month change</span><strong className={change >= 0 ? "is-positive" : "is-negative"}>{change >= 0 ? <TrendingUp size={18} /> : <TrendingDown size={18} />}{signed(change, 3)}</strong><small>NDVI units · same scope</small></div>
        <div><span>Period mean</span><strong>{mean.toFixed(3)}</strong><small>{visible.length} valid monthly composites</small></div>
        <div><span>Observed range</span><strong>{Number.isFinite(low) ? low.toFixed(2) : "—"} — {Number.isFinite(high) ? high.toFixed(2) : "—"}</strong><small>Minimum to maximum NDVI</small></div>
      </div>
      <div className="viirs-timeline">
        <div className="viirs-timeline-toolbar">
          <span><CalendarRange size={14} />{trend[0]?.month} → {latest?.month}</span>
          <div role="group" aria-label="NDVI time range">{[12, 24, 36].map((months) => <button type="button" key={months} aria-pressed={range === months} onClick={() => { setRange(months); setCursor(0); }}>{months} months</button>)}</div>
        </div>
        {visible.length > 1 ? (
          <>
            <svg className="viirs-chart" viewBox="0 0 900 205" role="img" aria-label={`Monthly vegetation index for ${name}. Latest ${latest?.ndvi.toFixed(3)}.`}>
              <defs><linearGradient id="viirs-fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="var(--agri)" stopOpacity=".3" /><stop offset="100%" stopColor="var(--agri)" stopOpacity="0" /></linearGradient></defs>
              {[45, 90, 135, 180].map((y) => <line key={y} x1="0" x2="900" y1={y} y2={y} className="viirs-gridline" />)}
              <polygon points={`0,190 ${points} 900,190`} fill="url(#viirs-fill)" />
              <polyline points={points} fill="none" stroke="var(--agri-strong)" strokeWidth="3" vectorEffect="non-scaling-stroke" />
              {selected && <><line x1={(visible.length - 1 - cursor) / (visible.length - 1) * 900} x2={(visible.length - 1 - cursor) / (visible.length - 1) * 900} y1="10" y2="190" className="viirs-cursor-line" /><circle cx={(visible.length - 1 - cursor) / (visible.length - 1) * 900} cy={185 - (selected.ndvi - low) / (high - low || 1) * 140} r="6" fill="var(--accent)" stroke="var(--panel)" strokeWidth="3" /></>}
              <text x="0" y="202">{visible[0].month}</text><text x="900" y="202" textAnchor="end">{visible.at(-1)?.month}</text>
            </svg>
            <label className="viirs-scrubber"><span>{selected?.month} · <strong>{selected?.ndvi.toFixed(3)}</strong></span><input type="range" min="0" max={visible.length - 1} value={visible.length - 1 - cursor} aria-label="Inspect a month" onChange={(event) => setCursor(visible.length - 1 - Number(event.target.value))} /><span>Drag to inspect</span></label>
          </>
        ) : <p className="national-empty">Satellite observations are loading.</p>}
      </div>
      <SatellitePanel ids={ids} name={name} kind={kind} my={false} />
      <p className="national-method-note">Source: NASA GIBS VIIRS NOAA-20 monthly NDVI and combined 3-day flood products, MODIS annual land cover. Pixel statistics exclude unobserved cells. Area uses spherical 0.01° cell-area calculation; pair dates and selected districts to measure change.</p>
    </section>
  );
}
