"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowUpRight, Check, Database, Download, ExternalLink, FileJson, Globe2, Search, ShieldCheck } from "lucide-react";
import { usePublicJson } from "@/lib/data/hooks";
import type { DataKind } from "@/lib/data/types";
import "../national/national-experience.css";
import "./data.css";

interface DatasetEntry {
  id: string;
  name: string;
  provider?: string;
  source_url?: string;
  license?: string;
  attribution?: string;
  acquired_at?: string | string[] | null;
  retrieved_at?: string;
  resolution?: string | null;
  data_kind?: DataKind;
  coverage?: string;
  used_in?: string[];
  note?: string;
  cached?: boolean;
}
interface Catalog { generated_at: string; datasets: DatasetEntry[] }

const nationwideIds = new Set(["nasa-gibs-viirs", "geoboundaries-mmr", "sountkyi-earthnet", "open-meteo-national", "usgs-earthquake-catalog", "firms-viirs-fires", "sountkyi-national-params", "wfp-food-prices"]);
const manifests: Record<string, string> = {
  "nasa-gibs-viirs": "/data/national/viirs/index.json",
  "geoboundaries-mmr": "/data/national/myanmar-districts.geojson",
  "sountkyi-earthnet": "/data/earthnet.json",
  "open-meteo-national": "/data/national/predictions.json",
  "usgs-earthquake-catalog": "/data/national/hazards.json",
  "firms-viirs-fires": "/data/national/hazards.json",
  "sountkyi-national-params": "/data/models.json",
  "wfp-food-prices": "/data/farmer/prices.json",
};
function category(dataset: DatasetEntry): string {
  const id = dataset.id;
  if (id.includes("earthnet") || id.includes("params")) return "models";
  if (id.includes("meteo")) return "climate";
  if (id.includes("wfp")) return "agriculture";
  if (id.includes("geo")) return "boundaries";
  return "satellite";
}
function hrefFor(used: string): string {
  if (used.includes("farmer") || used.includes("crop recommendations")) return "/farmer/prices";
  if (used.includes("agriculture")) return "/agriculture";
  if (used.includes("hazard") || used.includes("seismic") || used.includes("wildfire")) return "/disasters";
  if (used.includes("investigation")) return "/investigations";
  if (used.includes("simulation")) return "/simulation";
  if (used.includes("explore") || used.includes("viirs")) return "/explore";
  if (used.includes("engine") || used.includes("training") || used.includes("earthnet")) return "/engine";
  return "/overview";
}

export function DataClient() {
  const catalog = usePublicJson<Catalog>("/data/datasets.json");
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("all");
  const datasets = useMemo(() => catalog.data?.datasets.filter((dataset) => nationwideIds.has(dataset.id)) ?? [], [catalog.data]);
  const filtered = datasets.filter((dataset) => (group === "all" || category(dataset) === group) && `${dataset.id} ${dataset.name} ${dataset.provider ?? ""} ${dataset.coverage ?? ""}`.toLowerCase().includes(query.toLowerCase()));
  const exportCatalog = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify({ generatedAt: catalog.data?.generated_at, datasets: filtered }, null, 2)], { type: "application/json" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "sountkyi-national-data-catalogue.json";
    anchor.click();
    URL.revokeObjectURL(url);
  };
  return <div className="national-experience data-page">
    <header className="national-page-header"><div><p className="national-eyebrow"><Database size={14} />CONNECTED DATA · DOCUMENTED PROVENANCE</p><h1>Every layer has <em>a story.</em></h1><p>Explore the nationwide climate, satellite, boundary, agriculture and model data behind SountKyi. Inspect its coverage, resolution, licence and role in the platform.</p></div><button className="national-button" onClick={exportCatalog}><Download size={14} />Export catalogue</button></header>
    <section className="data-kpis"><div><Globe2 size={18} /><span>National coverage</span><strong>14 <small>states & regions</small></strong></div><div><Database size={18} /><span>District intelligence</span><strong>74 <small>districts</small></strong></div><div><FileJson size={18} /><span>Earth observations</span><strong>36 <small>monthly VIIRS series</small></strong></div><div><ShieldCheck size={18} /><span>Connected catalogues</span><strong>{datasets.length} <small>documented datasets</small></strong></div></section>
    <div className="data-catalogue-toolbar"><label><Search size={15} /><input aria-label="Search datasets" placeholder="Search sources, providers, coverage…" value={query} onChange={(event) => setQuery(event.target.value)} /></label><div role="group" aria-label="Dataset category">{["all", "climate", "satellite", "agriculture", "boundaries", "models"].map((id) => <button type="button" key={id} aria-pressed={group === id} onClick={() => setGroup(id)}>{id === "all" ? "All data" : id[0].toUpperCase() + id.slice(1)}</button>)}</div></div>
    {catalog.isError ? <div className="data-empty"><h2>Unable to read the data catalogue</h2><button className="national-button" onClick={() => void catalog.refetch()}>Reload catalogue</button></div> : !catalog.data ? <div className="data-empty">Loading national datasets…</div> : <section className="data-grid">{filtered.map((dataset) => <article className="data-card" key={dataset.id} id={dataset.id}><header><div><span className="data-category">{category(dataset)}</span><span className="data-kind">{dataset.data_kind ?? "observed"}</span></div><span className="data-cached"><Check size={11} />Cached</span></header><h2>{dataset.name}</h2><p className="data-provider">{dataset.provider}</p><p className="data-description">{dataset.note || dataset.coverage}</p><dl><div><dt>Coverage</dt><dd>{dataset.coverage ?? "Nationwide"}</dd></div><div><dt>Resolution</dt><dd>{dataset.resolution || "See source metadata"}</dd></div><div><dt>Acquired</dt><dd>{Array.isArray(dataset.acquired_at) ? dataset.acquired_at.join(" / ") : dataset.acquired_at || "Continuous archive"}</dd></div><div><dt>Retrieved</dt><dd>{dataset.retrieved_at || catalog.data.generated_at.slice(0, 10)}</dd></div></dl><div className="data-used-in"><span>Used in</span><div>{dataset.used_in?.filter((used) => !used.startsWith("bago") && !used.startsWith("magway")).map((used) => <Link key={used} href={hrefFor(used)}>{used}<ArrowUpRight size={10} /></Link>)}</div></div><details className="data-license"><summary>Licence & attribution<ArrowUpRight size={12} /></summary><p>{dataset.license || "Provider terms retained in the source catalogue."}</p><p>{dataset.attribution}</p></details><footer>{manifests[dataset.id] && <a href={manifests[dataset.id]} download><FileJson size={13} />Cached manifest</a>}{dataset.source_url?.startsWith("http") && <a href={dataset.source_url} target="_blank" rel="noopener noreferrer">Original source<ExternalLink size={12} /></a>}</footer></article>)}</section>}
    {!filtered.length && catalog.data && <div className="data-empty"><Search size={25} /><h2>No datasets match this search</h2><button className="national-button" onClick={() => { setQuery(""); setGroup("all"); }}>Clear filters</button></div>}
    <footer className="national-data-footer"><ShieldCheck size={14} /><span>Provider, licence, acquisition date and resolution stay attached to every source.</span><span>Catalogue generated {catalog.data?.generated_at.slice(0, 10)}</span></footer>
  </div>;
}
