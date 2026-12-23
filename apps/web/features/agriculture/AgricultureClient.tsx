"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
import { ArrowRight, CloudRain, Droplets, Info, MapPin, RefreshCw, Sprout, TrendingDown, TrendingUp } from "lucide-react";
import { CaseMap, type LayerState } from "@/features/explore/CaseMap";
import { TrendChart } from "@/features/overview/TrendChart";
import { FindingsPanel, LimitationsDetails } from "@/components/evidence/FindingsPanel";
import { NationalAgriSection } from "@/features/national/NationalAgri";
import { AISituationBrief, DriverWaterfall, OutlookTrajectoryChart } from "@/features/national/AIIntelligence";
import { PageHeader } from "@/components/shell/PageHeader";
import { Badge, DataKindBadge } from "@/components/ui/Badge";
import { Button, buttonClass } from "@/components/ui/Button";
import { Callout, EmptyState, Skeleton } from "@/components/ui/Feedback";
import { Segmented } from "@/components/ui/Segmented";
import { Switch } from "@/components/ui/Slider";
import { usePublicJson } from "@/lib/data/hooks";
import { useReviews } from "@/lib/review";
import { useT } from "@/lib/i18n";
import { usePrefs } from "@/stores/prefs";
import { cn, fmtDate, fmtInt, fmtNum, fmtSigned } from "@/lib/utils";
import type { AgriCase, NationalPredictions, WeatherFile } from "@/lib/data/types";

type ViewMode = "anomaly" | "ndvi" | "baseline";

function agriLayerState(agri: AgriCase, stop: "mar" | "nov", mode: ViewMode): Record<string, LayerState> {
  const next: Record<string, LayerState> = {};
  for (const l of agri.layers) next[l.id] = { visible: false, opacity: l.opacity };
  const show = (ids: string[]) => {
    for (const id of ids) if (next[id]) next[id] = { ...next[id], visible: true };
  };
  if (mode === "anomaly") show([`s2-${stop}`, `anomaly-${stop}`]);
  else if (mode === "ndvi") show([`s2-${stop}`, `ndvi-${stop}`]);
  else show(["s2-mar", "ndvi-base-mar"]);
  return next;
}

/* ========================================================================== */
/*  Loader                                                                     */
/* ========================================================================== */

export function AgricultureClient() {
  const t = useT();
  const agriQ = usePublicJson<AgriCase>("/data/agri-magway/case.json");
  const weatherQ = usePublicJson<WeatherFile>("/data/weather/magway-daily.json");
  const natQ = usePublicJson<NationalPredictions>("/data/national/predictions.json");

  if (agriQ.isLoading || weatherQ.isLoading) {
    return (
      <div className="flex h-full flex-col">
        <div className="border-b border-line px-6 py-5">
          <Skeleton className="h-3 w-40" />
          <Skeleton className="mt-3 h-6 w-56" />
          <Skeleton className="mt-2 h-3 w-96" />
        </div>
        <div className="grid flex-1 grid-cols-12 gap-4 p-6">
          <Skeleton className="col-span-7 h-[420px]" />
          <Skeleton className="col-span-5 h-[420px]" />
        </div>
      </div>
    );
  }

  if (agriQ.isError || weatherQ.isError || !agriQ.data || !weatherQ.data) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <div className="panel w-full max-w-md">
          <EmptyState
            icon={<Info size={18} />}
            title={t("explore.loadError.title")}
            description={t("explore.loadError.body")}
            action={
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  void agriQ.refetch();
                  void weatherQ.refetch();
                }}
              >
                <RefreshCw size={13} />
                {t("common.retry")}
              </Button>
            }
          />
        </div>
      </div>
    );
  }

  return <AgricultureWorkspace agri={agriQ.data} weather={weatherQ.data} predictions={natQ.data ?? null} />;
}

/* ========================================================================== */
/*  Workspace                                                                  */
/* ========================================================================== */

function Kpi({ tone, icon, label, badge, children }: { tone: "agri" | "hazard" | "water" | "accent"; icon: ReactNode; label: string; badge?: ReactNode; children: ReactNode }) {
  return (
    <div className="panel sk-edge relative flex flex-col overflow-hidden px-4 pb-3 pt-3.5">
      <span aria-hidden className="absolute inset-x-0 top-0 h-[2px]" style={{ background: `linear-gradient(90deg, var(--${tone}), transparent 88%)` }} />
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-sm" style={{ background: `var(--${tone}-soft)`, color: `var(--${tone})` }}>
            {icon}
          </span>
          <span className="eyebrow !text-[0.6875rem] leading-tight">{label}</span>
        </div>
        {badge ? <div className="flex shrink-0 items-center gap-1.5">{badge}</div> : null}
      </div>
      <div className="mt-2.5 flex-1">{children}</div>
    </div>
  );
}

function AgricultureWorkspace({ agri, weather, predictions }: { agri: AgriCase; weather: WeatherFile; predictions: NationalPredictions | null }) {
  const t = useT();
  const theme = usePrefs((s) => s.theme);
  const [stop, setStop] = useState<"mar" | "nov">("mar");
  const [mode, setMode] = useState<ViewMode>("anomaly");
  const [swipe, setSwipe] = useState(false);
  const { reviews, toggle } = useReviews();

  const dry = agri.stats.dry_march_2026;
  const post = agri.stats.post_november_2026;
  const wc = agri.weather_context;
  const layerState = useMemo(() => agriLayerState(agri, stop, mode), [agri, stop, mode]);
  const smMar = wc.soil_moisture_0_7_mar ?? [];
  const smNov = wc.soil_moisture_0_7_nov ?? [];

  return (
    <div className="flex h-full min-h-0 flex-col">
      <PageHeader
        eyebrow={
          <>
            <span className="h-1.5 w-1.5 rounded-full bg-agri" aria-hidden />
            {t("nav.agriculture")} · MAGWAY · 2026
          </>
        }
        title={t("page.agriculture.title")}
        subtitle={t("page.agriculture.subtitle")}
        actions={
          <>
            <Link href="/explore?case=magway-vegetation-2026" className={buttonClass("secondary", "md")}>
              <MapPin size={14} />
              {t("agri.openExplore")}
            </Link>
            <Link href="/reports?case=magway-vegetation-2026" className={buttonClass("primary", "md")}>
              {t("agri.openReport")}
              <ArrowRight size={14} />
            </Link>
          </>
        }
      />

      <div className="scroll-area min-h-0 flex-1 px-5 py-4 lg:px-6">
        <div className="mx-auto flex max-w-[1700px] flex-col gap-4">
          {predictions ? (
            <>
              <AISituationBrief
                predictions={predictions}
                region={predictions.regions.find((r) => r.id === "magway") ?? null}
              />
              <NationalAgriSection predictions={predictions} />
              {(() => {
                const magway = predictions.regions.find((r) => r.id === "magway");
                if (!magway) return null;
                return (
                  <div className="grid gap-3 lg:grid-cols-2">
                    {magway.crop.factors?.length ? (
                      <DriverWaterfall
                        title={`${magway.name} · Crop Condition Index (CCI)`}
                        score={magway.crop.cci}
                        factors={magway.crop.factors}
                        confidencePct={magway.yield.confidence_pct}
                        tone="agri"
                        compact
                      />
                    ) : null}
                    <OutlookTrajectoryChart region={magway} height={210} />
                  </div>
                );
              })()}
            </>
          ) : null}

          <div className="flex items-center gap-3 pt-1">
            <span className="h-px flex-1 bg-line" aria-hidden />
            <p className="text-[0.625rem] font-medium uppercase tracking-[0.14em] text-faint">{t("agri.deepdive")}</p>
            <span className="h-px flex-1 bg-line" aria-hidden />
          </div>

          {/* KPI row */}
          <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="Key indicators">
            <Kpi tone="agri" icon={<Sprout size={14} />} label={t("stat.ndviMarch")} badge={<DataKindBadge kind="observed" className="hidden 2xl:inline-flex" />}>
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1.5">
                <span className="telemetry text-[1.7rem] font-semibold leading-none text-ink-strong">{fmtNum(dry.ndvi_current_mean, 2)}</span>
                <span className="text-[0.625rem] font-semibold uppercase tracking-[0.08em] text-faint">NDVI</span>
                <Badge tone={dry.anomaly_mean >= 0 ? "ok" : "hazard"} mono className="ml-1">
                  {dry.anomaly_mean >= 0 ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
                  {fmtSigned(dry.anomaly_mean, 3)} {t("overview.kpi.vsBaseline")}
                </Badge>
              </div>
              <p className="mt-1.5 text-[0.6875rem] leading-snug text-muted">
                {fmtDate(agri.dates.current_dry)} · {t("agri.compare.baseline")} {fmtNum(dry.ndvi_baseline_mean, 2)} ({agri.dates.baseline_dry.map((d) => fmtDate(d)).join(", ")})
              </p>
            </Kpi>

            <Kpi tone="hazard" icon={<TrendingDown size={14} />} label={t("stat.below")} badge={<DataKindBadge kind="derived" className="hidden 2xl:inline-flex" />}>
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <span className="telemetry text-[1.7rem] font-semibold leading-none text-ink-strong">{fmtNum(dry.share_negative_pct, 1)}%</span>
                <span className="text-[0.8125rem] font-medium text-muted">{fmtInt(dry.area_negative_ha)} ha</span>
              </div>
              <p className="mt-1.5 text-[0.6875rem] leading-snug text-muted">
                {t("stat.strongBelow")}: {fmtNum(dry.share_strong_negative_pct, 1)}% ({fmtInt(dry.area_strong_negative_ha)} ha) · {fmtInt(dry.cropland_common_ha)} ha compared
              </p>
            </Kpi>

            <Kpi tone="water" icon={<CloudRain size={14} />} label={t("disasters.drought.rainAnomaly")} badge={<DataKindBadge kind="derived" className="hidden 2xl:inline-flex" />}>
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <span className="telemetry text-[1.7rem] font-semibold leading-none text-ink-strong">
                  {wc.dry_season_anomaly_pct !== null && wc.dry_season_anomaly_pct !== undefined ? `${wc.dry_season_anomaly_pct > 0 ? "+" : ""}${fmtNum(wc.dry_season_anomaly_pct, 1)}%` : "—"}
                </span>
                <span className="text-[0.8125rem] font-medium text-muted">
                  {fmtNum(wc.dry_season_precip_mm ?? 0, 1)} mm
                </span>
              </div>
              <p className="mt-1.5 text-[0.6875rem] leading-snug text-muted">
                {t("agri.weather.climatology")}: {fmtNum(wc.dry_season_climatology_mm ?? 0, 1)} mm · Nov–Apr, ERA5 reanalysis (nearest grid cell)
              </p>
            </Kpi>

            <Kpi tone="accent" icon={<TrendingUp size={14} />} label={t("stat.ndviPost")} badge={<DataKindBadge kind="observed" className="hidden 2xl:inline-flex" />}>
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1.5">
                <span className="telemetry text-[1.7rem] font-semibold leading-none text-ink-strong">{fmtNum(post.ndvi_current_mean, 2)}</span>
                <span className="text-[0.625rem] font-semibold uppercase tracking-[0.08em] text-faint">NDVI</span>
                <Badge tone={post.anomaly_mean >= 0 ? "ok" : "hazard"} mono className="ml-1">
                  {fmtSigned(post.anomaly_mean, 3)} {t("overview.kpi.vsBaseline")}
                </Badge>
              </div>
              <p className="mt-1.5 text-[0.6875rem] leading-snug text-muted">
                {fmtDate(agri.dates.current_post)} · {t("agri.compare.baseline")} {fmtNum(post.ndvi_baseline_mean, 2)} · {t("agri.compare.negative")}: {fmtNum(post.share_negative_pct, 1)}%
              </p>
            </Kpi>
          </section>

          {/* Map + charts */}
          <section className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            <div className="panel flex flex-col overflow-hidden xl:col-span-7">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-3">
                <div className="min-w-0">
                  <p className="text-[0.8125rem] font-semibold text-ink-strong">{t("agri.map.title")}</p>
                  <p className="mt-0.5 max-w-xl text-[0.6875rem] leading-relaxed text-faint">{t("agri.map.sub")}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2 rounded-md border border-line bg-panel-2 px-2.5 py-1.5">
                  <span className="text-[0.6875rem] font-medium text-muted">{t("agri.compare.swipe")}</span>
                  <Switch checked={swipe} onCheckedChange={setSwipe} ariaLabel={t("agri.compare.swipe")} />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 border-b border-line bg-panel-2/60 px-4 py-2">
                {swipe ? (
                  <span className="text-[0.625rem] text-faint">{t("explore.swipe.note")} · {t("agri.compare.swipe")}</span>
                ) : (
                  <>
                    <Segmented
                      ariaLabel={t("explore.time")}
                      size="sm"
                      value={stop}
                      onChange={(v) => {
                        setStop(v);
                        if (v === "nov" && mode === "baseline") setMode("anomaly");
                      }}
                      options={[
                        { value: "mar", label: t("explore.stop.mar") },
                        { value: "nov", label: t("explore.stop.nov") },
                      ]}
                    />
                    <Segmented
                      ariaLabel={t("agri.layers")}
                      size="sm"
                      value={mode}
                      onChange={setMode}
                      options={[
                        { value: "anomaly", label: "Anomaly" },
                        { value: "ndvi", label: "NDVI" },
                        { value: "baseline", label: "Baseline NDVI" },
                      ]}
                    />
                    <span className="ml-auto text-[0.625rem] text-faint">{t("agri.layers")}: {mode === "baseline" ? "Mar 2024–25 mean" : `${stop === "mar" ? "Mar" : "Nov"} 2026`}</span>
                  </>
                )}
              </div>
              <div className="relative h-[470px]">
                <CaseMap caseData={agri} theme={theme} layers={agri.layers} layerState={layerState} basemap="satellite" swipe={swipe} showToolbar={false} showCoords={false} />
              </div>
            </div>

            <div className="flex flex-col gap-4 xl:col-span-5">
              <div className="panel flex flex-col overflow-hidden">
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-line px-4 py-3">
                  <div>
                    <p className="text-[0.8125rem] font-semibold text-ink-strong">{t("overview.trend.title")}</p>
                    <p className="mt-0.5 text-[0.6875rem] text-faint">{t("overview.trend.sub")}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3 text-[0.6875rem] text-muted">
                    <span className="flex items-center gap-1.5">
                      <span className="h-[3px] w-4 rounded-full bg-agri" aria-hidden />
                      NDVI
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="h-2.5 w-2.5 rounded-[2px] bg-water/40" aria-hidden />
                      mm
                    </span>
                  </div>
                </div>
                <div className="px-2 pb-1 pt-1">
                  <TrendChart
                    series={agri.series}
                    weather={weather}
                    baseline={dry.ndvi_baseline_mean}
                    theme={theme}
                    height={252}
                    ariaLabel={t("overview.trend.title")}
                  />
                </div>
                <p className="border-t border-line px-4 py-2 text-[0.625rem] leading-relaxed text-faint">
                  {t("overview.trend.gaps")} · {agri.stats.series_months} low-cloud scenes 2024–2026 · 20 m cropland mean (WorldCover) · ERA5-Land rainfall
                </p>
              </div>

              <div className="panel px-4 py-3.5">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[0.8125rem] font-semibold text-ink-strong">{t("agri.weather.title")}</p>
                  <DataKindBadge kind="derived" />
                </div>
                <div className="mt-2.5 grid grid-cols-3 gap-2">
                  <div className="rounded-md border border-line bg-panel-2 px-2.5 py-2">
                    <p className="text-[0.5625rem] uppercase tracking-[0.05em] text-faint">{t("agri.weather.drySeason")}</p>
                    <p className="telemetry mt-1 text-[0.9375rem] font-semibold text-ink-strong">{fmtNum(wc.dry_season_precip_mm ?? 0, 1)} mm</p>
                  </div>
                  <div className="rounded-md border border-line bg-panel-2 px-2.5 py-2">
                    <p className="text-[0.5625rem] uppercase tracking-[0.05em] text-faint">{t("agri.weather.climatology")}</p>
                    <p className="telemetry mt-1 text-[0.9375rem] font-semibold text-ink-strong">{fmtNum(wc.dry_season_climatology_mm ?? 0, 1)} mm</p>
                  </div>
                  <div className="rounded-md border border-line bg-panel-2 px-2.5 py-2">
                    <p className="text-[0.5625rem] uppercase tracking-[0.05em] text-faint">{t("agri.weather.anomaly")}</p>
                    <p className="telemetry mt-1 text-[0.9375rem] font-semibold" style={{ color: (wc.dry_season_anomaly_pct ?? 0) >= 0 ? "var(--agri)" : "var(--hazard)" }}>
                      {wc.dry_season_anomaly_pct !== null && wc.dry_season_anomaly_pct !== undefined ? `${wc.dry_season_anomaly_pct > 0 ? "+" : ""}${fmtNum(wc.dry_season_anomaly_pct, 1)}%` : "—"}
                    </p>
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <div>
                    <p className="flex items-center gap-1 text-[0.625rem] text-faint">
                      <Droplets size={11} />
                      {t("agri.weather.smMar")}
                    </p>
                    <ul className="mt-1 flex flex-col gap-0.5">
                      {smMar.map((r) => (
                        <li key={r.month} className="flex items-center justify-between gap-2 text-[0.6875rem]">
                          <span className="telemetry text-muted">{r.month}</span>
                          <span className="telemetry font-medium text-ink">{r.value !== null ? fmtNum(r.value, 3) : "—"}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <p className="flex items-center gap-1 text-[0.625rem] text-faint">
                      <Droplets size={11} />
                      {t("agri.weather.smNov")}
                    </p>
                    <ul className="mt-1 flex flex-col gap-0.5">
                      {smNov.map((r) => (
                        <li key={r.month} className="flex items-center justify-between gap-2 text-[0.6875rem]">
                          <span className="telemetry text-muted">{r.month}</span>
                          <span className="telemetry font-medium text-ink">{r.value !== null ? fmtNum(r.value, 3) : "—"}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
                <p className="mt-2 text-[0.625rem] leading-relaxed text-faint">{wc.note ?? t("disasters.drought.soilNote")}</p>
              </div>
            </div>
          </section>

          {/* Findings + comparison */}
          <section className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            <div className="xl:col-span-7">
              <FindingsPanel findings={agri.findings} reviews={reviews} onToggle={toggle} />
            </div>
            <div className="flex flex-col gap-4 xl:col-span-5">
              <div className="panel flex flex-col overflow-hidden">
                <div className="flex items-start justify-between gap-2 border-b border-line px-4 py-3">
                  <p className="text-[0.8125rem] font-semibold text-ink-strong">{t("agri.compare.title")}</p>
                  <DataKindBadge kind="derived" />
                </div>
                <table className="w-full text-left text-xs">
                  <thead className="bg-panel-2 text-[0.625rem] uppercase tracking-[0.06em] text-faint">
                    <tr>
                      <th scope="col" className="px-4 py-2 font-semibold">{t("agri.compare.metric")}</th>
                      <th scope="col" className="px-3 py-2 text-right font-semibold">{t("agri.compare.mar")}</th>
                      <th scope="col" className="px-4 py-2 text-right font-semibold">{t("agri.compare.nov")}</th>
                    </tr>
                  </thead>
                  <tbody className="telemetry">
                    {(
                      [
                        [t("agri.compare.current"), fmtNum(dry.ndvi_current_mean, 2), fmtNum(post.ndvi_current_mean, 2), false],
                        [t("agri.compare.baseline"), fmtNum(dry.ndvi_baseline_mean, 2), fmtNum(post.ndvi_baseline_mean, 2), false],
                        [t("agri.compare.anomaly"), fmtSigned(dry.anomaly_mean, 3), fmtSigned(post.anomaly_mean, 3), true],
                        [t("agri.compare.negative"), `${fmtNum(dry.share_negative_pct, 1)}%`, `${fmtNum(post.share_negative_pct, 1)}%`, true],
                        [t("agri.compare.strong"), `${fmtNum(dry.share_strong_negative_pct, 1)}%`, `${fmtNum(post.share_strong_negative_pct, 1)}%`, true],
                        [t("agri.compare.sharePositive"), `${fmtNum(dry.share_positive_pct, 1)}%`, `${fmtNum(post.share_positive_pct, 1)}%`, true],
                        ["Cropland compared (ha)", fmtInt(dry.cropland_common_ha), fmtInt(post.cropland_common_ha), true],
                      ] as [string, string, string, boolean][]
                    ).map(([label, a, b, numeric], i) => (
                      <tr key={label} className={cn("border-t border-line", i === 0 && "border-t-0")}>
                        <td className="px-4 py-2 text-xs text-muted" style={{ fontFamily: "inherit" }}>
                          {label}
                        </td>
                        <td
                          className={cn("px-3 py-2 text-right font-medium text-ink", numeric && label === t("agri.compare.anomaly") && dry.anomaly_mean < 0 && "text-hazard-strong")}
                        >
                          {a}
                        </td>
                        <td
                          className={cn("px-4 py-2 text-right font-medium text-ink", numeric && label === t("agri.compare.anomaly") && post.anomaly_mean < 0 && "text-hazard-strong")}
                        >
                          {b}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="border-t border-line px-4 py-2 text-[0.625rem] leading-relaxed text-faint">
                  Baseline = same-season mean of 2024 & 2025 scenes; anomaly computed only on pixels valid in all scenes. March 2026 aggregate NDVI is slightly above baseline, while {fmtNum(dry.share_negative_pct, 1)}% of cropland shows a notable negative anomaly.
                </p>
              </div>
              <Callout tone="accent" icon={<Info size={14} />}>
                {t("disasters.drought.note")}
              </Callout>
              <LimitationsDetails limitations={agri.limitations} />
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
