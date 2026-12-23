"use client";
import Link from "next/link";
import { useState, useEffect } from "react";
import { usePublicJson } from "@/lib/data/hooks";
import type { NationalPredictions, DistrictPrediction } from "@/lib/data/types";
import { readStorage, writeStorage } from "@/lib/storage";
import { useScope, type Snapshot } from "./Scope";
import { useOfficial } from "./OfficialPanel";
import { SatellitePanel } from "./SatellitePanel";
import { useLocalWeather } from "./useLocalWeather";
import { regionalOutlook } from "@/lib/data/weather";
import { type Satellite, vegetationTrend } from "@/lib/data/satellite";
import { useInvestigations } from "@/lib/investigations";

type Props = {
  page: string;
  name: string;
  rows: DistrictPrediction[];
  data: NationalPredictions;
  my: boolean;
  regionMy: string;
};
type Note = {
  id: string;
  area: string;
  district: string;
  name: string;
  date: string;
  note: string;
  comparison?: Snapshot;
  status: string;
};
const store = "regional-notes-v1";
function download(name: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function WorkspaceTools({ page, name, rows, data, my, regionMy }: Props) {
  const { area, district, choose, snapshot, record } = useScope();
  const [notes, setNotes] = useState<Note[]>([]),
    [text, setText] = useState(""),
    [title, setTitle] = useState(""),
    [reviewer, setReviewer] = useState(""),
    [rain, setRain] = useState<number | null>(null);
  const current = snapshot?.scope === rows.map((r) => r.id).join(",") ? snapshot : undefined;
  const [product, setProduct] = useState<"flood" | "ndvi">(current?.kind ?? "flood");
  const { list: legacy } = useInvestigations([]);
  const { items, rivers, stations, agro } = useOfficial(area, regionMy, my);
  const meta = usePublicJson<Satellite>("/data/national/viirs/index.json").data;
  const history = meta
    ? vegetationTrend(
        meta,
        rows.map((d) => d.id),
      )
    : [];
  const parent = area === "naypyitaw" ? "mandalay" : area;
  const weather = useLocalWeather(parent || undefined);
  const tr = (a: string, b: string) => (my ? b : a);
  useEffect(() => {
    setNotes(readStorage(store, []));
    const reset = () => setNotes([]);
    window.addEventListener("sountkyi:reset", reset);
    return () => window.removeEventListener("sountkyi:reset", reset);
  }, []);
  useEffect(() => {
    setTitle("");
    setRain(null);
    setText("");
  }, [area, district]);
  const save = (next: Note[]) => {
    writeStorage(store, next);
    setNotes(next);
  };
  const relevant = notes.filter(
    (n) => (!area || n.area === area) && (!district || n.district === district),
  );
  const filename = district || area || "myanmar";
  const heading = title || name + " · " + data.anchor_date;
  const summary = {
    title: heading,
    reviewer,
    area,
    district,
    model_date: data.anchor_date,
    satellite_comparison: current?.kind === product ? current : undefined,
    districts: rows,
    cropland_ndvi: history,
    dmh_agromet: agro,
    stations_cm: { day: rivers?.day, source: rivers?.url, stations },
    releases: items,
    notes: relevant,
  };
  const sources = [
    [
      "Myanmar DMH",
      tr("River observations and 24-hour forecasts", "မြစ်ရေနှင့် ၂၄ နာရီခန့်မှန်းချက်"),
      rivers?.url ?? "https://www.moezala.gov.mm/en/daily-water-level-forecast",
      rivers?.day,
    ],
    [
      "Myanmar DMH",
      tr("Weather, floods and agricultural bulletins", "မိုးလေဝသ၊ ရေကြီးမှုနှင့် စိုက်ပျိုးရေးသတင်း"),
      "https://www.moezala.gov.mm/en/agro-met-bulletin",
      items.find((n) => n.category === "agro-met-bulletin")?.date,
    ],
    [
      "Ministry of Information",
      tr("Agriculture and hazard news", "စိုက်ပျိုးရေးနှင့် ဘေးသတင်း"),
      "https://www.moi.gov.mm/moi:eng/news",
      items.find((n) => n.source === "MOI")?.date,
    ],
    ["NASA GIBS", "VIIRS · NDVI / Flood · MODIS IGBP", "/data/national/viirs/index.json", meta?.dates[0]],
    [
      "ERA5 · Open-Meteo",
      tr("Climate & weather", "ရာသီဥတု"),
      "/data/national/forecast.json",
      data.anchor_date,
    ],
    ["USGS", tr("Earthquake catalog", "ငလျင်မှတ်တမ်း"), "/data/national/hazards.json", ""],
    ["WFP", tr("Market prices", "ဈေးကွက်ဈေးနှုန်း"), "/data/farmer/prices.json", ""],
    [
      "SountKyi",
      tr("District models", "ခရိုင်မော်ဒယ်များ"),
      "/data/national/predictions.json",
      data.anchor_date,
    ],
  ];
  const modelTable = (
    <div className="panel overflow-auto p-4">
      <h2 className="mb-4 font-semibold">
        {name} · {data.anchor_date}
      </h2>
      <table className="w-full whitespace-nowrap text-right text-xs tabular-nums">
        <thead>
          <tr>
            {[
              tr("District", "ခရိုင်"),
              ...data.hazards.map((h) => (my ? h.label_my : h.label)),
              "CCI",
              "t/ha",
              "t",
            ].map((v) => (
              <th key={v} className="px-2 py-3 first:text-left">
                {v}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((d) => (
            <tr className="border-t border-line" key={d.id}>
              <td className="py-3 text-left">{d.name}</td>
              {data.hazards.map((h) => (
                <td key={h.id} className="px-2">
                  {d.hazard[h.id]}
                </td>
              ))}
              <td>{d.crop.cci}</td>
              <td>{d.yield.t_per_ha}</td>
              <td>{d.yield.production_t.toLocaleString("en")}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
  if (page === "data")
    return (
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {sources.map(([source, label, url, date]) => (
          <a
            key={url}
            href={url}
            target="_blank"
            rel="noreferrer"
            className="panel p-5 hover:border-accent"
          >
            <span className="text-xs text-accent-strong">{source} ↗</span>
            <h2 className="mt-2 font-semibold">{label}</h2>
            <p className="mt-2 text-xs text-muted">{date}</p>
          </a>
        ))}
      </div>
    );
  if (page === "engine")
    return (
      <>
        <section className="panel p-5">
          <h2 className="mb-2 font-semibold">
            {tr("Model inputs & calculations", "မော်ဒယ်ဒေတာနှင့် တွက်ချက်နည်း")}
          </h2>
          {Object.entries(data.methods).map(([key, method]) => (
            <details className="border-b border-line py-3 text-sm" key={key}>
              <summary className="cursor-pointer font-medium capitalize">{key}</summary>
              <p className="mt-2 text-muted">{method}</p>
            </details>
          ))}
        </section>
        {modelTable}
      </>
    );
  if (page === "simulation") {
    const mm = rain ?? weather?.total ?? 0;
    return (
      <section className="panel p-5">
        <h2 className="text-lg font-semibold">
          {tr("Rainfall scenario · 16 days", "၁၆ ရက် မိုးရေချိန်ပြောင်းလဲမှု")}
        </h2>
        <p className="my-3 text-sm text-muted">
          {tr(
            "Regional outlook · adjust rainfall to compare flood and drought scores with the baseline.",
            "ဒေသအလိုက် ရေလွှမ်းနှင့် မိုးခေါင်အမှတ်များကို မိုးရေချိန်ပြောင်း၍ နှိုင်းယှဉ်ပါ။",
          )}
        </p>
        <div className="flex flex-wrap items-center gap-4">
          <input
            aria-label="mm"
            type="range"
            min="0"
            max={Math.max(500, Math.ceil(weather?.total ?? 0))}
            value={mm}
            step="0.1"
            onChange={(e) => setRain(Number(e.target.value))}
            className="w-1/2 accent-teal-500"
          />
          <strong>{mm} mm</strong>
          <button className="obs-button" onClick={() => setRain(null)}>
            {tr("Reset", "ပြန်စရန်")}
          </button>
        </div>
        {data.regions
          .filter((r) => !parent || parent === r.id)
          .map((r) => {
            const projected = regionalOutlook(r.outlook, weather)[0],
              base = projected.base;
            if (!base) return null;
            const normalized = Math.max(1, (base.rain * 16) / 30);
            const score = (k: "flood" | "drought") =>
              Math.min(
                100,
                base[k] + 20 * Math.min(1.5, Math.max(0, (mm / normalized - 1) * (k === "flood" ? 1 : -1))),
              );
            return (
              <div className="mt-3 grid gap-2 border-t border-line pt-3 text-sm sm:grid-cols-3" key={r.id}>
                <b>
                  {my ? r.name_my : r.name} · {projected.month}
                </b>
                <span>
                  {tr("Flood", "ရေလွှမ်း")} {projected.flood.toFixed(1)} → {score("flood").toFixed(1)}
                </span>
                <span>
                  {tr("Drought", "မိုးခေါင်")} {projected.drought.toFixed(1)} →{" "}
                  {score("drought").toFixed(1)}
                </span>
              </div>
            );
          })}
        <p className="mt-4 text-xs text-muted">{data.methods.outlook}</p>
      </section>
    );
  }
  const noteList = (
    <div className="grid gap-3">
      {relevant.map((n) => (
        <article key={n.id} className="panel p-4">
          <div className="flex flex-wrap justify-between gap-3">
            <button
              className="text-accent-strong"
              onClick={() => {
                choose(n.area, n.district);
                record(n.comparison);
                if (n.comparison) setProduct(n.comparison.kind);
              }}
            >
              {n.name} · {n.date}
            </button>
            <select
              aria-label={tr("Status", "အခြေအနေ")}
              className="obs-select"
              value={n.status}
              onChange={(e) =>
                save(notes.map((x) => (x.id === n.id ? { ...x, status: e.target.value } : x)))
              }
            >
              {["Draft", "In review", "Reviewed"].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </div>
          <p className="mt-3 whitespace-pre-wrap break-words">{n.note}</p>
          {n.comparison && (
            <p className="mt-2 text-xs text-muted">
              VIIRS · {n.comparison.start} → {n.comparison.end} ·{" "}
              {Object.entries(n.comparison.metrics)
                .map(([k, v]) => k + " " + v)
                .join(" · ")}
            </p>
          )}
        </article>
      ))}
    </div>
  );
  if (page === "investigations")
    return (
      <>
        <section className="panel p-5">
          <h2 className="font-semibold">
            {tr("New investigation", "လေ့လာမှုအသစ်")} · {name}
          </h2>
          <textarea
            className="obs-select my-4 w-full"
            rows={4}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={tr("Record a finding or a source…", "တွေ့ရှိချက် သို့မဟုတ် ရင်းမြစ်ရေးပါ…")}
          />
          <div className="flex gap-3">
            <button
              className="obs-button"
              disabled={!text.trim()}
              onClick={() => {
                save([
                  {
                    name,
                    area,
                    district,
                    note: text.trim(),
                    comparison: current,
                    id: crypto.randomUUID(),
                    status: "Draft",
                    date: new Date().toISOString().slice(0, 10),
                  },
                  ...notes,
                ]);
                setText("");
              }}
            >
              {tr("Save investigation", "သိမ်းရန်")}
            </button>
            <Link className="obs-button" href="/reports">
              {tr("Reports", "အစီရင်ခံစာ")}
            </Link>
          </div>
        </section>
        {noteList}
        {legacy.length > 0 && (
          <details>
            <summary>{tr("Earlier personal notes", "အရင်မှတ်စုများ")}</summary>
            {legacy.map((n) => (
              <p key={n.id}>
                {n.title} · {n.notes}
              </p>
            ))}
          </details>
        )}
      </>
    );
  return (
    <>
      <section className="panel p-5">
        <div className="flex flex-wrap gap-2 print:hidden">
          <input
            className="obs-select flex-1"
            aria-label="Title"
            placeholder={heading}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
          <input
            className="obs-select"
            placeholder={tr("Reviewer", "စိစစ်သူ")}
            value={reviewer}
            onChange={(e) => setReviewer(e.target.value)}
          />
          <button
            className="obs-button"
            onClick={() =>
              download(filename + ".json", JSON.stringify(summary, null, 2), "application/json")
            }
          >
            JSON
          </button>
          <button
            className="obs-button"
            onClick={() =>
              download(
                filename + ".csv",
                [
                  [
                    "district_id",
                    "district",
                    ...data.hazards.map((h) => h.id),
                    "cci",
                    "yield_t_ha",
                    "production_t",
                    "date",
                  ],
                  ...rows.map((d) => [
                    d.id,
                    d.name,
                    ...data.hazards.map((h) => d.hazard[h.id]),
                    d.crop.cci,
                    d.yield.t_per_ha,
                    d.yield.production_t,
                    data.anchor_date,
                  ]),
                ]
                  .map((r) => r.join(","))
                  .join("\n"),
                "text/csv",
              )
            }
          >
            CSV
          </button>
          <button className="obs-button" onClick={() => print()}>
            {tr("Print / PDF", "ပုံနှိပ် / PDF")}
          </button>
        </div>
        <h2 className="mt-4 font-semibold">
          {heading} · {reviewer}
        </h2>
        <div className="mt-3 flex gap-2">
          <button className="obs-button" onClick={() => setProduct("flood")}>
            {tr("Flood", "ရေလွှမ်း")}
          </button>
          <button className="obs-button" onClick={() => setProduct("ndvi")}>
            NDVI
          </button>
        </div>
      </section>
      <SatellitePanel ids={rows.map((d) => d.id)} kind={product} name={name} my={my} />
      {noteList}
      {modelTable}
    </>
  );
}
