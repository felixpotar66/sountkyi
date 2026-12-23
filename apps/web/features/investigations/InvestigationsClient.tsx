"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowRight, BookOpen, Check, Download, FileJson, FileSearch, FileText, Loader2, MapPin, Plus, Printer, Sparkles, Trash2 } from "lucide-react";
import { AreaControls } from "@/features/national/AreaControls";
import { NationalInspector } from "@/features/national/NationalInspector";
import { useScope } from "@/features/national/Scope";
import { usePublicJson } from "@/lib/data/hooks";
import type { NationalPredictions } from "@/lib/data/types";
import { readStorage, writeStorage } from "@/lib/storage";
import type { InvestigationReport } from "./report-types";
import "../national/national-experience.css";
import "./investigations.css";

const STORAGE_KEY = "area-investigation-reports-v1";

export function InvestigationsClient() {
  const predictions = usePublicJson<NationalPredictions>("/data/national/predictions.json");
  return <div className="national-experience investigation-page">{predictions.data ? <InvestigationStudio predictions={predictions.data} /> : <div className="national-loading-page"><FileSearch size={28} /><h1>Preparing investigation data…</h1>{predictions.isError && <button className="national-button" onClick={() => void predictions.refetch()}>Reload data</button>}</div>}</div>;
}

function InvestigationStudio({ predictions }: { predictions: NationalPredictions }) {
  const query = useSearchParams();
  const { area: regionId, district: districtId, choose } = useScope();
  useEffect(() => {
    const region = query.get("region") ?? "";
    const district = query.get("district") ?? "";
    if (predictions.regions.some((row) => row.id === region) || predictions.districts.some((row) => row.id === district)) choose(region, district);
  }, [query, predictions, choose]);
  const [focus, setFocus] = useState("integrated");
  const [notes, setNotes] = useState("");
  const [coordinates, setCoordinates] = useState(false);
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [report, setReport] = useState<InvestigationReport>();
  const [reports, setReports] = useState<InvestigationReport[]>([]);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { setReports(readStorage<InvestigationReport[]>(STORAGE_KEY, [])); setReady(true); }, []);
  useEffect(() => { if (ready) writeStorage(STORAGE_KEY, reports); }, [ready, reports]);
  const generate = async () => {
    setBusy(true);
    setError("");
    try {
      if (coordinates && (!latitude || !longitude)) throw new Error("Enter both latitude and longitude, or use a region and district.");
      const body: Record<string, unknown> = { regionId, districtId, focus, notes, language: "en" };
      if (coordinates && latitude && longitude) { body.latitude = Number(latitude); body.longitude = Number(longitude); }
      const response = await fetch("/api/investigations", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const result = await response.json() as InvestigationReport & { message?: string };
      if (!response.ok) throw new Error(result.message ?? "The report service could not complete this investigation.");
      setReport(result);
      setReports((current) => [result, ...current.filter((item) => item.id !== result.id)].slice(0, 30));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The report could not be generated.");
    } finally { setBusy(false); }
  };
  return <>
    <header className="national-page-header"><div><p className="national-eyebrow"><FileSearch size={14} />INVESTIGATION STUDIO · ANY AREA IN MYANMAR</p><h1>From a place to <em>understanding.</em></h1><p>Choose an area, bring your questions, and turn connected Earth intelligence into a detailed report you can keep, share and act on.</p></div><button className="national-button" onClick={() => setReport(undefined)}><Plus size={15} />New investigation</button></header>
    <div className="investigation-layout">
      <aside className="investigation-builder">
        <div className="investigation-builder-heading"><span>01</span><div><h2>Define your investigation</h2><p>Every district is available.</p></div></div>
        <div className="investigation-area-select">
          <label>State or region<select value={regionId} onChange={(event) => choose(event.target.value)}><option value="">All Myanmar</option>{predictions.regions.map((region) => <option key={region.id} value={region.id}>{region.name}</option>)}</select></label>
          <label>District<select value={districtId} onChange={(event) => { const row = predictions.districts.find((item) => item.id === event.target.value); if (row) choose(row.region_id, row.id); }}><option value="">All districts in scope</option>{predictions.districts.filter((row) => !regionId || row.region_id === regionId).map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label>
        </div>
        <button type="button" className="investigation-coordinate-toggle" aria-pressed={coordinates} onClick={() => setCoordinates((value) => !value)}><MapPin size={14} />{coordinates ? "Using coordinate focus" : "Or investigate a precise coordinate"}<ArrowRight size={12} /></button>
        {coordinates && <div className="investigation-coordinates"><label>Latitude<input type="number" min="9" max="29" step="0.0001" value={latitude} onChange={(event) => setLatitude(event.target.value)} placeholder="16.8409" /></label><label>Longitude<input type="number" min="92" max="102" step="0.0001" value={longitude} onChange={(event) => setLongitude(event.target.value)} placeholder="96.1735" /></label><p>The containing district supplies the model and satellite context.</p></div>}
        <label className="investigation-focus">Investigation lens<select value={focus} onChange={(event) => setFocus(event.target.value)}><option value="integrated">Integrated Earth intelligence</option><option value="hazards">Disaster risk & preparedness</option><option value="agriculture">Agriculture & production</option><option value="climate">Climate & seasonal outlook</option></select></label>
        <label className="investigation-notes">Your question or field notes<textarea value={notes} maxLength={4000} onChange={(event) => setNotes(event.target.value)} rows={5} placeholder="What do you want to understand? Add local observations, planning questions or the decisions this report should support." /><small>{notes.length} / 4000</small></label>
        <button type="button" className="national-button national-button-primary investigation-generate" onClick={() => void generate()} disabled={busy}>{busy ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}{busy ? "Building your report…" : "Generate detailed report"}{!busy && <ArrowRight size={15} />}</button>
        {error && <p className="investigation-error" role="alert">{error}</p>}
        <p className="investigation-ai-note"><Sparkles size={12} />DeepSeek writes the narrative when configured. The system computes every figure and keeps its source.</p>
        <div className="investigation-saved"><div><h2>Saved reports</h2><span>{reports.length} / 30</span></div>{reports.length ? reports.map((item) => <div className={`investigation-saved-item ${report?.id === item.id ? "is-selected" : ""}`} key={item.id}><button type="button" onClick={() => setReport(item)}><FileText size={15} /><span><strong>{item.place}</strong><small>{new Date(item.createdAt).toLocaleDateString("en", { dateStyle: "medium" })} · {item.source === "model" ? "System report" : "DeepSeek + system"}</small></span></button><button type="button" aria-label={`Delete ${item.title}`} onClick={() => { setReports((current) => current.filter((saved) => saved.id !== item.id)); if (report?.id === item.id) setReport(undefined); }}><Trash2 size={12} /></button></div>) : <p>Generated reports are saved in this browser for your next visit.</p>}</div>
      </aside>
      <section className="investigation-output" aria-live="polite">{busy ? <div className="investigation-empty"><span className="investigation-generating-orbit"><Sparkles size={24} /></span><h2>Connecting the evidence</h2><p>Reading national predictions, local hazards, agricultural indicators and satellite history for your area.</p></div> : report ? <ReportDocument report={report} /> : <div className="investigation-empty"><FileSearch size={38} strokeWidth={1} /><p className="national-eyebrow">YOUR NEXT DISCOVERY STARTS HERE</p><h2>A national canvas.<br />A report that is yours.</h2><p>Select any area and investigation lens on the left. Your report will include an executive summary, evidence sections, priority actions, indicators and source notes.</p><div className="investigation-empty-features"><span><Check size={14} />74 districts</span><span><Check size={14} />Six hazards</span><span><Check size={14} />36-month VIIRS</span><span><Check size={14} />Export & print</span></div></div>}</section>
    </div>
    <section className="investigation-context"><div><p className="national-eyebrow"><BookOpen size={14} />CURRENT NATIONAL CONTEXT</p><h2>Explore before you investigate.</h2><p>This national inspector shares the same prediction layer used in your reports.</p></div><AreaControls predictions={predictions} /><NationalInspector predictions={predictions} /></section>
  </>;
}

function ReportDocument({ report }: { report: InvestigationReport }) {
  const download = (format: "md" | "json") => {
    const markdown = [`# ${report.title}`, "", `${report.place} · ${report.anchorDate}`, "", report.executiveSummary, "", ...report.sections.flatMap((section) => [`## ${section.heading}`, "", section.analysis, "", `Evidence: ${section.evidenceIds.join(", ")}`, ""]), "## Priority actions", ...report.actions.map((action) => `### ${action.title} · ${action.horizon}\n${action.action}\n\nRationale: ${action.rationale}`), "", "## Watch next", ...report.watch.map((item) => `- ${item}`), "", "## Indicators", ...report.evidence.map((item) => `- ${item.label}: ${item.value} ${item.unit ?? ""} [${item.source}]`), "", "## Sources", ...report.sources.map((source) => `- ${source.label}: ${source.reference}`), "", report.notes ? `## Investigator notes\n${report.notes}` : ""].join("\n");
    const url = URL.createObjectURL(new Blob([format === "json" ? JSON.stringify(report, null, 2) : markdown], { type: format === "json" ? "application/json" : "text/markdown" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `sountkyi-investigation-${report.id}.${format}`;
    anchor.click();
    URL.revokeObjectURL(url);
  };
  return <article className="investigation-report">
    <header><div><p className="national-eyebrow">SOUNTKYI / AREA INTELLIGENCE REPORT</p><h2>{report.title}</h2><p><MapPin size={13} />{report.place}<span>·</span>{report.anchorDate}</p></div><span className={`investigation-source ${report.source === "deepseek+model" ? "is-ai" : ""}`}><Sparkles size={12} />{report.source === "deepseek+model" ? "DeepSeek + computed evidence" : "Computed national evidence"}</span></header>
    <div className="investigation-report-actions"><span><Check size={13} />Saved in this browser</span><button onClick={() => download("md")}><Download size={13} />Markdown</button><button onClick={() => download("json")}><FileJson size={13} />JSON</button><button onClick={() => window.print()}><Printer size={13} />Print report</button></div>
    <section className="investigation-executive"><h3>Executive summary</h3><p>{report.executiveSummary}</p></section>
    <div className="investigation-evidence-grid">{report.evidence.map((item) => <div key={item.label}><span>{item.label}</span><strong>{item.value}<small>{item.unit}</small></strong><small>{item.source}</small></div>)}</div>
    {report.sections.map((section, index) => <section className="investigation-report-section" key={`${section.heading}-${index}`}><span>{String(index + 1).padStart(2, "0")}</span><div><h3>{section.heading}</h3><p>{section.analysis}</p><small>{section.evidenceIds.join(" · ")}</small></div></section>)}
    <section className="investigation-actions"><h3>Priority actions</h3>{report.actions.map((action, index) => <div key={`${action.title}-${index}`}><span>{String(index + 1).padStart(2, "0")}</span><div><h4>{action.title}</h4><p>{action.action}</p><small>{action.rationale}</small></div><span>{action.horizon}</span></div>)}</section>
    <section className="investigation-watch"><h3>Watch next</h3><ul>{report.watch.map((item) => <li key={item}>{item}</li>)}</ul></section>
    {report.notes && <section className="investigation-notes-report"><h3>Investigator notes</h3><p>{report.notes}</p></section>}
    <details className="investigation-sources"><summary>Sources, units & methods <ArrowRight size={13} /></summary>{report.sources.map((source) => <div key={source.id}><strong>{source.label}</strong><span>{source.id}</span><p>{source.reference}</p></div>)}</details>
    <footer><span>SountKyi · Earth Intelligence for Myanmar</span><span>Generated {new Date(report.createdAt).toLocaleString("en")}</span></footer>
  </article>;
}
