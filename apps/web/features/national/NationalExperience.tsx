"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Activity, ArrowRight, ArrowUpRight, CheckCircle2, FileSearch, Globe2, Layers3, Radio, Satellite, ShieldAlert, Sprout, TrendingUp, Waves, Wheat } from "lucide-react";
import { Skeleton } from "@/components/ui/Feedback";
import { usePublicJson } from "@/lib/data/hooks";
import type { NationalHazardsContext, NationalPredictions, RegionPrediction } from "@/lib/data/types";
import { useT } from "@/lib/i18n";
import { navItemForPath } from "@/lib/nav";
import { AreaControls } from "./AreaControls";
import { HazardCards, NationalInspector, OutlookStrip } from "./NationalInspector";
import { NationalMapPanel } from "./NationalMapPanel";
import { LEVEL_COLORS, ScoreBar } from "./NationalWidgets";
import { useScope } from "./Scope";
import { ViirsExplorer } from "./ViirsExplorer";
import { average, compactNumber, signed, type NationalMetric } from "./metrics";
import "./national-experience.css";

type View = "overview" | "explore" | "agriculture" | "disasters";
const descriptions: Record<View, string> = {
  overview: "A living view of Myanmar’s agriculture and disaster landscape. Select anywhere to turn national signals into local understanding.",
  explore: "Explore every district, compare Earth observations and measure change across the places that matter to you.",
  agriculture: "Crop condition, water, production and pest signals connect the national harvest to every field-growing region.",
  disasters: "Six connected hazard models. One national picture. Inspect the geography, drivers and trajectory of each signal.",
};

export function NationalExperience() {
  const path = usePathname();
  const page = (path.slice(1) || "overview") as View;
  const predictions = usePublicJson<NationalPredictions>("/data/national/predictions.json");
  const t = useT();
  if (!predictions.data) return <div className="national-loading-page">{predictions.isError ? <><ShieldAlert size={25} /><h1>Unable to load national intelligence</h1><button className="national-button" onClick={() => void predictions.refetch()}>Reload national data</button></> : <><Skeleton className="h-4 w-52" /><Skeleton className="h-16 w-3/4" /><div><Skeleton className="h-28" /><Skeleton className="h-28" /><Skeleton className="h-28" /><Skeleton className="h-28" /></div><Skeleton className="h-[520px]" /></>}</div>;
  return <Experience predictions={predictions.data} page={page} title={t(navItemForPath(path)?.key ?? "nav.overview")} />;
}

function Experience({ predictions, page, title }: { predictions: NationalPredictions; page: View; title: string }) {
  const { area, district, choose } = useScope();
  const query = useSearchParams();
  const [metric, setMetric] = useState<NationalMetric>("flood");
  const hazards = usePublicJson<NationalHazardsContext>("/data/national/hazards.json");
  useEffect(() => {
    const region = query.get("region");
    const districtId = query.get("district");
    const row = predictions.districts.find((item) => item.id === districtId);
    if (row && (area !== row.region_id || district !== row.id)) choose(row.region_id, row.id);
    else if (region && predictions.regions.some((item) => item.id === region) && (area !== region || district)) choose(region);
  }, [page, query, predictions, area, district, choose]);
  useEffect(() => {
    const hazard = query.get("hazard") as NationalMetric;
    if (hazard && (predictions.hazards.some((item) => item.id === hazard) || ["crop", "pest"].includes(hazard))) setMetric(hazard);
    else setMetric(page === "agriculture" ? "crop" : "flood");
    document.getElementById("main")?.scrollTo({ top: 0 });
  }, [page, query, predictions.hazards]);
  const rows = useMemo(() => predictions.districts.filter((row) => !area || row.region_id === area), [predictions.districts, area]);
  const selected = predictions.districts.find((row) => row.id === district);
  const region = predictions.regions.find((row) => row.id === area);
  const focusName = selected ? `${selected.name}, ${region?.name}` : region?.name ?? "Myanmar";
  const crop = selected ? selected.crop.cci : region ? region.crop.cci : predictions.national.mean_cci;
  const pest = selected ? selected.pest : region ? region.pest.score : average(rows, (row) => row.pest);
  const production = selected ? selected.yield.production_t : region ? region.yield.production_t : predictions.national.production_forecast_t;
  return (
    <div className={`national-experience national-view-${page}`}>
      <header className="national-page-header">
        <div><p className="national-eyebrow"><Globe2 size={14} />MYANMAR EARTH INTELLIGENCE <span>/</span> {page.toUpperCase()}</p><h1>{page === "overview" ? <>Myanmar, <em>in focus.</em></> : title}</h1><p>{descriptions[page]}</p></div>
        <div className="national-header-actions"><span className="national-data-status"><span className="national-live-dot" />Cached national analysis<small>{predictions.anchor_date}</small></span><Link className="national-button national-button-primary" href={`/investigations${area ? `?region=${area}${district ? `&district=${district}` : ""}` : ""}`}><FileSearch size={15} />Investigate area<ArrowUpRight size={14} /></Link></div>
      </header>
      <div className="national-toolbar"><AreaControls predictions={predictions} search={page === "explore"} /><div className="national-layer-control"><Layers3 size={14} /><span>Map signal</span><div role="group" aria-label="Map signal">{[...predictions.hazards.map((hazard) => ({ id: hazard.id, label: hazard.label })), { id: "crop", label: "Crops" }, { id: "pest", label: "Pest" }].map((item) => <button key={item.id} type="button" aria-pressed={metric === item.id} onClick={() => setMetric(item.id as NationalMetric)}>{item.label}</button>)}</div></div></div>

      {page === "overview" && <>
        <section className="national-kpi-grid">
          <Kpi icon={Sprout} label="National crop condition" value={predictions.national.mean_cci.toFixed(1)} unit="/ 100" detail="Mean of 14 regional models" tone="agri" />
          <Kpi icon={Wheat} label="Production outlook" value={compactNumber(predictions.national.production_forecast_t)} unit="tonnes" detail="Main + second crop" tone="accent" />
          <Kpi icon={ShieldAlert} label="Districts to watch" value={String(predictions.national.districts_elevated)} unit="of 74" detail={`${predictions.national.districts_high} high · ${predictions.national.districts_elevated - predictions.national.districts_high} elevated`} tone="hazard" />
          <Kpi icon={Radio} label="Connected intelligence" value="14 + 74" unit="regions + districts" detail="Six hazard models" tone="water" />
        </section>
        <div className="national-hero-grid"><NationalMapPanel predictions={predictions} metric={metric} rows={rows} defaultView="3d" title="The pulse of a nation" /><NationalInspector predictions={predictions} /></div>
        <HazardCards predictions={predictions} />
        <div className="national-two-column"><AlertFeed predictions={predictions} /><OutlookStrip predictions={predictions} /></div>
      </>}

      {page === "explore" && <>
        <div className="national-hero-grid national-explore-map"><NationalMapPanel predictions={predictions} metric={metric} rows={rows} title={`Explore ${focusName}`} /><NationalInspector predictions={predictions} /></div>
        <ViirsExplorer ids={(selected ? [selected] : rows).map((row) => row.id)} name={focusName} kind={metric === "flood" ? "flood" : "ndvi"} />
      </>}

      {page === "agriculture" && <>
        <section className="national-kpi-grid"><Kpi icon={Sprout} label="Crop Condition Index" value={crop.toFixed(1)} unit="/ 100" detail={`${focusName} · current season`} tone="agri" /><Kpi icon={TrendingUp} label="Pest & disease risk" value={pest.toFixed(1)} unit="/ 100" detail="Thermal + humidity + crop stress" tone="hazard" /><Kpi icon={Wheat} label="Production" value={compactNumber(production)} unit="tonnes" detail={region?.yield.main_crop ?? "District model aggregation"} tone="accent" /><Kpi icon={Satellite} label="Growing evidence" value="36" unit="months" detail="VIIRS vegetation observations" tone="water" /></section>
        <div className="national-hero-grid"><NationalMapPanel predictions={predictions} metric={metric} rows={rows} title="Agricultural landscape" /><NationalInspector predictions={predictions} /></div>
        <AgricultureTable predictions={predictions} />
        <div className="national-two-column"><RegionClimateChart region={region ?? [...predictions.regions].sort((a, b) => b.crop.cci - a.crop.cci)[0]} /><OutlookStrip predictions={predictions} /></div>
        <ViirsExplorer ids={(selected ? [selected] : rows).map((row) => row.id)} name={focusName} kind="ndvi" />
      </>}

      {page === "disasters" && <>
        <HazardCards predictions={predictions} active={metric} onSelect={setMetric} />
        <div className="national-hero-grid"><NationalMapPanel predictions={predictions} metric={metric === "crop" || metric === "pest" ? "flood" : metric} rows={rows} title={`${predictions.hazards.find((item) => item.id === metric)?.label ?? "Hazard"} geography`} /><HazardDetail predictions={predictions} metric={metric} /></div>
        <div className="national-two-column"><AlertFeed predictions={predictions} hazard={metric} /><HazardContext context={hazards.data} metric={metric} /></div>
        <OutlookStrip predictions={predictions} />
      </>}
      <footer className="national-data-footer"><CheckCircle2 size={14} /><span>National prediction suite · all 14 states/regions and 74 districts · {predictions.anchor_date}</span><Link href="/engine">Methods & model lineage<ArrowRight size={13} /></Link></footer>
    </div>
  );
}

function Kpi({ icon: Icon, label, value, unit, detail, tone }: { icon: typeof Sprout; label: string; value: string; unit: string; detail: string; tone: string }) {
  return <article className={`national-kpi is-${tone}`}><div><Icon size={16} /><span>{label}</span><Activity size={12} /></div><strong>{value}<small>{unit}</small></strong><p>{detail}</p></article>;
}

function AlertFeed({ predictions, hazard }: { predictions: NationalPredictions; hazard?: NationalMetric }) {
  const { area, choose } = useScope();
  const rows = predictions.national.alerts.filter((row) => (!area || row.region_id === area) && (!hazard || !predictions.hazards.some((item) => item.id === hazard) || row.hazard === hazard));
  const alerts = (rows.length ? rows : predictions.national.alerts.filter((row) => !area || row.region_id === area)).slice(0, 6);
  return <section className="national-alert-feed"><div className="national-panel-heading"><div><span className="national-eyebrow">PRIORITY SIGNALS</span><h2>Where attention moves next</h2></div><span>{alerts.length} signals</span></div><div>{alerts.map((alert) => <button type="button" key={`${alert.district_id}-${alert.hazard}`} onClick={() => choose(alert.region_id, alert.district_id)}><span className="national-alert-dot" style={{ background: LEVEL_COLORS[alert.level] }} /><span><strong>{alert.district}</strong><small>{predictions.regions.find((region) => region.id === alert.region_id)?.name} · CCI {alert.cci}</small></span><span className="national-alert-type">{alert.hazard}</span><strong className="national-alert-score">{alert.score}</strong><ArrowUpRight size={13} /></button>)}</div><p className="national-method-note">Ranked by each district’s leading hazard score. Crop condition is shown alongside exposure to support joint agriculture–disaster analysis.</p></section>;
}

function AgricultureTable({ predictions }: { predictions: NationalPredictions }) {
  const { area, choose } = useScope();
  return <section className="national-table-panel"><div className="national-panel-heading"><div><span className="national-eyebrow">THE NATIONAL HARVEST</span><h2>Compare growing conditions across Myanmar</h2></div><span>Main-crop yield · tonnes / hectare</span></div><div className="national-table-scroll"><table><thead><tr><th>State / region</th><th>Crop condition</th><th>CCI anomaly</th><th>90-day rainfall</th><th>Pest risk</th><th>Main crop</th><th>Yield t/ha</th><th>Production t</th></tr></thead><tbody>{[...predictions.regions].sort((a, b) => b.crop.cci - a.crop.cci).map((row) => <tr key={row.id} className={area === row.id ? "is-selected" : ""} onClick={() => choose(area === row.id ? "" : row.id)}><td><button type="button" onClick={() => choose(area === row.id ? "" : row.id)}>{row.name}<ArrowUpRight size={12} /></button></td><td><div className="national-table-score"><ScoreBar score={row.crop.cci} mode="crop" height={5} /><strong>{row.crop.cci}</strong></div></td><td className={row.crop.anomaly >= 0 ? "is-positive" : "is-negative"}>{signed(row.crop.anomaly, 3)}</td><td>{row.crop.rain90_mm.toFixed(0)} mm</td><td>{row.pest.score.toFixed(1)}</td><td>{row.yield.main_crop}</td><td>{row.yield.t_per_ha.toFixed(2)}</td><td>{compactNumber(row.yield.production_t)}</td></tr>)}</tbody></table></div><p className="national-method-note">{predictions.methods.yield}</p></section>;
}

function RegionClimateChart({ region }: { region: RegionPrediction | undefined }) {
  if (!region) return null;
  const rows = region.series.slice(-12);
  const max = Math.max(...rows.map((row) => row.rain_mm), 1);
  return <section className="national-climate-chart"><div className="national-panel-heading"><div><span className="national-eyebrow">GROWING-SEASON CLIMATE</span><h2>{region.name} · rainfall & temperature</h2></div><Link href={`/explore?region=${region.id}`}>Earth observations<ArrowUpRight size={13} /></Link></div><div className="national-climate-bars">{rows.map((row) => <div key={row.month}><span className="national-climate-value">{row.tmean_c.toFixed(0)}°</span><div><i style={{ height: `${Math.max(2, row.rain_mm / max * 100)}%` }} /><b style={{ bottom: `${row.tmean_c / 40 * 100}%` }} /></div><small>{row.month.slice(2)}</small></div>)}</div><div className="national-climate-legend"><span><i />Rainfall (mm), bars · maximum {max.toFixed(0)} mm</span><span><b />Mean temperature (°C), dots</span></div><p className="national-method-note">ERA5 monthly history. CCI {region.crop.cci}/100 · temperature {region.crop.tmean30_c} °C · soil moisture and seasonal distribution: {rainfallPercentileText(region)}</p></section>;
}

function rainfallPercentileText(region: RegionPrediction) {
  return `${region.crop.rain90_pct}th percentile of the same-season rainfall distribution`;
}

function HazardDetail({ predictions, metric }: { predictions: NationalPredictions; metric: NationalMetric }) {
  const { area, district } = useScope();
  const region = predictions.regions.find((row) => row.id === area);
  const selected = predictions.districts.find((row) => row.id === district);
  const id = predictions.hazards.some((row) => row.id === metric) ? metric as keyof RegionPrediction["hazard"] : "flood";
  const score = selected ? selected.hazard[id] : region ? region.hazard[id].score : average(predictions.districts.filter((row) => !area || row.region_id === area), (row) => row.hazard[id]);
  const factors = selected?.top_factors?.hazard ?? region?.hazard[id].factors ?? [];
  return <aside className="national-hazard-detail"><p className="national-eyebrow">MODEL INTERPRETATION</p><h2>{predictions.hazards.find((row) => row.id === id)?.label}</h2><p className="national-hazard-detail-place">{selected?.name ?? region?.name ?? "Myanmar"}</p><div className="national-hazard-detail-score"><strong>{score.toFixed(1)}</strong><span>/ 100</span><Waves size={45} strokeWidth={1} /></div><ScoreBar score={score} height={7} /><p className="national-hazard-driver">{region?.hazard[id].driver ?? "District-level hazard scores combine local conditions with regional environmental drivers."}</p>{factors.length ? <div className="national-factor-list"><h3>What contributes to the score</h3>{factors.map((factor) => <div key={factor.key}><span>{factor.label}<small>{factor.value}</small></span><strong>{factor.contribution.toFixed(1)}<small> / {factor.weight}</small></strong><ScoreBar score={factor.contribution / factor.weight * 100} height={4} /></div>)}</div> : <div className="national-factor-empty">Select a state or region to inspect its model drivers.</div>}<details className="national-method-disclosure"><summary>Read the computation method<ArrowRight size={12} /></summary><p>{predictions.methods[id]}</p></details><Link className="national-button national-button-primary" href={`/simulation${area ? `?region=${area}` : ""}`}>Simulate this landscape<ArrowUpRight size={14} /></Link></aside>;
}

function HazardContext({ context, metric }: { context?: NationalHazardsContext; metric: NationalMetric }) {
  return <section className="national-hazard-context"><div className="national-panel-heading"><div><span className="national-eyebrow">EARTH & ATMOSPHERE CONTEXT</span><h2>{metric === "earthquake" ? "Recorded seismic events" : metric === "cyclone" ? "Historical cyclone corridors" : "Observed hazard context"}</h2></div><Activity size={16} /></div>{metric === "earthquake" ? <div className="national-context-list">{context?.earthquakes_recent.slice(0, 5).map((event) => <div key={event.id}><strong>M {event.mag.toFixed(1)}</strong><span>{event.place}<small>{new Date(event.time_ms).toLocaleDateString("en", { dateStyle: "medium" })} · {event.depth_km} km depth</small></span></div>) ?? <p>Loading USGS event catalogue…</p>}<p className="national-method-note">USGS M ≥ 4.5 since 2000 · {context?.earthquake_count_since_2000 ?? "—"} events in the national model</p></div> : metric === "cyclone" ? <div className="national-context-list">{context?.cyclone_history.slice(0, 5).map((event) => <div key={event.name}><strong>Category {event.category}</strong><span>{event.name}<small>{event.date} · {event.region}</small></span></div>) ?? <p>Loading cyclone history…</p>}</div> : <div className="national-context-summary"><strong>{context?.fires.count_7d ?? "—"}</strong><span>VIIRS active-fire detections · 7 days</span><p>Observed fire activity complements the selected model. Rainfall, soil moisture, terrain and coastal exposure provide additional nationwide signals.</p><span className="national-context-source">{context?.fires.provider ?? "NASA FIRMS"} · {context?.generated_at.slice(0, 10)}</span></div>}</section>;
}
