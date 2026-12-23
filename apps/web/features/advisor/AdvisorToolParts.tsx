"use client";

import type { DynamicToolUIPart, SourceUrlUIPart, ToolUIPart } from "ai";
import { ChevronDown, TrendingDown, TrendingUp, Minus } from "lucide-react";
import { Tool, ToolHeader, ToolContent, ToolOutput } from "@/features/farming/ai-elements/tool";
import { useI18n } from "@/features/farming/lib/useI18n";
import { cn } from "@/lib/utils";

interface AdvisorToolPartProps {
  part: ToolUIPart | DynamicToolUIPart;
}

const TOOL_LABELS: Record<string, { en: string; my: string }> = {
  get_district_forecast: {
    en: "District risk & weather",
    my: "ခရိုင်အန္တရာယ်နှင့် ရာသီဥတု",
  },
  get_region_forecast: {
    en: "Regional outlook",
    my: "တိုင်းဒေသကြီး ခန့်မှန်းချက်",
  },
  get_national_summary: {
    en: "National summary",
    my: "အမျိုးသား အကျဉ်းချုပ်",
  },
  recommend_crops: {
    en: "Crop recommendations",
    my: "သီးနှံအကြံပြုချက်များ",
  },
  get_crop_prices: {
    en: "WFP crop prices",
    my: "WFP သီးနှံဈေးနှုန်းများ",
  },
  get_hazard_context: {
    en: "Earthquake & cyclone history",
    my: "ငလျင်နှင့် မုန်တိုင်းမှတ်တမ်း",
  },
  get_observations: {
    en: "Satellite observations",
    my: "ဂြိုဟ်တု လေ့လာတွေ့ရှိချက်",
  },
  get_official_reports: {
    en: "DMH & MOI official reports",
    my: "DMH နှင့် MOI တရားဝင်အစီရင်ခံစာ",
  },
  get_model_card: {
    en: "Model card & metrics",
    my: "မော်ဒယ်အချက်အလက်နှင့် တိကျမှု",
  },
  list_datasets: {
    en: "Dataset catalog",
    my: "ဒေတာရင်းမြစ် စာရင်း",
  },
};

function toolNameOf(part: ToolUIPart | DynamicToolUIPart): string {
  if (part.type === "dynamic-tool") return part.toolName;
  return part.type.startsWith("tool-") ? part.type.slice("tool-".length) : part.type;
}

function asObj(v: unknown): Record<string, unknown> | null {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

function num(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function riskTone(score: number | null): string {
  if (score === null) return "border-line bg-panel-2 text-muted";
  if (score >= 75) return "border-critical-line bg-critical-soft text-critical-strong";
  if (score >= 55) return "border-hazard-line bg-hazard-soft text-hazard-strong";
  if (score >= 35) return "border-water/40 bg-water-soft text-water";
  return "border-ok/40 bg-ok-soft text-ok";
}

function renderSummaryCard(toolName: string, raw: unknown, lang: "en" | "my") {
  const data = asObj(raw);
  if (!data) return null;
  const my = lang === "my";

  if (toolName === "get_district_forecast") {
    const d = asObj(data["district"]);
    if (!d) return null;
    const comp = asObj(d["composite"]);
    const haz = asObj(d["hazard"]);
    const crop = asObj(d["crop"]);
    const rain = asObj(data["rainfall"]);
    const score = num(comp?.["score"]);
    const cci = num(crop?.["cci"]);
    const rainMm = num(rain?.["rain_mm"]);
    return (
      <div className="space-y-2 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold text-foreground">{String(d["name"] ?? "")}</span>
          {score !== null && (
            <span className={cn("rounded-full border px-2 py-0.5 font-mono text-[11px]", riskTone(score))}>
              {my ? "အန္တရာယ်" : "Risk"} {score.toFixed(0)}/100
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {haz &&
            (["flood", "drought", "cyclone", "pest"] as const).map((k) => {
              const s = num(haz[k]);
              if (s === null) return null;
              return (
                <span key={k} className={cn("rounded border px-2 py-0.5 font-mono text-[11px]", riskTone(s))}>
                  {k}: {s.toFixed(0)}
                </span>
              );
            })}
          {cci !== null && (
            <span className="rounded border border-agri-line bg-agri-soft px-2 py-0.5 font-mono text-[11px] text-agri-strong">
              CCI {cci.toFixed(0)}
            </span>
          )}
          {rainMm !== null && (
            <span className="rounded border border-water/40 bg-water-soft px-2 py-0.5 font-mono text-[11px] text-water">
              16d {rainMm.toFixed(0)} mm
            </span>
          )}
        </div>
      </div>
    );
  }

  if (toolName === "get_region_forecast") {
    const comp = asObj(data["composite"]);
    const crop = asObj(data["crop"]);
    const yld = asObj(data["yield"]);
    const rain = asObj(data["rainfall"]);
    const score = num(comp?.["score"]);
    const cci = num(crop?.["cci"]);
    const tHa = num(yld?.["t_per_ha"]);
    const rainMm = num(rain?.["rain_mm"]);
    return (
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="font-semibold text-foreground">{String(data["name"] ?? data["region"] ?? "")}</span>
        {score !== null && (
          <span className={cn("rounded-full border px-2 py-0.5 font-mono text-[11px]", riskTone(score))}>
            {my ? "အန္တရာယ်" : "Risk"} {score.toFixed(0)}/100
          </span>
        )}
        {cci !== null && (
          <span className="rounded border border-agri-line bg-agri-soft px-2 py-0.5 font-mono text-[11px] text-agri-strong">
            CCI {cci.toFixed(0)}
          </span>
        )}
        {tHa !== null && (
          <span className="rounded border border-line bg-panel-2 px-2 py-0.5 font-mono text-[11px] text-foreground">
            {tHa.toFixed(2)} t/ha
          </span>
        )}
        {rainMm !== null && (
          <span className="rounded border border-water/40 bg-water-soft px-2 py-0.5 font-mono text-[11px] text-water">
            16d {rainMm.toFixed(0)} mm
          </span>
        )}
      </div>
    );
  }

  if (toolName === "get_national_summary") {
    const nat = asObj(data["national"]);
    const alerts = Array.isArray(data["alerts"]) ? (data["alerts"] as Record<string, unknown>[]) : [];
    const cci = num(nat?.["mean_cci"]);
    const elevated = num(nat?.["districts_elevated"]);
    return (
      <div className="space-y-2 text-xs">
        <div className="flex flex-wrap gap-2">
          {cci !== null && (
            <span className="rounded border border-agri-line bg-agri-soft px-2 py-0.5 font-mono text-[11px] text-agri-strong">
              {my ? "ပျမ်းမျှ CCI" : "Mean CCI"} {cci.toFixed(1)}
            </span>
          )}
          {elevated !== null && (
            <span className="rounded border border-hazard-line bg-hazard-soft px-2 py-0.5 font-mono text-[11px] text-hazard-strong">
              {elevated} {my ? "သတိပေးခရိုင်" : "districts elevated+"}
            </span>
          )}
        </div>
        {alerts.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {alerts.slice(0, 3).map((a, i) => (
              <span
                key={i}
                className={cn("rounded border px-2 py-0.5 text-[11px]", riskTone(num(a["score"])))}
              >
                {String(a["district"] ?? "")}: {String(a["hazard"] ?? "")} {num(a["score"])?.toFixed(0) ?? ""}
              </span>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (toolName === "recommend_crops") {
    const recs = Array.isArray(data["recommendations"])
      ? (data["recommendations"] as Record<string, unknown>[]).slice(0, 5)
      : [];
    if (!recs.length) return null;
    return (
      <div className="flex flex-wrap gap-1.5 text-xs">
        {recs.map((rec, i) => {
          const fit = String(rec["fit"] ?? "");
          const label = my ? String(rec["crop_my"] ?? rec["crop"] ?? "") : String(rec["crop"] ?? "");
          const score = num(rec["score"]);
          return (
            <span
              key={i}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px]",
                fit === "recommended"
                  ? "border-ok/40 bg-ok-soft text-ok"
                  : fit === "caution"
                    ? "border-hazard-line bg-hazard-soft text-hazard-strong"
                    : "border-line bg-panel-2 text-foreground",
              )}
            >
              <strong className="font-semibold">
                {i + 1}. {label}
              </strong>
              {score !== null && <span className="font-mono opacity-80">{score.toFixed(0)}</span>}
            </span>
          );
        })}
      </div>
    );
  }

  if (toolName === "get_crop_prices") {
    const series = Array.isArray(data["series"])
      ? (data["series"] as Record<string, unknown>[]).slice(0, 4)
      : [];
    if (!series.length) return null;
    return (
      <div className="grid gap-1.5 text-xs">
        {series.map((row, i) => {
          const latest = num(row["latest_mmk_per_t"]) ?? num(row["latest"]);
          const pct = num(row["trend_pct_3m"]) ?? num(row["change_3m_pct"]);
          const trend = String(row["trend"] ?? (pct !== null ? (pct > 2 ? "rising" : pct < -2 ? "falling" : "stable") : "stable"));
          const label = my ? String(row["crop_my"] ?? row["crop"] ?? "") : String(row["crop"] ?? "");
          return (
            <div key={i} className="flex flex-wrap items-center justify-between gap-2 rounded border border-line bg-panel-2/60 px-2.5 py-1.5">
              <span>
                <strong className="text-foreground">{label}</strong>
                {row["region"] ? <span className="text-muted-foreground"> · {String(row["region"])}</span> : null}
              </span>
              <span className="flex items-center gap-2 font-mono text-[11px]">
                {latest !== null && <span>{Math.round(latest).toLocaleString()} MMK/t</span>}
                <span
                  className={cn(
                    "inline-flex items-center gap-0.5 rounded px-1.5 py-0.5",
                    trend === "rising"
                      ? "bg-agri-soft text-agri-strong"
                      : trend === "falling"
                        ? "bg-critical-soft text-critical-strong"
                        : "bg-panel text-muted",
                  )}
                >
                  {trend === "rising" ? (
                    <TrendingUp className="size-3" />
                  ) : trend === "falling" ? (
                    <TrendingDown className="size-3" />
                  ) : (
                    <Minus className="size-3" />
                  )}
                  {pct !== null ? `${pct > 0 ? "+" : ""}${pct.toFixed(1)}%` : trend}
                </span>
              </span>
            </div>
          );
        })}
      </div>
    );
  }

  if (toolName === "farmObservations") {
    const days = Array.isArray(data["days"]) ? (data["days"] as Record<string, unknown>[]) : [];
    const latest = days.at(-1);
    const top = num(latest?.["top"]);
    const root = num(latest?.["root"]);
    const rainSum = days.reduce((s, d) => s + (num(d["rain"]) ?? 0), 0);
    const temps = days.map((d) => num(d["temp"])).filter((x): x is number => x !== null);
    const meanTemp = temps.length ? temps.reduce((a, b) => a + b, 0) / temps.length : null;
    if (!latest) return null;
    return (
      <div className="space-y-2 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold text-foreground">{String(data["district"] ?? "NASA POWER")}</span>
          <span className="font-mono text-[11px] text-muted-foreground">{String(latest["date"] ?? "")}</span>
        </div>
        {[
          { label: my ? "မျက်နှာပြင် အစိုဓာတ်" : "Surface wetness", value: top },
          { label: my ? "အမြစ်ဇုန် အစိုဓာတ်" : "Root-zone wetness", value: root },
        ].map(
          (row) =>
            row.value !== null && (
              <div key={row.label} className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-muted-foreground">{row.label}</span>
                  <span className="font-mono text-foreground">{row.value.toFixed(2)} (0–1)</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-panel-3">
                  <div
                    className="h-full rounded-full bg-water transition-all"
                    style={{ width: `${Math.max(2, Math.min(100, row.value * 100))}%` }}
                  />
                </div>
              </div>
            ),
        )}
        <div className="flex flex-wrap gap-2 font-mono text-[11px] text-muted-foreground">
          <span>7d rain: {rainSum.toFixed(1)} mm</span>
          {meanTemp !== null && <span>7d temp: {meanTemp.toFixed(1)} °C</span>}
        </div>
      </div>
    );
  }

  if (toolName === "get_model_card") {
    const model = asObj(data["earth_net_model"]);
    const metrics = asObj(model?.["test_metrics"]);
    const scoreMae = num(metrics?.["score_mae"]);
    const yieldMae = num(metrics?.["yield_mae_t_per_ha"]);
    if (!metrics) return null;
    return (
      <div className="space-y-2 text-xs">
        <span className="font-semibold text-foreground">EarthNet v1 · {my ? "တိုင်းနှင့် ခရိုင် ခန့်မှန်းချက်" : "regional & district inference"}</span>
        <div className="flex flex-wrap gap-1.5 font-mono text-[11px]">
          {scoreMae !== null && <span className="rounded border border-accent-line bg-accent-soft px-2 py-0.5 text-accent-strong">Score MAE {scoreMae.toFixed(3)} / 100</span>}
          {yieldMae !== null && <span className="rounded border border-agri-line bg-agri-soft px-2 py-0.5 text-agri-strong">Yield MAE {yieldMae.toFixed(4)} t/ha</span>}
        </div>
        <p className="text-[11px] text-muted-foreground">{my ? "လေ့ကျင့်ရာတွင် မပါဝင်သောဒေသများမှ domain reference နှင့် နှိုင်းယှဉ်ထားသော တိကျမှုဖြစ်သည်။" : "Agreement with the domain reference on regions excluded from training."}</p>
      </div>
    );
  }

  if (toolName === "list_datasets") {
    const datasets = Array.isArray(data["datasets"])
      ? (data["datasets"] as Record<string, unknown>[]).slice(0, 5)
      : [];
    const total = num(data["total_catalogued"]) ?? datasets.length;
    return (
      <div className="space-y-1.5 text-xs">
        <span className="font-mono text-[11px] text-muted-foreground">
          {total} {my ? "ဒေတာအစုများ" : "catalogued datasets"}
        </span>
        <div className="flex flex-wrap gap-1.5">
          {datasets.map((d, i) => (
            <span key={i} className="rounded border border-line bg-panel-2 px-2 py-0.5 text-[11px]">
              {String(d["id"] ?? "")}
            </span>
          ))}
        </div>
      </div>
    );
  }

  if (toolName === "get_hazard_context") {
    const count = num(data["earthquake_count_since_2000"]);
    const quakes = Array.isArray(data["earthquakes_recent"])
      ? (data["earthquakes_recent"] as Record<string, unknown>[]).slice(0, 2)
      : [];
    return (
      <div className="space-y-1.5 text-xs">
        {count !== null && (
          <span className="font-mono text-[11px] text-hazard-strong">
            {count.toLocaleString()} {my ? "ငလျင်မှတ်တမ်း (၂၀၀၀+)" : "earthquakes (2000+)"}
          </span>
        )}
        {quakes.map((q, i) => (
          <p key={i} className="text-[11px] text-muted-foreground">
            M {num(q["magnitude"])?.toFixed(1) ?? "?"} · {String(q["place"] ?? "")} ({String(q["date"] ?? "")})
          </p>
        ))}
      </div>
    );
  }

  if (toolName === "get_official_reports") {
    const stations = Array.isArray(data["stations_cm"]) ? data["stations_cm"].length : 0;
    const pubs = Array.isArray(data["publications"])
      ? (data["publications"] as Record<string, unknown>[]).slice(0, 3)
      : [];
    return (
      <div className="space-y-1.5 text-xs">
        <span className="font-mono text-[11px] text-muted-foreground">
          {stations} {my ? "မြစ်ရေစခန်း" : "river stations"} · {pubs.length} {my ? "ထုတ်ပြန်ချက်" : "bulletins"}
        </span>
        {pubs.map((p, i) => (
          <p key={i} className="truncate text-[11px]">
            {typeof p["url"] === "string" ? (
              <a href={p["url"]} target="_blank" rel="noreferrer" className="text-primary underline">
                {String(p["title"] ?? p["url"])}
              </a>
            ) : (
              String(p["title"] ?? "")
            )}
          </p>
        ))}
      </div>
    );
  }

  return null;
}

/**
 * Renders one streamed tool invocation with an accurate EN/MY title, a compact
 * structured summary card for SountKyi/NASA tools, and a collapsed Raw JSON
 * disclosure.
 */
export function AdvisorToolPart({ part }: AdvisorToolPartProps) {
  const { t, language } = useI18n();
  const name = toolNameOf(part);
  const label =
    name === "farmObservations"
      ? t("advisor.tool.nasa")
      : (TOOL_LABELS[name]?.[language] ?? name.replace(/_/g, " "));
  const summaryCard =
    part.state === "output-available" ? renderSummaryCard(name, part.output, language) : null;

  return (
    <div>
      <Tool defaultOpen={false}>
        {part.type === "dynamic-tool" ? (
          <ToolHeader type="dynamic-tool" toolName={label} state={part.state} title={label} />
        ) : (
          <ToolHeader type={part.type} state={part.state} title={label} />
        )}
        <ToolContent className="space-y-3 p-3">
          {summaryCard}
          {part.state === "output-error" ? (
            <ToolOutput output={undefined} errorText={part.errorText} />
          ) : part.state === "output-available" ? (
            summaryCard ? (
              <details className="group rounded border border-line/70 bg-panel/60 px-2.5 py-1.5">
                <summary className="flex cursor-pointer list-none items-center justify-between text-[11px] font-medium text-muted-foreground">
                  <span>{language === "my" ? "Raw JSON ကြည့်ရန်" : "Raw JSON"}</span>
                  <ChevronDown className="size-3.5 transition-transform group-open:rotate-180" />
                </summary>
                <div className="mt-2">
                  <ToolOutput output={part.output} errorText={undefined} />
                </div>
              </details>
            ) : (
              <ToolOutput output={part.output} errorText={undefined} />
            )
          ) : null}
        </ToolContent>
      </Tool>
    </div>
  );
}

/** Inline citation link for a streamed source-url part. */
export function AdvisorSourceUrlPart({ part }: { part: SourceUrlPart }) {
  return (
    <a href={part.url} target="_blank" rel="noreferrer" className="text-primary underline">
      {part.title}
    </a>
  );
}

type SourceUrlPart = SourceUrlUIPart;
