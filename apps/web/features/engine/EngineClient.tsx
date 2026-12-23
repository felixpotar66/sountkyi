"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, BrainCircuit, CheckCircle2, ChevronRight, CloudRain, Cpu, Database, Download, Gauge, GitBranch, Layers3, Play, Satellite, ShieldCheck, Sparkles, Zap } from "lucide-react";
import { usePublicJson } from "@/lib/data/hooks";
import { benchmarkEarthNet, EARTHNET_TASKS, runEarthNet, type EarthNetInput, type EarthNetTask } from "@/lib/ai/earthnet";
import type { ModelsFile } from "@/lib/engine-types";
import type { NationalPredictions } from "@/lib/data/types";
import { EngineNetwork } from "./EngineNetwork";
import "../national/national-experience.css";
import "./engine.css";

const taskNames: Record<EarthNetTask, string> = {
  cci: "Crop condition",
  flood: "Flood",
  drought: "Drought",
  cyclone: "Cyclone",
  earthquake: "Earthquake",
  wildfire: "Wildfire",
  landslide: "Landslide",
  pest: "Pest & disease",
  yield_t_ha: "Yield",
};

export function EngineClient() {
  const models = usePublicJson<ModelsFile>("/data/models.json");
  const predictions = usePublicJson<NationalPredictions>("/data/national/predictions.json");
  const [locationId, setLocationId] = useState("ayeyarwady");
  const [activeTask, setActiveTask] = useState<EarthNetTask>("cci");
  const [benchmark, setBenchmark] = useState<ReturnType<typeof benchmarkEarthNet>>();
  const [running, setRunning] = useState(false);
  const locations = useMemo(() => predictions.data ? [...predictions.data.regions, ...predictions.data.districts] : [], [predictions.data]);
  const selected = locations.find((row) => row.id === locationId) ?? locations[0];
  const inference = useMemo(() => selected ? runEarthNet(selected.model_input as EarthNetInput) : undefined, [selected]);
  if (!models.data || !predictions.data || !selected || !inference) return <div className="national-experience"><div className="national-loading-page"><BrainCircuit size={30} /><h1>Opening the EarthNet observatory…</h1>{models.isError && <button className="national-button" onClick={() => void models.refetch()}>Reload model metadata</button>}</div></div>;
  const model = models.data.earth_net;
  const metric = model.test_metrics.outputs[activeTask];
  const score = inference.scores[activeTask];
  const isYield = activeTask === "yield_t_ha";
  const method = models.data.national?.models.find((item) => item.id === `earthnet-${activeTask}`);
  const runNational = () => {
    setRunning(true);
    window.setTimeout(() => {
      setBenchmark(benchmarkEarthNet(locations.map((row) => row.model_input as EarthNetInput)));
      setRunning(false);
    }, 40);
  };
  const downloadCard = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(models.data, null, 2)], { type: "application/json" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "sountkyi-earthnet-model-card.json";
    anchor.click();
    URL.revokeObjectURL(url);
  };
  const stages = [
    { icon: Satellite, number: "01", title: "Observe", text: "ERA5 climate · USGS events · VIIRS · geography" },
    { icon: Layers3, number: "02", title: "Encode", text: "21 aligned environmental and seasonal features" },
    { icon: BrainCircuit, number: "03", title: "Infer", text: "One shared network · nine learned task outputs" },
    { icon: ShieldCheck, number: "04", title: "Constrain", text: "Transparent domain reference · bounded residuals" },
    { icon: Sparkles, number: "05", title: "Explain", text: "Maps, reports, crop guidance and DeepSeek narratives" },
  ];
  return <div className="national-experience engine-page">
    <header className="national-page-header"><div><p className="national-eyebrow"><BrainCircuit size={14} />EARTHNET v1 · ONE TRAINED NATIONAL INTELLIGENCE</p><h1>One network. <em>Every landscape.</em></h1><p>A multi-task neural model connects crop condition, yield, pest risk and six hazards across Myanmar. Inspect its learned connections, run its actual weights and see the domain guard behind every score.</p></div><div className="national-header-actions"><span className="national-data-status"><span className="national-live-dot" />Trained · local inference<small>{model.params.toLocaleString("en")} parameters · selected epoch {model.training.best_epoch}</small></span><button className="national-button" onClick={downloadCard}><Download size={14} />Model card</button></div></header>

    <section className="engine-pipeline" aria-label="EarthNet intelligence pipeline">{stages.map((item, index) => <div className="engine-pipeline-step" key={item.number}><div><span>{item.number}</span><item.icon size={20} strokeWidth={1.4} /><strong>{item.title}</strong><small>{item.text}</small></div>{index < stages.length - 1 && <ArrowRight size={15} />}</div>)}</section>

    <section className="engine-network-panel">
      <div className="engine-network-heading"><div><p className="national-eyebrow">LIVE NEURAL INFERENCE · ACTUAL CHECKPOINT ACTIVATIONS</p><h2>{selected.name}{"region_id" in selected ? <small>{selected.region_id}</small> : <small>state / region</small>}</h2></div><label>Location<select aria-label="EarthNet inference location" value={selected.id} onChange={(event) => setLocationId(event.target.value)}><optgroup label="14 states & regions">{predictions.data.regions.map((row) => <option value={row.id} key={row.id}>{row.name}</option>)}</optgroup><optgroup label="74 districts">{predictions.data.districts.map((row) => <option value={row.id} key={row.id}>{row.name} · {row.region_id}</option>)}</optgroup></select></label></div>
      <div className="engine-network-stage"><div className="engine-network-layer-names"><span>21 INPUTS</span><span>64 SiLU</span><span>48 SiLU</span><span>9 TASKS</span></div><EngineNetwork prediction={inference} activeTask={activeTask} /><div className="engine-network-legend"><span><i />Learned weight connections</span><span><i className="is-active" />Live activation strength</span><span>SHA-256 {model.checkpoint_sha256.slice(0, 16)}…</span></div></div>
      <div className="engine-task-grid">{EARTHNET_TASKS.map((task) => <button type="button" key={task} className={task === activeTask ? "is-selected" : ""} aria-pressed={task === activeTask} onClick={() => setActiveTask(task)}><span>{taskNames[task]}{inference.guarded.includes(task) && <ShieldCheck size={11} />}</span><strong>{inference.scores[task].toFixed(task === "yield_t_ha" ? 2 : 1)}<small>{task === "yield_t_ha" ? "t/ha" : "/100"}</small></strong><i style={{ width: `${Math.min(100, inference.scores[task] / (task === "yield_t_ha" ? 6 : 100) * 100)}%` }} /></button>)}</div>
    </section>

    <section className="engine-inference-detail"><div><p className="national-eyebrow">TASK / {activeTask.toUpperCase()}</p><h2>{taskNames[activeTask]}</h2><p>{method?.task}</p><div className="engine-score-equation"><span>Neural output<strong>{inference.raw[activeTask].toFixed(isYield ? 4 : 3)}</strong></span><ChevronRight size={18} /><span>Domain guard<strong>±{model.guard.tolerance[activeTask]}{isYield ? " t/ha" : " pt"}</strong></span><ChevronRight size={18} /><span>Published<strong>{score.toFixed(isYield ? 2 : 1)}{isYield ? " t/ha" : ""}</strong></span></div><small>{inference.guarded.includes(activeTask) ? "The learned residual reached the guard for this location." : "The learned residual is inside the domain guard for this location."} Reference: {inference.reference[activeTask].toFixed(isYield ? 3 : 2)}{isYield ? " t/ha" : " points"}.</small></div><div className="engine-task-validation"><span>UNSEEN-REGION FIDELITY</span><strong>{metric.mae.toFixed(isYield ? 4 : 3)}<small>{isYield ? " t/ha MAE" : " points MAE"}</small></strong><p>R² {metric.r2?.toFixed(5)} · {model.test_metrics.samples.toLocaleString("en")} samples from {model.split.test_regions.join(", ")}</p><details><summary>Domain reference & method<ChevronRight size={12} /></summary><p>{method?.formula}</p></details></div></section>

    <div className="engine-section-heading"><div><p className="national-eyebrow">MEASURED TRAINING & GENERALIZATION</p><h2>Evidence for every task.</h2><p>Metrics compare neural inference with the documented domain reference on regions excluded from training.</p></div><span>{model.training.elapsed_seconds.toFixed(1)} s training · {model.training.device.toUpperCase()}</span></div>
    <section className="engine-evidence-grid"><TrainingCurve models={models.data} /><div className="engine-performance"><div className="engine-performance-kpis"><div><span>Score MAE</span><strong>{model.test_metrics.score_mae.toFixed(3)}<small>points</small></strong></div><div><span>Yield MAE</span><strong>{model.test_metrics.yield_mae_t_per_ha.toFixed(4)}<small>t/ha</small></strong></div><div><span>Lowest task R²</span><strong>{Math.min(...Object.values(model.test_metrics.outputs).map((item) => item.r2 ?? 1)).toFixed(4)}</strong></div><div><span>National batch</span><strong>{model.benchmark.median_ms.toFixed(2)}<small>ms</small></strong></div></div><div className="engine-output-metrics">{EARTHNET_TASKS.map((task) => <button type="button" key={task} onClick={() => setActiveTask(task)}><span>{taskNames[task]}</span><div><i style={{ width: `${Math.max(3, (model.test_metrics.outputs[task].r2 ?? 0) * 100)}%` }} /></div><strong>{model.test_metrics.outputs[task].mae.toFixed(task === "yield_t_ha" ? 4 : 3)}</strong></button>)}</div><small>Raw neural MAE · held-out Chin, Mandalay and Rakhine. Yield is measured in t/ha; other outputs use the 0–100 scale.</small></div></section>

    <section className="engine-live"><div className="engine-section-heading"><div><p className="national-eyebrow"><Zap size={13} />YOUR MACHINE · NO API REQUEST</p><h2>Run the whole country.</h2><p>Benchmark the same TypeScript weights used by Simulation across all 14 regions and 74 districts. DeepSeek is not involved in numerical inference.</p></div><span className="engine-service is-live"><span className="national-live-dot" />Offline-ready · browser inference</span></div><div className="engine-benchmark"><div><Gauge size={30} strokeWidth={1.3} /><span>Full national inference<small>88 locations × 201 measured iterations</small></span></div><button className="national-button national-button-primary" type="button" disabled={running} onClick={runNational}><Play size={14} />{running ? "Measuring actual inference…" : benchmark ? "Run benchmark again" : "Run national benchmark"}</button>{benchmark && <div className="engine-benchmark-result" aria-live="polite"><span>Median<strong>{benchmark.medianMs.toFixed(2)} ms</strong></span><span>95th percentile<strong>{benchmark.p95Ms.toFixed(2)} ms</strong></span><span>Per location<strong>{(benchmark.medianMs / benchmark.locations).toFixed(3)} ms</strong></span><CheckCircle2 size={20} /></div>}</div></section>

    <section className="engine-lineage"><div><p className="national-eyebrow">ONE CHECKPOINT · CONNECTED EXPERIENCES</p><h2>From field decisions to national scenarios.</h2><p>{model.dataset}. {model.guard.strategy}. DeepSeek adds structured explanations and conversational assistance without changing model scores.</p><div className="engine-destinations">{[["Overview", "/overview"], ["Agriculture", "/agriculture"], ["Hazards", "/disasters"], ["Investigations", "/investigations"], ["Simulation", "/simulation"], ["Farmer", "/farmer"]].map(([label, href]) => <Link href={href} key={href}>{label}<ArrowRight size={12} /></Link>)}</div></div><dl><div><dt>Architecture</dt><dd>{model.architecture}</dd></div><div><dt>Training</dt><dd>{model.training.optimizer} · {model.training.loss}</dd></div><div><dt>Input</dt><dd>{model.input}</dd></div><div><dt>Checkpoint</dt><dd><a href="/data/earthnet.json" download>earthnet.json · {model.checkpoint_sha256.slice(0, 12)}…</a></dd></div></dl></section>
    <footer className="national-data-footer"><Cpu size={14} /><span>Trained {model.trained_at.slice(0, 10)} · national anchor {predictions.data.anchor_date}</span><span>Fidelity to the domain reference is reported separately from measured-outcome accuracy.</span></footer>
  </div>;
}

function TrainingCurve({ models }: { models: ModelsFile }) {
  const history = models.earth_net.training.history;
  const all = history.flatMap((row) => [row.train_loss, row.validation_loss]);
  const low = Math.log10(Math.min(...all));
  const high = Math.log10(Math.max(...all));
  const path = (key: "train_loss" | "validation_loss") => history.map((row, index) => `${index / Math.max(1, history.length - 1) * 650},${175 - (Math.log10(row[key]) - low) / Math.max(0.001, high - low) * 145}`).join(" ");
  return <div className="engine-training"><h3>Training trajectory</h3><p>Recorded multi-task loss across {models.earth_net.training.epochs} epochs · logarithmic scale.</p><svg viewBox="0 0 650 205" role="img" aria-label="EarthNet training and validation loss decline over 650 epochs"><line x1="0" x2="650" y1="175" y2="175" /><polyline points={path("train_loss")} className="engine-loss-line" /><polyline points={path("validation_loss")} className="engine-dice-line" /><text x="0" y="198">Epoch 1</text><text x="650" y="198" textAnchor="end">Epoch {history.at(-1)?.epoch}</text><text x="0" y="16">Loss {Math.max(...all).toFixed(4)}</text><text x="650" y="16" textAnchor="end">Loss {Math.min(...all).toFixed(5)}</text></svg><div><span><i className="is-loss" />Training loss</span><span><i className="is-dice" />Validation loss</span></div><div className="engine-training-facts"><span><Database size={13} />{Object.values(models.earth_net.training.real_feature_samples).reduce((sum, value) => sum + value, 0).toLocaleString("en")} real feature samples</span><span><CloudRain size={13} />{models.earth_net.training.perturbed_training_samples.toLocaleString("en")} scenario perturbations</span><span><GitBranch size={13} />{models.earth_net.training.real_feature_samples.train.toLocaleString("en")} fitting samples</span></div><small>Targets are rule-derived, so the scores measure fidelity rather than independently observed forecast accuracy.</small></div>;
}
