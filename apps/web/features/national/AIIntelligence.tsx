"use client";

import { useMemo, useState } from "react";
import type { EChartsOption } from "echarts";
import { ArrowRight, BarChart3, CheckCircle2, Sparkles, TrendingUp } from "lucide-react";
import { EChart } from "@/components/charts/EChart";
import { Badge } from "@/components/ui/Badge";
import { baseTooltip, chartTheme } from "@/lib/charts/theme";
import type {
  DistrictPrediction,
  FactorContribution,
  HazardId,
  NationalPredictions,
  RegionPrediction,
} from "@/lib/data/types";
import { useLocale } from "@/lib/i18n";
import { usePrefs } from "@/stores/prefs";
import { useUI } from "@/stores/ui";
import { cn } from "@/lib/utils";

const FACTOR_COLORS = ["var(--accent)", "var(--water)", "var(--hazard)", "var(--agri)"];

const FACTOR_LABELS_MY: Record<string, string> = {
  soil_moisture_pct: "မြေဆီလွှာအစိုဓာတ် ရာခိုင်နှုန်း",
  rain90_pct: "၉၀ ရက်မိုးရေချိန် ရာခိုင်နှုန်း",
  temp_suit: "အပူချိန်သင့်လျော်မှု",
  thermal_favor: "အပူချိန်အားသာမှု",
  humid_days: "စိုထိုင်းသောနေ့ရက် (၃၀ ရက်)",
  crop_stress: "သီးနှံဖိစီးမှု (၁၀၀ − CCI)",
  rain30_pct: "၃၀ ရက်မိုးရေချိန် ရာခိုင်နှုန်း",
  flood_prone: "ရေကြီးလွင်ပြင်ပထဝီ",
  soil_sat: "မြေဆီလွှာပြည့်ဝမှု (API)",
  rain90_deficit: "၉၀ ရက်မိုးရေချိန်လိုအပ်ချက်",
  dry_days: "ခြောက်သွေ့ရက် (၃၀ ရက်)",
  et0_deficit: "ရေငွေ့ပျံမှုလိုငွေပြမှု",
  coastal: "ကမ်းရိုးတန်းထိတွေ့မှု",
  seasonality: "ရာသီအလိုက်လွှမ်းမိုးမှု",
  fault_proximity: "ပြတ်ရွေ့ကြောနီးကပ်မှု",
  catalog_density: "USGS ငလျင်သိပ်သည်းမှု",
  fire_prone: "မီးလောင်လွယ်မြေဖုံးလွှမ်းမှု",
  heat_days: "ပူပြင်းသောနေ့ရက် (၃၀ ရက်)",
  viirs_fires: "VIIRS မီးရှို့ထောက်လှမ်းမှု (၇ ရက်)",
  slope: "တောင်စောင်းအဆင့်အတန်း",
};

const HAZARD_LABELS_MY: Record<string, string> = {
  flood: "ရေလွှမ်းမိုးမှု",
  drought: "မိုးခေါင်မှု",
  cyclone: "မုန်တိုင်း",
  earthquake: "ငလျင်",
  wildfire: "တောမီး",
  landslide: "မြေပြိုမှု",
  pest: "ပိုးမွှား",
};

function factorLabel(f: FactorContribution, my: boolean): string {
  return my ? (FACTOR_LABELS_MY[f.key] ?? f.label) : f.label;
}

/**
 * SHAP-style additive factor attribution bar showing exact model term
 * contributions computed by scripts/data/build_national.py.
 */
export function DriverWaterfall({
  title,
  score,
  factors,
  confidencePct,
  methodNote,
  tone = "accent",
  compact = false,
}: {
  title: string;
  score: number;
  factors: FactorContribution[];
  confidencePct?: number;
  methodNote?: string;
  tone?: "accent" | "water" | "hazard" | "agri" | "critical";
  compact?: boolean;
}) {
  const locale = useLocale();
  const my = locale === "my";
  if (!factors || factors.length === 0) return null;
  const total = Math.max(
    score,
    factors.reduce((sum, f) => sum + Math.max(0, f.contribution), 0),
    1,
  );
  const topFactor = [...factors].sort((a, b) => b.contribution - a.contribution)[0];

  return (
    <div
      className={cn(
        "panel border border-line bg-panel",
        compact ? "p-3" : "p-4",
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="eyebrow !text-[0.625rem]">
            {my ? "မော်ဒယ် တွက်ချက်မှု အချက်အလက်" : "Model driver attribution"}
          </p>
          <h3 className={cn("mt-0.5 font-semibold text-ink-strong", compact ? "text-xs" : "text-sm")}>
            {title}
          </h3>
        </div>
        <div className="flex items-center gap-2">
          {confidencePct !== undefined && (
            <Badge tone="neutral" mono>
              {Math.round(confidencePct)}% {my ? "ယုံကြည်မှု" : "conf"}
            </Badge>
          )}
          <span
            className="telemetry text-sm font-semibold tabular-nums"
            style={{ color: `var(--${tone}-strong, var(--${tone}))` }}
          >
            {score.toFixed(1)}
            <span className="ml-0.5 text-[0.625rem] font-normal text-faint">/100</span>
          </span>
        </div>
      </div>

      {/* Stacked proportional attribution ribbon */}
      <div
        className="mt-3 flex h-2.5 w-full overflow-hidden rounded-full bg-panel-3"
        aria-label={title}
      >
        {factors.map((f, i) => {
          const pct = (Math.max(0, f.contribution) / total) * 100;
          if (pct <= 0.2) return null;
          return (
            <span
              key={f.key}
              style={{
                width: `${pct}%`,
                background: FACTOR_COLORS[i % FACTOR_COLORS.length],
              }}
              title={`${factorLabel(f, my)}: +${f.contribution.toFixed(1)} pts`}
            />
          );
        })}
      </div>

      {/* Per-factor contribution rows */}
      <div className={cn("mt-3 grid gap-2", compact ? "gap-1.5" : "gap-2")}>
        {factors.map((f, i) => {
          const pct = Math.min(100, (Math.max(0, f.contribution) / 60) * 100);
          return (
            <div key={f.key} className="grid grid-cols-[minmax(0,1fr)_5.5rem_3.4rem] items-center gap-2 text-xs">
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ background: FACTOR_COLORS[i % FACTOR_COLORS.length] }}
                  aria-hidden
                />
                <span className="truncate text-ink">{factorLabel(f, my)}</span>
                {f.value && (
                  <span className="hidden truncate text-[0.6875rem] text-faint sm:inline">
                    ({f.value})
                  </span>
                )}
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-panel-3">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${pct}%`,
                    background: FACTOR_COLORS[i % FACTOR_COLORS.length],
                  }}
                />
              </div>
              <span className="telemetry text-right text-[0.6875rem] font-semibold tabular-nums text-ink-strong">
                +{f.contribution.toFixed(1)}
              </span>
            </div>
          );
        })}
      </div>

      {(topFactor || methodNote) && (
        <p className="mt-2.5 border-t border-line/70 pt-2 text-[0.6875rem] leading-relaxed text-muted">
          {topFactor && (
            <>
              <span className="font-medium text-ink">
                {my ? "အဓိကသက်ရောက်မှု: " : "Primary driver: "}
              </span>
              {factorLabel(topFactor, my)} (+{topFactor.contribution.toFixed(1)} pts)
              {methodNote ? " · " : ""}
            </>
          )}
          {methodNote}
        </p>
      )}
    </div>
  );
}

/**
 * Ambient AI Situation Brief shown at the top of key analytical pages.
 * Synthesizes real model predictions and launches the DeepSeek Analyst seeded
 * with the active region/district context.
 */
export function AISituationBrief({
  predictions,
  region,
  district,
  focusLabel,
  className,
}: {
  predictions: NationalPredictions;
  region?: RegionPrediction | null;
  district?: DistrictPrediction | null;
  focusLabel?: string;
  className?: string;
}) {
  const locale = useLocale();
  const my = locale === "my";
  const openAnalystWithPrompt = useUI((s) => s.openAnalystWithPrompt);

  const summary = useMemo(() => {
    if (district) {
      const topHaz = district.composite.top as HazardId;
      const topLabel = my ? (HAZARD_LABELS_MY[topHaz] ?? topHaz) : topHaz;
      const topFactor = district.top_factors?.hazard?.[0];
      return {
        scopeName: focusLabel || district.name,
        headline: my
          ? `${district.name} တွင် ${topLabel} အမှတ် ${district.composite.score.toFixed(1)}/100 ဖြင့် အမြင့်ဆုံးဖြစ်ပြီး သီးနှံအခြေအနေ ${district.crop.cci.toFixed(1)}/100 ဖြစ်သည်။`
          : `${district.name}: ${topLabel} leads at ${district.composite.score.toFixed(1)}/100 (${district.composite.level}) with Crop Condition Index at ${district.crop.cci.toFixed(1)}/100.`,
        driver: topFactor
          ? my
            ? `အဓိကမောင်းနှင်မှု: ${factorLabel(topFactor, true)} (+${topFactor.contribution.toFixed(1)} မှတ်)`
            : `Top model driver: ${topFactor.label} (+${topFactor.contribution.toFixed(1)} pts${topFactor.value ? `, ${topFactor.value}` : ""})`
          : my
            ? `မျှော်မှန်းထွက်နှုန်း: ${district.yield.t_per_ha.toFixed(2)} t/ha · ပိုးမွှားအန္တရာယ် ${district.pest.toFixed(1)}/100`
            : `Yield forecast: ${district.yield.t_per_ha.toFixed(2)} t/ha · Pest risk ${district.pest.toFixed(1)}/100`,
        prompt: `Provide a concise briefing for ${district.name} district: summarize its top hazard (${topLabel} ${district.composite.score.toFixed(1)}/100), key drivers, crop condition (CCI ${district.crop.cci.toFixed(1)}), yield outlook (${district.yield.t_per_ha.toFixed(2)} t/ha), and top 3 practical actions.`,
        tone: district.composite.score >= 75 ? "critical" : district.composite.score >= 55 ? "hazard" : "ok",
        confidence: region?.confidence_pct ?? 92,
      };
    }

    if (region) {
      const topHaz = region.composite.top;
      const topLabel = my ? (HAZARD_LABELS_MY[topHaz] ?? topHaz) : topHaz;
      const topFactor = region.hazard[topHaz]?.factors?.[0];
      const rain16 = region.outlook[0]?.forecast_16d_rain_mm;
      return {
        scopeName: my ? region.name_my : region.name,
        headline: my
          ? `${region.name_my} တွင် ${topLabel} အမှတ် ${region.composite.score.toFixed(1)}/100 · CCI ${region.crop.cci.toFixed(1)}/100 · ထုတ်လုပ်မှု ${Math.round(region.yield.production_t).toLocaleString("en")} t`
          : `${region.name}: ${topLabel} leads at ${region.composite.score.toFixed(1)}/100 (${region.composite.level}) · CCI ${region.crop.cci.toFixed(1)}/100 · ${Math.round(region.yield.production_t).toLocaleString("en")} t forecast.`,
        driver: [
          topFactor
            ? my
              ? `${factorLabel(topFactor, true)} (+${topFactor.contribution.toFixed(1)} မှတ်)`
              : `${topFactor.label} (+${topFactor.contribution.toFixed(1)} pts)`
            : null,
          rain16 !== null && rain16 !== undefined
            ? my
              ? `၁၆ ရက်မိုး ${rain16.toFixed(0)} mm`
              : `16-day forecast rain ${rain16.toFixed(0)} mm`
            : null,
        ]
          .filter(Boolean)
          .join(" · "),
        prompt: `Analyze ${region.name}: summarize the leading hazard (${topLabel} ${region.composite.score.toFixed(1)}/100), 3-month outlook, crop condition (CCI ${region.crop.cci.toFixed(1)}), production forecast (${Math.round(region.yield.production_t).toLocaleString("en")} t), and prioritized actions.`,
        tone: region.composite.score >= 75 ? "critical" : region.composite.score >= 55 ? "hazard" : "ok",
        confidence: region.confidence_pct,
      };
    }

    const topKey = predictions.national.max_hazard;
    const topScore = predictions.national.hazard_rank[topKey] ?? 0;
    const topLabel = my ? (HAZARD_LABELS_MY[topKey] ?? topKey) : topKey;
    const topAlert = predictions.national.alerts[0];
    return {
      scopeName: my ? "မြန်မာတစ်နိုင်ငံလုံး" : "Myanmar National",
      headline: my
        ? `ခရိုင် ${predictions.districts.length} ခုအနက် ${predictions.national.districts_elevated} ခုသည် အန္တရာယ်မြင့်နေပြီး အမြင့်ဆုံးမှာ ${topLabel} (${topScore.toFixed(1)}/100) ဖြစ်သည်။`
        : `${predictions.national.districts_elevated} of ${predictions.districts.length} districts are elevated or high risk; peak national hazard is ${topLabel} (${topScore.toFixed(1)}/100).`,
      driver: topAlert
        ? my
          ? `ဦးစားပေးစောင့်ကြည့်ရန်: ${topAlert.district} (${topAlert.score.toFixed(1)}/100) · စုစုပေါင်းထုတ်လုပ်မှု ${(predictions.national.production_forecast_t / 1e6).toFixed(1)}M t`
          : `Priority district: ${topAlert.district} (${topAlert.score.toFixed(1)}/100) · National output ${(predictions.national.production_forecast_t / 1e6).toFixed(1)}M t · Mean CCI ${predictions.national.mean_cci.toFixed(1)}`
        : "",
      prompt: `Give a national Myanmar executive brief for ${predictions.anchor_date}: top hazard rankings, the 3 highest-risk districts, crop condition (mean CCI ${predictions.national.mean_cci.toFixed(1)}), and ${Math.round(predictions.national.production_forecast_t).toLocaleString("en")} t production outlook.`,
      tone: topScore >= 75 ? "critical" : topScore >= 55 ? "hazard" : "ok",
      confidence: predictions.synthetic_inputs ? 84 : 92,
    };
  }, [predictions, region, district, focusLabel, my]);

  return (
    <section
      className={cn(
        "relative overflow-hidden rounded-lg border border-accent-line/60 bg-gradient-to-r from-accent-soft/45 via-panel to-panel px-4 py-3.5 shadow-sm",
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-accent-line/50 bg-accent-soft text-accent-strong">
            <Sparkles size={16} />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="eyebrow !text-[0.625rem] text-accent-strong">
                {my ? "AI အခြေအနေသုံးသပ်ချက်" : "AI Situation Brief"}
              </span>
              <Badge tone={summary.tone as "ok" | "hazard" | "critical"} dot mono>
                {summary.scopeName}
              </Badge>
              <span className="telemetry inline-flex items-center gap-1 text-[0.625rem] text-faint">
                <CheckCircle2 size={11} className="text-agri-strong" />
                {summary.confidence}% {my ? "မော်ဒယ်ယုံကြည်မှု" : "confidence"}
              </span>
            </div>
            <p className="mt-1 text-sm font-medium leading-snug text-ink-strong">
              {summary.headline}
            </p>
            {summary.driver && (
              <p className="mt-0.5 text-xs text-muted">{summary.driver}</p>
            )}
          </div>
        </div>
        <button
          type="button"
          onClick={() => openAnalystWithPrompt(summary.prompt)}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-accent px-3 py-2 text-xs font-semibold text-[var(--accent-ink)] transition-[filter] hover:brightness-110"
        >
          <Sparkles size={13} />
          {my ? "AI ဖြင့် အသေးစိတ်မေးရန်" : "Deep-dive with AI"}
          <ArrowRight size={13} />
        </button>
      </div>
    </section>
  );
}

/**
 * ECharts 3-month multi-hazard forecast trajectory paired with expected monthly
 * rainfall bars (driven directly by region.outlook[]).
 */
export function OutlookTrajectoryChart({
  region,
  height = 240,
}: {
  region: RegionPrediction;
  height?: number;
}) {
  const theme = usePrefs((s) => s.theme);
  const locale = useLocale();
  const my = locale === "my";

  const option = useMemo<EChartsOption>(() => {
    const ct = chartTheme(theme);
    const months = region.outlook.map((m) => m.label);
    return {
      tooltip: {
        ...baseTooltip(theme),
        trigger: "axis",
      },
      legend: {
        bottom: 0,
        itemWidth: 12,
        itemHeight: 8,
        textStyle: { color: ct.text, fontSize: 11 },
      },
      grid: { left: 42, right: 44, top: 20, bottom: 38 },
      xAxis: {
        type: "category",
        data: months,
        axisLine: { lineStyle: { color: ct.axis } },
        axisLabel: { color: ct.text, fontSize: 11 },
      },
      yAxis: [
        {
          type: "value",
          min: 0,
          max: 100,
          name: my ? "အမှတ်" : "Score",
          nameTextStyle: { color: ct.faint, fontSize: 10 },
          splitLine: { lineStyle: { color: ct.grid } },
          axisLabel: { color: ct.faint, fontSize: 10 },
        },
        {
          type: "value",
          name: "mm",
          nameTextStyle: { color: ct.faint, fontSize: 10 },
          splitLine: { show: false },
          axisLabel: { color: ct.faint, fontSize: 10 },
        },
      ],
      series: [
        {
          name: my ? "မျှော်မှန်းမိုး (mm)" : "Expected rain (mm)",
          type: "bar",
          yAxisIndex: 1,
          barMaxWidth: 32,
          itemStyle: { color: ct.water, opacity: 0.28, borderRadius: [3, 3, 0, 0] },
          data: region.outlook.map((m) => Math.round(m.expected_rain_mm)),
        },
        {
          name: my ? "ရေလွှမ်းမှု" : "Flood",
          type: "line",
          smooth: true,
          symbolSize: 7,
          lineStyle: { color: ct.water, width: 2.5 },
          itemStyle: { color: ct.water },
          data: region.outlook.map((m) => m.flood),
        },
        {
          name: my ? "မိုးခေါင်မှု" : "Drought",
          type: "line",
          smooth: true,
          symbolSize: 7,
          lineStyle: { color: ct.hazard, width: 2.5 },
          itemStyle: { color: ct.hazard },
          data: region.outlook.map((m) => m.drought),
        },
        {
          name: my ? "တောမီး" : "Wildfire",
          type: "line",
          smooth: true,
          symbolSize: 6,
          lineStyle: { color: ct.critical, width: 2, type: "dashed" },
          itemStyle: { color: ct.critical },
          data: region.outlook.map((m) => m.wildfire),
        },
      ],
    };
  }, [region, theme, my]);

  return (
    <div className="panel border border-line p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <TrendingUp size={15} className="text-accent-strong" />
          <h3 className="text-sm font-semibold text-ink-strong">
            {my
              ? `၃ လကြိုတင်ခန့်မှန်းချက် · ${region.name_my}`
              : `3-Month Forecast Trajectory · ${region.name}`}
          </h3>
        </div>
        <span className="telemetry text-[0.625rem] text-faint">
          {my ? "၁၆ ရက်မိုး + ERA5" : "16d forecast + ERA5"}
        </span>
      </div>
      <EChart
        option={option}
        height={height}
        ariaLabel={`3-month hazard and rainfall trajectory for ${region.name}`}
      />
    </div>
  );
}

/**
 * Side-by-side multi-district AI comparison matrix (2-4 districts) with
 * multi-hazard grouped bars and 1-click "Ask AI to compare".
 */
export function DistrictCompareMatrix({
  districts,
  initialIds,
  className,
}: {
  districts: DistrictPrediction[];
  initialIds?: string[];
  className?: string;
}) {
  const theme = usePrefs((s) => s.theme);
  const locale = useLocale();
  const my = locale === "my";
  const openAnalystWithPrompt = useUI((s) => s.openAnalystWithPrompt);

  const defaultSelection = useMemo(() => {
    if (initialIds && initialIds.length >= 2) return initialIds.slice(0, 3);
    return [...districts]
      .sort((a, b) => b.composite.score - a.composite.score)
      .slice(0, 3)
      .map((d) => d.id);
  }, [districts, initialIds]);

  const [selectedIds, setSelectedIds] = useState<string[]>(defaultSelection);

  const selected = useMemo(
    () =>
      selectedIds
        .map((id) => districts.find((d) => d.id === id))
        .filter((d): d is DistrictPrediction => Boolean(d)),
    [districts, selectedIds],
  );

  const toggle = (id: string) => {
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.length > 2 ? prev.filter((x) => x !== id) : prev;
      if (prev.length >= 4) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };

  const option = useMemo<EChartsOption>(() => {
    const ct = chartTheme(theme);
    const categories = my
      ? ["ရေလွှမ်း", "မိုးခေါင်", "မုန်တိုင်း", "ငလျင်", "တောမီး", "မြေပြို", "ပိုးမွှား", "CCI"]
      : ["Flood", "Drought", "Cyclone", "Quake", "Wildfire", "Landslide", "Pest", "CCI"];
    const colors = [ct.accent, ct.water, ct.hazard, ct.critical];
    return {
      tooltip: { ...baseTooltip(theme), trigger: "axis", axisPointer: { type: "shadow" } },
      legend: { bottom: 0, textStyle: { color: ct.text, fontSize: 11 } },
      grid: { left: 36, right: 12, top: 14, bottom: 38 },
      xAxis: {
        type: "category",
        data: categories,
        axisLine: { lineStyle: { color: ct.axis } },
        axisLabel: { color: ct.text, fontSize: 10 },
      },
      yAxis: {
        type: "value",
        min: 0,
        max: 100,
        splitLine: { lineStyle: { color: ct.grid } },
        axisLabel: { color: ct.faint, fontSize: 10 },
      },
      series: selected.map((d, i) => ({
        name: d.name,
        type: "bar",
        barMaxWidth: 20,
        itemStyle: { color: colors[i % colors.length], borderRadius: [3, 3, 0, 0] },
        data: [
          d.hazard.flood,
          d.hazard.drought,
          d.hazard.cyclone,
          d.hazard.earthquake,
          d.hazard.wildfire,
          d.hazard.landslide,
          d.pest,
          d.crop.cci,
        ],
      })),
    };
  }, [selected, theme, my]);

  const sortedOptions = useMemo(
    () => [...districts].sort((a, b) => a.name.localeCompare(b.name)),
    [districts],
  );

  if (districts.length < 2) return null;

  return (
    <section className={cn("panel border border-line p-4", className)}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
        <div className="flex items-center gap-2">
          <BarChart3 size={16} className="text-accent-strong" />
          <div>
            <h3 className="text-sm font-semibold text-ink-strong">
              {my ? "ခရိုင်ချင်း AI နှိုင်းယှဉ်ဇယား" : "Multi-District AI Comparison Matrix"}
            </h3>
            <p className="text-xs text-muted">
              {my ? "ခရိုင် ၂ ခုမှ ၄ ခုအထိ ရွေးချယ်နှိုင်းယှဉ်ပါ" : "Compare 2 to 4 districts across hazards, pest risk and CCI"}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() =>
            openAnalystWithPrompt(
              `Compare these districts side by side using the latest forecast data: ${selected.map((d) => d.name).join(", ")}. Highlight the sharpest hazard, crop condition, yield (t/ha), and response priority differences.`,
            )
          }
          className="inline-flex items-center gap-1.5 rounded-md border border-accent-line bg-accent-soft px-3 py-1.5 text-xs font-medium text-accent-strong transition-colors hover:brightness-110"
        >
          <Sparkles size={13} />
          {my ? "AI ဖြင့် နှိုင်းယှဉ်မေးရန်" : "Ask AI to compare"}
        </button>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        {selected.map((d) => (
          <button
            key={d.id}
            type="button"
            onClick={() => toggle(d.id)}
            className="inline-flex items-center gap-1.5 rounded-full border border-accent-line bg-accent-soft px-2.5 py-1 text-xs font-medium text-accent-strong"
            title={selected.length > 2 ? "Remove district" : "Minimum 2 districts"}
          >
            {d.name}
            <span className="telemetry text-[0.625rem] opacity-80">{d.composite.score.toFixed(0)}</span>
            {selected.length > 2 && <span className="text-[0.6875rem]">×</span>}
          </button>
        ))}
        {selected.length < 4 && (
          <select
            aria-label={my ? "နှိုင်းယှဉ်မည့်ခရိုင်ထည့်ရန်" : "Add district to compare"}
            className="obs-select !py-1 !text-xs"
            value=""
            onChange={(e) => {
              if (e.target.value) toggle(e.target.value);
            }}
          >
            <option value="">{my ? "+ ခရိုင်ထည့်ရန်" : "+ Add district"}</option>
            {sortedOptions
              .filter((d) => !selectedIds.includes(d.id))
              .map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.composite.score.toFixed(0)})
                </option>
              ))}
          </select>
        )}
      </div>

      <div className="mt-3">
        <EChart
          option={option}
          height={235}
          ariaLabel="Side-by-side multi-district hazard and CCI comparison"
        />
      </div>

      <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {selected.map((d) => (
          <div key={d.id} className="rounded-md border border-line bg-panel-2 p-2.5 text-xs">
            <p className="font-semibold text-ink-strong">{d.name}</p>
            <div className="mt-1 flex items-center justify-between text-muted">
              <span>{my ? "ထွက်နှုန်း" : "Yield"}</span>
              <span className="telemetry font-semibold text-ink">{d.yield.t_per_ha.toFixed(2)} t/ha</span>
            </div>
            <div className="mt-0.5 flex items-center justify-between text-muted">
              <span>{my ? "ထုတ်လုပ်မှု" : "Output"}</span>
              <span className="telemetry text-ink">{Math.round(d.yield.production_t).toLocaleString("en")} t</span>
            </div>
            <div className="mt-0.5 flex items-center justify-between text-muted">
              <span>CCI</span>
              <span className="telemetry text-ink">{d.crop.cci.toFixed(1)}</span>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
