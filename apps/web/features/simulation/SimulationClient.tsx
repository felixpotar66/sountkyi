"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowDownRight, ArrowRight, ArrowUpRight, Bot, Check, ChevronDown, CloudRain, Download, FlaskConical, Loader2, RotateCcw, Send, SlidersHorizontal, Sparkles, Thermometer, Droplets, User, Wheat } from "lucide-react";
import { AreaControls } from "@/features/national/AreaControls";
import { NationalMapPanel } from "@/features/national/NationalMapPanel";
import { ScoreBar } from "@/features/national/NationalWidgets";
import { useScope } from "@/features/national/Scope";
import { metricLabel, signed, type NationalMetric } from "@/features/national/metrics";
import { Slider } from "@/components/ui/Slider";
import { usePublicJson } from "@/lib/data/hooks";
import type { NationalPredictions } from "@/lib/data/types";
import { BASELINE_DELTAS, runNationalWhatIf, type WhatIfDeltas, type WhatIfResult } from "@/lib/scenarios";
import "../national/national-experience.css";
import "./simulation.css";

type CopilotOutcome = { regionId: string; regionName: string; baseline: WhatIfResult; projected: WhatIfResult; national: { baselineProduction: number; scenarioProduction: number; deltaPercent: number } };
type CopilotResponse = { source: "model" | "deepseek+model"; reply: string; reasoning: string; regionId: string; controls: WhatIfDeltas; outcome: CopilotOutcome };
type Message = { role: "user" | "assistant"; text: string; proposal?: CopilotResponse; applied?: boolean };
const presets = [
  { id: "baseline", name: "Current baseline", deltas: BASELINE_DELTAS },
  { id: "monsoon", name: "Intense monsoon", deltas: { rainPct: 60, tempC: -0.5, satPct: 25 } },
  { id: "dry", name: "Dry stress", deltas: { rainPct: -40, tempC: 2, satPct: -25 } },
  { id: "heat", name: "Heatwave", deltas: { rainPct: -20, tempC: 3.5, satPct: -20 } },
];

export function SimulationClient() {
  const predictions = usePublicJson<NationalPredictions>("/data/national/predictions.json");
  return <div className="national-experience simulation-page">{predictions.data ? <SimulationLab predictions={predictions.data} /> : <div className="national-loading-page"><FlaskConical size={30} /><h1>Preparing the national scenario engine…</h1>{predictions.isError && <button className="national-button" onClick={() => void predictions.refetch()}>Reload data</button>}</div>}</div>;
}

function SimulationLab({ predictions }: { predictions: NationalPredictions }) {
  const { area, district, choose } = useScope();
  const query = useSearchParams();
  const [deltas, setDeltas] = useState<WhatIfDeltas>(BASELINE_DELTAS);
  const [preset, setPreset] = useState("baseline");
  const [metric, setMetric] = useState<NationalMetric>("flood");
  const [messages, setMessages] = useState<Message[]>([{ role: "assistant", text: "I’m your simulation copilot. Ask me to explore a climate shift, compare a region or test a hazard adjustment. I’ll prepare the controls and the system will calculate the outcome." }]);
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  useEffect(() => {
    const region = query.get("region") ?? "";
    if (predictions.regions.some((row) => row.id === region) && area !== region) choose(region);
  }, [query, predictions, area, choose]);
  const focusRegion = predictions.regions.find((row) => row.id === area) ?? [...predictions.regions].sort((a, b) => b.composite.score - a.composite.score)[0];
  const selectedDistrict = predictions.districts.find((row) => row.id === district);
  const scenarios = predictions.regions.map((region) => ({ region, baseline: runNationalWhatIf(region, BASELINE_DELTAS), projected: runNationalWhatIf(region, deltas) }));
  const focus = scenarios.find((row) => row.region.id === focusRegion.id) ?? scenarios[0];
  const baselineProduction = scenarios.reduce((sum, row) => sum + row.baseline.productionT, 0);
  const production = scenarios.reduce((sum, row) => sum + row.projected.productionT, 0);
  const productionChange = (production - baselineProduction) / Math.max(1, baselineProduction) * 100;
  const rows = predictions.districts.filter((row) => !area || row.region_id === area);
  const scoreOverrides = Object.fromEntries(rows.map((row) => {
    const scenario = scenarios.find((item) => item.region.id === row.region_id)!;
    const base = metric === "crop" ? scenario.region.crop.cci : metric === "pest" ? scenario.region.pest.score : scenario.region.hazard[metric].score;
    const simulated = metric === "crop" ? scenario.projected.cci : metric === "pest" ? scenario.projected.pest : scenario.projected.hazards[metric];
    const original = metric === "crop" ? row.crop.cci : metric === "pest" ? row.pest : row.hazard[metric];
    return [row.id, Math.max(0, Math.min(100, original + simulated - base))];
  }));
  const send = async (text: string) => {
    if (!text.trim() || thinking) return;
    setThinking(true);
    setInput("");
    const userMessage: Message = { role: "user", text };
    setMessages((current) => [...current, userMessage]);
    try {
      const response = await fetch("/api/simulation", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message: text, regionId: focusRegion.id, controls: deltas, history: messages.slice(-8).map(({ role, text: message }) => ({ role, text: message })) }) });
      const result = await response.json() as CopilotResponse & { message?: string };
      if (!response.ok) throw new Error(result.message ?? "The scenario service is unavailable.");
      setMessages((current) => [...current, { role: "assistant", text: result.reply, proposal: result }]);
    } catch (error) {
      setMessages((current) => [...current, { role: "assistant", text: error instanceof Error ? error.message : "The scenario service could not complete this request." }]);
    } finally { setThinking(false); }
  };
  const update = (key: keyof WhatIfDeltas, value: number) => {
    if (key === "hazardAdjustments") return;
    setDeltas((current) => ({ ...current, [key]: value }));
    setPreset("custom");
  };
  const exportScenario = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify({ generatedAt: new Date().toISOString(), anchor: predictions.anchor_date, controls: deltas, regions: scenarios }, null, 2)], { type: "application/json" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `sountkyi-scenario-${predictions.anchor_date}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  };
  return <>
    <header className="national-page-header"><div><p className="national-eyebrow"><FlaskConical size={14} />NATIONAL SCENARIO STUDIO · 14 REGIONS</p><h1>Change the conditions.<br /><em>See the landscape respond.</em></h1><p>Explore rainfall, temperature, soil saturation and hazard sensitivities with immediate national outcomes and an AI copilot by your side.</p></div><div className="national-header-actions"><Link className="national-button" href={`/investigations${area ? `?region=${area}` : ""}`}>Investigate this area<ArrowUpRight size={14} /></Link><button className="national-button" onClick={exportScenario}><Download size={14} />Export scenario</button></div></header>
    <div className="simulation-lab-grid">
      <aside className="simulation-controls">
        <div className="simulation-control-heading"><SlidersHorizontal size={15} /><h2>Scenario controls</h2><span>{preset}</span></div>
        <AreaControls predictions={predictions} />
        <div className="simulation-presets">{presets.map((item) => <button type="button" key={item.id} aria-pressed={preset === item.id} onClick={() => { setDeltas(item.deltas); setPreset(item.id); }}>{item.name}</button>)}</div>
        <ScenarioSlider icon={CloudRain} label="Rainfall change" value={deltas.rainPct} min={-50} max={100} step={5} unit="%" onChange={(value) => update("rainPct", value)} detail={`90-day total: ${focus.baseline.rain90Mm} → ${focus.projected.rain90Mm} mm`} />
        <ScenarioSlider icon={Thermometer} label="Temperature change" value={deltas.tempC} min={-2} max={4} step={0.5} unit="°C" digits={1} onChange={(value) => update("tempC", value)} detail={`30-day mean: ${focus.baseline.tempC} → ${focus.projected.tempC} °C`} />
        <ScenarioSlider icon={Droplets} label="Soil saturation change" value={deltas.satPct} min={-40} max={40} step={5} unit=" pts" onChange={(value) => update("satPct", value)} detail="Antecedent soil-moisture sensitivity" />
        <details className="simulation-hazard-controls"><summary>Adjust individual hazards<ChevronDown size={13} /></summary><p>User-defined score-point sensitivity tests applied after EarthNet neural inference.</p>{predictions.hazards.map((hazard) => <ScenarioSlider key={hazard.id} label={hazard.label} value={deltas.hazardAdjustments?.[hazard.id] ?? 0} min={-50} max={50} step={5} unit=" pts" onChange={(value) => { setDeltas((current) => ({ ...current, hazardAdjustments: { ...current.hazardAdjustments, [hazard.id]: value } })); setPreset("custom"); }} />)}</details>
        <button type="button" className="national-button simulation-reset" onClick={() => { setDeltas(BASELINE_DELTAS); setPreset("baseline"); }}><RotateCcw size={13} />Reset baseline</button>
        <p className="simulation-focus-note">Focus: <strong>{selectedDistrict?.name ?? focusRegion.name}</strong><br />{area ? "Regional climate response · district indicators shown relative to baseline" : "All regions respond to the same scenario controls"}</p>
      </aside>
      <section className="simulation-results">
        <div className="simulation-outcome-header"><div><span className="national-eyebrow">NATIONAL PRODUCTION OUTLOOK</span><div><strong>{(baselineProduction / 1e6).toFixed(2)}M <small>t</small></strong><ArrowRight size={20} /><strong>{(production / 1e6).toFixed(2)}M <small>t</small></strong><span className={productionChange >= 0 ? "is-positive" : "is-negative"}>{signed(productionChange)}%</span></div></div><span className="simulation-scenario-badge"><span className="national-live-dot" />Live scenario computation</span></div>
        <div className="simulation-focus-metrics"><div><span>Focus region</span><strong>{focusRegion.name}</strong><small>{selectedDistrict ? `${selectedDistrict.name} district context` : "Regional model response"}</small></div><div><span>Crop condition</span><strong>{focus.projected.cci.toFixed(1)}<small>/100</small></strong><small className={focus.projected.cci >= focus.baseline.cci ? "is-positive" : "is-negative"}>{signed(focus.projected.cci - focus.baseline.cci)} from baseline</small></div><div><span>Yield</span><strong>{focus.projected.yieldTHa.toFixed(2)}<small>t/ha</small></strong><small>{focus.region.yield.main_crop}</small></div></div>
        <div className="simulation-metric-tabs" role="group" aria-label="Scenario map indicator">{[...predictions.hazards.map((hazard) => ({ id: hazard.id, label: hazard.label })), { id: "crop", label: "Crop condition" }, { id: "pest", label: "Pest risk" }].map((item) => <button key={item.id} type="button" aria-pressed={metric === item.id} onClick={() => setMetric(item.id as NationalMetric)}>{item.label}</button>)}</div>
        <NationalMapPanel predictions={predictions} metric={metric} rows={rows} scoreOverrides={scoreOverrides} title={`${metricLabel(metric, predictions)} · scenario outcome`} />
        <div className="simulation-hazard-outcomes">{predictions.hazards.map((hazard) => { const change = focus.projected.hazards[hazard.id] - focus.baseline.hazards[hazard.id]; return <button type="button" key={hazard.id} onClick={() => setMetric(hazard.id)} aria-pressed={metric === hazard.id}><span>{hazard.label}<small>{focus.baseline.hazards[hazard.id].toFixed(0)} baseline</small></span><strong>{focus.projected.hazards[hazard.id].toFixed(1)}</strong><small className={change > 0 ? "is-negative" : change < 0 ? "is-positive" : ""}>{change > 0 ? <ArrowUpRight size={12} /> : change < 0 ? <ArrowDownRight size={12} /> : null}{signed(change)}</small><ScoreBar score={focus.projected.hazards[hazard.id]} height={4} /></button>; })}</div>
      </section>
      <aside className="simulation-copilot">
        <header><span><Bot size={18} /></span><div><h2>Simulation copilot</h2><p><span className="national-live-dot" />AI + national scenario engine</p></div><Sparkles size={15} /></header>
        <div className="simulation-chat" aria-live="polite">{messages.map((message, index) => <div className={`simulation-message is-${message.role}`} key={index}><span>{message.role === "assistant" ? <Bot size={12} /> : <User size={12} />}{message.role === "assistant" ? "Copilot" : "You"}</span><p>{message.text}</p>{message.proposal && <div className="simulation-proposal"><span><Sparkles size={12} />{message.proposal.source === "deepseek+model" ? "DeepSeek proposal" : "Computed scenario proposal"}</span><strong>{message.proposal.outcome.regionName}</strong><small>Rain {signed(message.proposal.controls.rainPct, 0)}% · Temp {signed(message.proposal.controls.tempC)} °C</small><div><span>CCI {message.proposal.outcome.projected.cci.toFixed(1)}</span><span>Yield {message.proposal.outcome.projected.yieldTHa.toFixed(2)} t/ha</span></div><button type="button" data-testid="simulation-apply" disabled={message.applied} onClick={() => { choose(message.proposal!.regionId); setDeltas(message.proposal!.controls); setPreset("custom"); setMessages((current) => current.map((item, i) => i === index ? { ...item, applied: true } : item)); }}>{message.applied ? <Check size={13} /> : <FlaskConical size={13} />}{message.applied ? "Applied to workspace" : "Apply proposed scenario"}</button></div>}</div>)}{thinking && <div className="simulation-thinking"><Loader2 size={14} className="animate-spin" />Interpreting your scenario…</div>}</div>
        <div className="simulation-prompts">{["Simulate 50% more rain", "Dry stress in Rakhine", "Reduce flood by 15 points"].map((prompt) => <button type="button" key={prompt} onClick={() => void send(prompt)}>{prompt}<ArrowUpRight size={11} /></button>)}</div>
        <form className="simulation-chat-form" onSubmit={(event) => { event.preventDefault(); void send(input); }}><label><span className="sr-only">Ask the simulation copilot</span><textarea rows={2} value={input} maxLength={2000} onChange={(event) => setInput(event.target.value)} placeholder="Describe a scenario…" /></label><button type="submit" aria-label="Send scenario request" disabled={!input.trim() || thinking}>{thinking ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}</button></form>
        <p className="simulation-copilot-note">The copilot proposes controls. SountKyi computes the outcomes and shows them before you apply.</p>
      </aside>
    </div>
    <section className="national-table-panel simulation-region-table"><div className="national-panel-heading"><div><span className="national-eyebrow">NATIONAL IMPACT MATRIX</span><h2>Every region, compared with its baseline</h2></div><span>{predictions.anchor_date} · EarthNet inference + scenario adjustments</span></div><div className="national-table-scroll"><table><thead><tr><th>Region</th><th>Flood</th><th>Drought</th><th>Cyclone</th><th>CCI baseline → scenario</th><th>Yield t/ha</th><th>Production change</th></tr></thead><tbody>{scenarios.map(({ region, baseline, projected }) => <tr key={region.id} className={focusRegion.id === region.id ? "is-selected" : ""}><td><button onClick={() => choose(region.id)}>{region.name}<ArrowUpRight size={12} /></button></td><td>{projected.hazards.flood.toFixed(1)}<Delta value={projected.hazards.flood - baseline.hazards.flood} /></td><td>{projected.hazards.drought.toFixed(1)}<Delta value={projected.hazards.drought - baseline.hazards.drought} /></td><td>{projected.hazards.cyclone.toFixed(1)}<Delta value={projected.hazards.cyclone - baseline.hazards.cyclone} /></td><td>{baseline.cci.toFixed(1)} → <strong>{projected.cci.toFixed(1)}</strong></td><td>{projected.yieldTHa.toFixed(2)}<Delta value={projected.yieldTHa - baseline.yieldTHa} inverse /></td><td className={projected.productionT >= baseline.productionT ? "is-positive" : "is-negative"}>{signed((projected.productionT - baseline.productionT) / Math.max(1, baseline.productionT) * 100)}%</td></tr>)}</tbody></table></div><details className="simulation-methods"><summary>Neural inference & scenario interpretation<ChevronDown size={13} /></summary><p>EarthNet evaluates the adjusted climate features for every region. The published score remains within its documented domain-reference guard.</p><p>{predictions.methods.flood}</p><p>{predictions.methods.drought}</p><p>{predictions.methods.crop}</p><p>{predictions.methods.pest}</p><p>{predictions.methods.yield}</p><p>Explicit hazard adjustments add score points after neural inference. District map values apply their region’s modelled score change to the district baseline and remain bounded to 0–100.</p></details></section>
  </>;
}

function ScenarioSlider({ icon: Icon, label, value, min, max, step, unit, digits = 0, detail, onChange }: { icon?: typeof Wheat; label: string; value: number; min: number; max: number; step: number; unit: string; digits?: number; detail?: string; onChange: (value: number) => void }) {
  return <div className="simulation-slider"><div><span>{Icon && <Icon size={13} />}{label}</span><output>{value > 0 ? "+" : ""}{value.toFixed(digits)}{unit}</output></div><Slider ariaLabel={label} min={min} max={max} step={step} value={value} onValueChange={onChange} />{detail && <small>{detail}</small>}</div>;
}
function Delta({ value, inverse = false }: { value: number; inverse?: boolean }) {
  return <small className={Math.abs(value) < .05 ? "" : value > 0 !== inverse ? "is-negative" : "is-positive"}>{signed(value, Math.abs(value) < 1 ? 2 : 1)}</small>;
}
