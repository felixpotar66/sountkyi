"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  Info,
  MapPin,
  RefreshCw,
  Sparkles,
  Sprout,
  Waves,
} from "lucide-react";
import { CaseMap, type LayerState } from "@/features/explore/CaseMap";
import { FindingsPanel, LimitationsDetails } from "@/components/evidence/FindingsPanel";
import { NationalHazardsSection } from "@/features/national/NationalHazards";
import { AISituationBrief, DriverWaterfall } from "@/features/national/AIIntelligence";
import { OfficialPanel } from "@/features/national/OfficialPanel";
import { placeId } from "@/lib/data/places";
import { PageHeader } from "@/components/shell/PageHeader";
import { Badge, DataKindBadge } from "@/components/ui/Badge";
import { Button, buttonClass } from "@/components/ui/Button";
import { Callout, EmptyState, ProgressBar, Skeleton } from "@/components/ui/Feedback";
import { Segmented } from "@/components/ui/Segmented";
import { Switch } from "@/components/ui/Slider";
import { usePublicJson } from "@/lib/data/hooks";
import { useReviews } from "@/lib/review";
import { useLocale, useT } from "@/lib/i18n";
import { usePrefs } from "@/stores/prefs";
import { TIME_STOPS, applyStopToState, initialLayerState } from "@/lib/map/caseStyle";
import { cn, fmtDate, fmtInt, fmtNum, fmtSigned } from "@/lib/utils";
import type { AgriCase, FloodCase, NationalPredictions, WeatherFile } from "@/lib/data/types";

/* ========================================================================== */
/*  Loader                                                                     */
/* ========================================================================== */

export function DisastersClient() {
  const t = useT();
  const floodQ = usePublicJson<FloodCase>("/data/flood-bago/case.json");
  const agriQ = usePublicJson<AgriCase>("/data/agri-magway/case.json");
  const weatherAgriQ = usePublicJson<WeatherFile>("/data/weather/magway-daily.json");
  const natQ = usePublicJson<NationalPredictions>("/data/national/predictions.json");
  const queries = [floodQ, agriQ, weatherAgriQ];
  const loading = queries.some((q) => q.isLoading);
  const error = queries.some((q) => q.isError);

  if (loading) {
    return (
      <div className="flex h-full flex-col">
        <div className="border-b border-line px-6 py-5">
          <Skeleton className="h-3 w-40" />
          <Skeleton className="mt-3 h-6 w-64" />
          <Skeleton className="mt-2 h-3 w-96" />
        </div>
        <div className="grid flex-1 grid-cols-12 gap-4 p-6">
          <Skeleton className="col-span-8 h-[420px]" />
          <Skeleton className="col-span-4 h-[420px]" />
        </div>
      </div>
    );
  }

  if (error || !floodQ.data || !agriQ.data || !weatherAgriQ.data) {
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
                  for (const q of queries) void q.refetch();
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

  return <DisastersWorkspace flood={floodQ.data} agri={agriQ.data} weatherAgri={weatherAgriQ.data} predictions={natQ.data ?? null} />;
}

/* ========================================================================== */
/*  Workspace                                                                  */
/* ========================================================================== */

function DisastersWorkspace({
  flood,
  agri,
  weatherAgri,
  predictions,
}: {
  flood: FloodCase;
  agri: AgriCase;
  weatherAgri: WeatherFile;
  predictions: NationalPredictions | null;
}) {
  const t = useT();
  const locale = useLocale();
  const my = locale === "my";
  const searchParams = useSearchParams();
  const caseParam = searchParams.get("case");
  const regionParam = searchParams.get("region");
  const districtParam = searchParams.get("district");
  const [tab, setTab] = useState<"flood" | "drought">(
    caseParam === "magway-vegetation-2026" ? "drought" : "flood",
  );

  useEffect(() => {
    if (caseParam === "magway-vegetation-2026") setTab("drought");
    else if (caseParam === "bago-flood-yagi-2024") setTab("flood");
  }, [caseParam]);

  const linkedDistrict = useMemo(() => {
    if (!predictions || !districtParam) return null;
    return predictions.districts.find((d) => d.id === districtParam) ?? null;
  }, [predictions, districtParam]);

  const selectedArea = useMemo(() => {
    if (linkedDistrict) return placeId(linkedDistrict);
    if (regionParam) return regionParam;
    return "";
  }, [linkedDistrict, regionParam]);

  const selectedRegion = useMemo(() => {
    if (!selectedArea || !predictions) return null;
    if (selectedArea === "naypyitaw") return { id: "naypyitaw", name: "Nay Pyi Taw", name_my: "နေပြည်တော်" };
    return predictions.regions.find((r) => r.id === selectedArea) ?? null;
  }, [predictions, selectedArea]);

  const selectedLocationLabel = linkedDistrict
    ? `${linkedDistrict.name}${selectedRegion ? ` · ${my && selectedRegion.name_my ? selectedRegion.name_my : selectedRegion.name}` : ""}`
    : selectedRegion
      ? (my && selectedRegion.name_my ? selectedRegion.name_my : selectedRegion.name)
      : null;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <PageHeader
        eyebrow={
          <>
            <span className="h-1.5 w-1.5 rounded-full bg-hazard" aria-hidden />
            {t("page.disasters.title")} · {t("disasters.workflow")}
          </>
        }
        title={t("page.disasters.title")}
        subtitle={t("page.disasters.subtitle")}
        actions={
          <Segmented
            ariaLabel={t("disasters.workflow")}
            value={tab}
            onChange={setTab}
            options={[
              { value: "flood", label: t("disasters.tab.flood") },
              { value: "drought", label: t("disasters.tab.drought") },
            ]}
          />
        }
      />
      <div className="scroll-area min-h-0 flex-1 px-5 py-4 lg:px-6">
        <div className="mx-auto flex max-w-[1700px] flex-col gap-4">
          {predictions ? (
            <>
              <AISituationBrief
                predictions={predictions}
                region={selectedRegion && "composite" in selectedRegion ? selectedRegion : null}
                district={linkedDistrict}
                focusLabel={selectedLocationLabel ?? undefined}
              />
              {(() => {
                const focusReg =
                  (selectedRegion && "composite" in selectedRegion ? selectedRegion : null) ??
                  (linkedDistrict ? predictions.regions.find((r) => r.id === linkedDistrict.region_id) ?? null : null) ??
                  predictions.regions.find((r) => r.id === "bago") ??
                  predictions.regions[0];
                const f = focusReg?.hazard.flood;
                if (!focusReg || !f?.factors?.length) return null;
                return (
                  <DriverWaterfall
                    title={my ? `${focusReg.name_my} · ရေလွှမ်းမိုးမှု မောင်းနှင်အချက်များ` : `${focusReg.name} · Flood risk driver attribution`}
                    score={f.score}
                    factors={f.factors}
                    confidencePct={focusReg.confidence_pct}
                    tone="water"
                    compact
                  />
                );
              })()}
            </>
          ) : null}
          {selectedLocationLabel ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-accent-line bg-accent-soft px-3.5 py-2 text-xs text-ink">
              <span className="inline-flex items-center gap-1.5 font-medium text-accent-strong">
                <MapPin size={13} />
                {my ? "ရွေးချယ်ထားသော ဒေသ" : "Focused location"} · {selectedLocationLabel}
                {linkedDistrict ? ` · ${Math.round(linkedDistrict.composite.score)}/100` : ""}
              </span>
              <Link href="/disasters" className="text-[0.6875rem] font-medium text-muted underline hover:text-ink">
                {my ? "အားလုံးပြန်ပြရန်" : "Clear filter"}
              </Link>
            </div>
          ) : null}
          {predictions ? <NationalHazardsSection predictions={predictions} /> : null}
          <OfficialPanel area={selectedArea} regionMy={selectedRegion?.name_my ?? ""} my={my} />
          <div className="flex items-center gap-3 pt-1">
            <span className="h-px flex-1 bg-line" aria-hidden />
            <p className="text-[0.625rem] font-medium uppercase tracking-[0.14em] text-faint">{t("hazards.deepdive")}</p>
            <span className="h-px flex-1 bg-line" aria-hidden />
          </div>
          {tab === "flood" ? <FloodWorkflow flood={flood} /> : <DroughtWorkflow agri={agri} weather={weatherAgri} />}
        </div>
      </div>
    </div>
  );
}

/* ========================================================================== */
/*  Shared pieces                                                              */
/* ========================================================================== */

function StepRow({ done, title, meta }: { done: boolean; title: string; meta?: ReactNode }) {
  return (
    <li className="flex items-start gap-2.5">
      {done ? (
        <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-ok" aria-hidden />
      ) : (
        <Clock size={16} className="mt-0.5 shrink-0 text-hazard" aria-hidden />
      )}
      <div className="min-w-0">
        <p className={cn("text-xs font-medium leading-snug", done ? "text-ink" : "text-ink")}>{title}</p>
        {meta ? <p className="mt-0.5 text-[0.625rem] leading-relaxed text-faint">{meta}</p> : null}
      </div>
    </li>
  );
}

function StatBlock({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: string; tone?: "water" | "agri" | "hazard" | "accent" }) {
  return (
    <div className="rounded-md border border-line bg-panel-2 px-3 py-2.5">
      <p className="text-[0.5625rem] font-semibold uppercase leading-tight tracking-[0.06em] text-faint">{label}</p>
      <p className="telemetry mt-1.5 text-[1.125rem] font-semibold leading-none text-ink-strong" style={tone ? { color: `var(--${tone})` } : undefined}>
        {value}
      </p>
      {sub ? <p className="mt-1 text-[0.625rem] leading-snug text-faint">{sub}</p> : null}
    </div>
  );
}

/* ========================================================================== */
/*  Flood workflow                                                             */
/* ========================================================================== */

function FloodWorkflow({ flood }: { flood: FloodCase }) {
  const t = useT();
  const locale = useLocale();
  const theme = usePrefs((s) => s.theme);
  const [layerState, setLayerState] = useState<Record<string, LayerState>>(() => initialLayerState(flood, "post"));
  const [swipe, setSwipe] = useState(true);
  const { reviews, toggle, countReviewed } = useReviews();

  const s = flood.stats;
  const defById = useMemo(() => new Map(flood.layers.map((l) => [l.id, l])), [flood.layers]);
  const overlayIds = ["flood-mask", "exposure-mask", "cropland", "permanent-water", "flood-prob", "s1-post", "s2-post"];
  const reviewIds = flood.findings.map((f) => f.id);
  const reviewedCount = countReviewed(reviewIds);
  const citations = flood.sources.filter((src) => ["un-ocha-2024-09-16", "worldbank-yagi-2025"].includes(src.id));
  const maxSens = Math.max(...Object.values(s.threshold_sensitivity).map((v) => v.flood_extent_ha), 1);
  const lcColors: Record<number, string> = { 40: "#F59E0B", 10: "#2D9D78", 30: "#9DBF5A", 90: "#38BDF8" };

  const toggleLayer = (id: string) =>
    setLayerState((prev) => (prev[id] ? { ...prev, [id]: { ...prev[id], visible: !prev[id].visible } } : prev));

  const probVisible = !swipe && Boolean(layerState["flood-prob"]?.visible);
  const toggleFloodProb = () => {
    const turningOn = !probVisible;
    setSwipe(false);
    setLayerState((prev) => {
      const next = { ...prev };
      if (turningOn) {
        if (next["s1-post"]) next["s1-post"] = { ...next["s1-post"], visible: true };
        if (next["flood-prob"]) next["flood-prob"] = { ...next["flood-prob"], visible: true, opacity: Math.max(next["flood-prob"].opacity, 0.78) };
        if (next["flood-mask"]) next["flood-mask"] = { ...next["flood-mask"], visible: false };
      } else {
        if (next["flood-prob"]) next["flood-prob"] = { ...next["flood-prob"], visible: false };
        if (next["flood-mask"]) next["flood-mask"] = { ...next["flood-mask"], visible: true };
      }
      return next;
    });
  };

  const tm = flood.model.test_metrics;

  return (
    <>
      {/* Row A: map + exposure */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="panel flex flex-col overflow-hidden xl:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
            <div className="min-w-0">
              <p className="eyebrow">
                {t("disasters.tab.flood")} · BAGO · 2024
              </p>
              <p className="mt-1 text-[0.8125rem] font-semibold text-ink-strong">{t("disasters.map.title")}</p>
              <p className="mt-0.5 text-[0.6875rem] text-faint">{t("disasters.map.sub")}</p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {defById.has("flood-prob") ? (
                <button
                  type="button"
                  aria-pressed={probVisible}
                  onClick={toggleFloodProb}
                  className={cn(
                    "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors",
                    probVisible
                      ? "border-accent-line bg-accent-soft text-accent-strong"
                      : "border-line bg-panel-2 text-muted hover:border-line-strong hover:text-ink",
                  )}
                >
                  <Sparkles size={13} />
                  {locale === "my" ? "FloodUNet ဖြစ်နိုင်ခြေ" : "FloodUNet Probability"}
                </button>
              ) : null}
              <div className="flex items-center gap-2 rounded-md border border-line bg-panel-2 px-2.5 py-1.5">
                <span className="text-[0.6875rem] font-medium text-muted">{t("explore.swipe")}</span>
                <Switch checked={swipe} onCheckedChange={setSwipe} ariaLabel={t("explore.swipe")} />
              </div>
            </div>
          </div>
          {!swipe ? (
            <div className="flex flex-wrap items-center gap-1.5 border-b border-line bg-panel-2/60 px-4 py-2">
              <span className="mr-1 text-[0.625rem] font-medium text-faint">{t("disasters.overlays")}:</span>
              {overlayIds.map((id) => {
                const def = defById.get(id);
                if (!def) return null;
                const vis = layerState[id]?.visible ?? false;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={vis}
                    onClick={() => toggleLayer(id)}
                    className={cn(
                      "inline-flex h-7 items-center gap-1.5 rounded-sm border px-2 text-[0.625rem] font-medium transition-colors",
                      vis ? "border-accent-line bg-accent-soft text-accent-strong" : "border-line bg-panel text-muted hover:text-ink",
                    )}
                  >
                    {vis ? <Eye size={11} /> : <EyeOff size={11} />}
                    {def.label}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="border-b border-line bg-panel-2/60 px-4 py-1.5 text-[0.625rem] text-faint">{t("disasters.swipe.default")}</div>
          )}
          <div className="relative h-[470px]">
            <CaseMap caseData={flood} theme={theme} layers={flood.layers} layerState={layerState} basemap="satellite" swipe={swipe} showToolbar={false} showCoords={false} />
          </div>
        </div>

        <div className="panel flex flex-col gap-3 px-4 py-3.5 xl:col-span-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="eyebrow">{t("disasters.exposure.title")}</p>
              <p className="mt-1 text-[0.8125rem] font-semibold text-ink-strong">{flood.aoi.name}</p>
            </div>
            <DataKindBadge kind="derived" />
          </div>

          <div className="grid grid-cols-3 gap-2">
            <StatBlock
              label={t("stat.floodExtent")}
              value={
                <>
                  {fmtNum(s.flood_extent_km2, 1)} <span className="text-[0.625rem] font-medium text-muted">km²</span>
                </>
              }
              sub={`${fmtInt(s.flood_extent_ha)} ha`}
              tone="water"
            />
            <StatBlock
              label={t("stat.croplandFlooded")}
              value={
                <>
                  {fmtInt(s.cropland_flooded_ha)} <span className="text-[0.625rem] font-medium text-muted">ha</span>
                </>
              }
              sub={`${fmtNum(s.cropland_share_of_flood_pct, 1)}% of flood`}
              tone="hazard"
            />
            <StatBlock label={t("stat.croplandShare")} value={`${fmtNum(s.cropland_exposed_pct, 1)}%`} sub={t("disasters.exposure.share")} />
          </div>

          <div className="rounded-md border border-line bg-panel-2 px-3 py-2.5">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-xs font-medium text-ink">{t("disasters.exposure.flooded")}</span>
              <span className="telemetry text-[0.6875rem] text-muted">
                <span className="font-semibold text-ink">{fmtInt(s.cropland_flooded_ha)}</span> / {fmtInt(s.cropland_total_ha)} ha
              </span>
            </div>
            <ProgressBar className="mt-2" value={s.cropland_flooded_ha / Math.max(1, s.cropland_total_ha) * 100} tone="hazard" />
            <p className="mt-1.5 text-[0.625rem] leading-relaxed text-faint">
              {t("disasters.exposure.total")}: {fmtInt(s.cropland_total_ha)} ha · {t("disasters.exposure.share")}: {fmtNum(s.cropland_exposed_pct, 1)}% ·{" "}
              {t("stat.waterPre")}: {fmtInt(s.water_pre_ha)} ha → {t("stat.waterPost")}: {fmtInt(s.water_post_ha)} ha
            </p>
          </div>

          <div>
            <p className="text-[0.625rem] font-medium uppercase tracking-[0.06em] text-faint">{t("disasters.exposure.byLandcover")}</p>
            <div className="mt-2 flex flex-col gap-1.5">
              {s.flood_by_landcover.slice(0, 4).map((row) => (
                <div key={row.class_id} className="flex items-center gap-2">
                  <span className="w-[5.75rem] shrink-0 truncate text-[0.6875rem] text-muted" title={row.class}>
                    {row.class}
                  </span>
                  <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-panel-3">
                    <div className="h-full rounded-full" style={{ width: `${row.share_pct}%`, background: lcColors[row.class_id] ?? "#64748B" }} />
                  </div>
                  <span className="telemetry w-[6.5rem] shrink-0 text-right text-[0.625rem] text-faint">
                    {fmtInt(row.area_ha)} ha · {fmtNum(row.share_pct, 1)}%
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-md border border-line bg-panel-2 px-3 py-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-ink">{t("disasters.model.title")}</p>
              <Badge tone="agri" mono>
                {flood.model.name}
              </Badge>
            </div>
            <p className="mt-1 text-[0.625rem] leading-relaxed text-faint">
              {flood.model.dataset} · threshold {flood.model.threshold.toFixed(2)} · {t("explore.inspector.reviewNote")}
            </p>
            <div className="mt-2 grid grid-cols-4 gap-1.5">
              {(
                [
                  ["IoU", tm?.iou],
                  ["Dice", tm?.dice],
                  ["Precision", tm?.precision],
                  ["Recall", tm?.recall],
                ] as [string, number | undefined][]
              ).map(([k, v]) => (
                <div key={k} className="rounded-sm border border-line bg-panel px-1.5 py-1 text-center">
                  <p className="telemetry text-[0.8125rem] font-semibold leading-none text-ink-strong">{v !== undefined ? fmtNum(v, 2) : "—"}</p>
                  <p className="mt-0.5 text-[0.5625rem] uppercase tracking-[0.04em] text-faint">{k}</p>
                </div>
              ))}
            </div>
            <p className="mt-2 text-[0.625rem] leading-relaxed text-muted">{t("disasters.model.testNote", { events: tm?.test_events?.join(", ") ?? "—" })}</p>
            <p className="mt-1.5 text-[0.625rem] leading-relaxed text-muted">
              {t("stat.lowMargin")}: <span className="telemetry font-semibold text-ink">{fmtNum(s.uncertainty.flood_low_margin_pct, 1)}%</span> · mean prob{" "}
              <span className="telemetry text-ink">{fmtNum(s.uncertainty.flood_mean_prob, 2)}</span>
            </p>
            <div className="mt-2.5">
              <p className="text-[0.625rem] text-faint">{t("disasters.model.thresholdSensitivity")}</p>
              <div className="mt-1.5 flex flex-col gap-1">
                {Object.entries(s.threshold_sensitivity).map(([key, v]) => {
                  const th = key.replace("threshold_", "");
                  const isActive = th === "0.5";
                  return (
                    <div key={key} className="flex items-center gap-2">
                      <span className={cn("telemetry w-8 shrink-0 text-[0.625rem]", isActive ? "font-semibold text-ink" : "text-faint")}>p≥{th}</span>
                      <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-panel-3">
                        <div className={cn("h-full rounded-full", isActive ? "bg-accent" : "bg-faint/60")} style={{ width: `${(v.flood_extent_ha / maxSens) * 100}%` }} />
                      </div>
                      <span className="telemetry w-[4.5rem] shrink-0 text-right text-[0.625rem] text-muted">{fmtInt(v.flood_extent_ha)} ha</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="mt-auto flex flex-wrap gap-2 pt-1">
            <Link href="/explore?case=bago-flood-yagi-2024" className={buttonClass("secondary", "sm")}>
              <MapPin size={13} />
              {t("disasters.openExplore")}
            </Link>
            <Link href="/reports?case=bago-flood-yagi-2024" className={buttonClass("primary", "sm")}>
              {t("disasters.createReport")}
              <ArrowRight size={13} />
            </Link>
          </div>
        </div>
      </div>

      {/* Row B: workflow + findings */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="panel flex flex-col gap-4 px-4 py-3.5 xl:col-span-5">
          <div>
            <p className="eyebrow flex items-center gap-1.5">
              <Waves size={12} />
              {t("disasters.steps")}
            </p>
            <ul className="mt-2.5 flex flex-col gap-2.5">
              <StepRow done title={t("disasters.step.event")} meta={t("disasters.event.yagi")} />
              <StepRow done title={t("disasters.step.images")} meta="Sentinel-1A RTC · ascending rel. orbit 143 · 4 Sep 2024 11:47 UTC → 16 Sep 2024 11:47 UTC" />
              <StepRow done title={t("disasters.step.water")} meta={`${flood.processing.permanent_water_baseline} · ${fmtInt(s.permanent_water_ha)} ha excluded from flood class`} />
              <StepRow done title={t("disasters.step.model")} meta={`${flood.model.name} · p > ${flood.model.threshold.toFixed(2)} · new water = post − pre − permanent`} />
              <StepRow done title={t("disasters.step.crop")} meta={`${flood.processing.cropland_definition} · ${fmtInt(s.cropland_flooded_ha)} ha`} />
              <StepRow
                done={reviewedCount === reviewIds.length}
                title={t("disasters.step.review")}
                meta={`${t("disasters.step.pending")}: ${reviewIds.length - reviewedCount} ${t("agri.findings.title").split(" ")[0]} · ${t("disasters.review.progress", { n: reviewedCount, total: reviewIds.length })}`}
              />
            </ul>
          </div>

          <div>
            <p className="eyebrow">{t("disasters.timeline")}</p>
            <ol className="relative ml-1 mt-2.5 border-l border-line pl-4">
              {flood.timeline.map((item, i) => (
                <li key={i} className="relative pb-3 last:pb-0">
                  <span
                    aria-hidden
                    className={cn("absolute -left-[1.32rem] top-1 h-2 w-2 rounded-full ring-2 ring-panel", item.kind === "event" ? "bg-hazard" : "bg-accent")}
                  />
                  <p className="telemetry text-[0.625rem] text-faint">{fmtDate(item.date, { utc: true })}</p>
                  <p className="mt-0.5 text-[0.6875rem] leading-snug text-ink">{item.label}</p>
                </li>
              ))}
            </ol>
          </div>

          <div className="rounded-md border border-line bg-panel-2 px-3 py-2.5">
            <p className="eyebrow !text-[0.625rem]">{t("disasters.event.context")}</p>
            <p className="mt-1.5 text-[0.6875rem] leading-relaxed text-muted">
              {locale === "my" ? flood.event.context : flood.event.context}
            </p>
            <ul className="mt-2 flex flex-col gap-1">
              {citations.map((c) => (
                <li key={c.id}>
                  <a
                    href={c.source_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-start gap-1.5 text-[0.625rem] font-medium leading-snug text-accent-strong hover:underline"
                  >
                    <ExternalLink size={11} className="mt-0.5 shrink-0" />
                    {c.name}
                  </a>
                </li>
              ))}
            </ul>
            <p className="mt-1.5 text-[0.625rem] leading-relaxed text-faint">
              Context only — different periods, areas and methods; not directly comparable to the 4–16 Sep model result.
            </p>
          </div>

          <LimitationsDetails limitations={flood.limitations} />
        </div>

        <div className="xl:col-span-7">
          <FindingsPanel findings={flood.findings} reviews={reviews} onToggle={toggle} />
        </div>
      </div>
    </>
  );
}

/* ========================================================================== */
/*  Drought workflow                                                           */
/* ========================================================================== */

function DroughtWorkflow({ agri, weather }: { agri: AgriCase; weather: WeatherFile }) {
  const t = useT();
  const theme = usePrefs((s) => s.theme);
  const [stop, setStop] = useState("mar");
  const [layerState, setLayerState] = useState<Record<string, LayerState>>(() => initialLayerState(agri, "mar"));
  const { reviews, toggle, countReviewed } = useReviews();

  const dry = agri.stats.dry_march_2026;
  const post = agri.stats.post_november_2026;
  const wc = agri.weather_context;
  const reviewIds = agri.findings.map((f) => f.id);
  const reviewedCount = countReviewed(reviewIds);
  const stops = TIME_STOPS[agri.id] ?? [];

  const onStop = (key: string) => {
    setStop(key);
    setLayerState((prev) => applyStopToState(prev, agri, key));
  };

  const smMar = wc.soil_moisture_0_7_mar ?? [];
  const smNov = wc.soil_moisture_0_7_nov ?? [];

  return (
    <>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="panel flex flex-col overflow-hidden xl:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
            <div className="min-w-0">
              <p className="eyebrow">
                {t("disasters.tab.drought")} · MAGWAY · 2026
              </p>
              <p className="mt-1 text-[0.8125rem] font-semibold text-ink-strong">{t("disasters.drought.title")}</p>
              <p className="mt-0.5 text-[0.6875rem] text-faint">{t("agri.map.sub")}</p>
            </div>
            <Segmented
              ariaLabel={t("explore.time")}
              size="sm"
              value={stop}
              onChange={onStop}
              options={stops.map((st) => ({ value: st.key, label: t(st.labelKey) }))}
            />
          </div>
          <div className="relative h-[470px]">
            <CaseMap caseData={agri} theme={theme} layers={agri.layers} layerState={layerState} basemap="satellite" swipe={false} showToolbar={false} showCoords={false} />
          </div>
        </div>

        <div className="panel flex flex-col gap-3 px-4 py-3.5 xl:col-span-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="eyebrow">{t("disasters.drought.steps")}</p>
              <p className="mt-1 text-[0.8125rem] font-semibold text-ink-strong">{agri.aoi.name}</p>
            </div>
            <DataKindBadge kind="derived" />
          </div>

          <Callout tone="accent" icon={<Info size={14} />}>
            {t("disasters.drought.note")}
          </Callout>

          <div className="grid grid-cols-2 gap-2">
            <StatBlock
              label={t("disasters.drought.rainAnomaly")}
              value={wc.dry_season_anomaly_pct !== null && wc.dry_season_anomaly_pct !== undefined ? `${wc.dry_season_anomaly_pct > 0 ? "+" : ""}${fmtNum(wc.dry_season_anomaly_pct, 1)}%` : "—"}
              sub={`${fmtNum(wc.dry_season_precip_mm ?? 0, 1)} mm vs ${fmtNum(wc.dry_season_climatology_mm ?? 0, 1)} mm (2015–2023)`}
              tone="water"
            />
            <StatBlock
              label={t("stat.ndviMarch")}
              value={<>{fmtNum(dry.ndvi_current_mean, 2)}</>}
              sub={`${t("agri.compare.baseline")} ${fmtNum(dry.ndvi_baseline_mean, 2)} · ${fmtSigned(dry.anomaly_mean, 3)}`}
              tone={dry.anomaly_mean >= 0 ? "agri" : "hazard"}
            />
            <StatBlock
              label={t("disasters.drought.croplandNeg")}
              value={
                <>
                  {fmtNum(dry.share_negative_pct, 1)}% <span className="text-[0.625rem] font-medium text-muted">· {fmtInt(dry.area_negative_ha)} ha</span>
                </>
              }
              sub={`strong (< −0.20): ${fmtNum(dry.share_strong_negative_pct, 1)}% · ${fmtInt(dry.area_strong_negative_ha)} ha`}
              tone="hazard"
            />
            <StatBlock label={t("stat.ndviPost")} value={<>{fmtNum(post.ndvi_current_mean, 2)}</>} sub={`${t("agri.compare.baseline")} ${fmtNum(post.ndvi_baseline_mean, 2)} · ${fmtSigned(post.anomaly_mean, 3)}`} />
          </div>

          <div className="rounded-md border border-line bg-panel-2 px-3 py-2.5">
            <p className="text-[0.625rem] font-medium uppercase tracking-[0.06em] text-faint">{t("disasters.drought.soilMoisture")}</p>
            <div className="mt-2 grid grid-cols-2 gap-3">
              <div>
                <p className="text-[0.625rem] text-faint">{t("agri.weather.smMar")}</p>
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
                <p className="text-[0.625rem] text-faint">{t("agri.weather.smNov")}</p>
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
            <p className="mt-2 text-[0.625rem] leading-relaxed text-faint">{t("disasters.drought.soilNote")}</p>
          </div>

          <p className="text-[0.625rem] leading-relaxed text-faint">
            {t("common.source")}: Open-Meteo ERA5 / ERA5-Land · {weather.daily_start} → {weather.daily_end}
          </p>

          <div className="mt-auto flex flex-wrap gap-2 pt-1">
            <Link href="/agriculture" className={buttonClass("primary", "sm")}>
              <Sprout size={13} />
              {t("disasters.drought.openAgri")}
              <ArrowRight size={13} />
            </Link>
            <Link href="/explore?case=magway-vegetation-2026" className={buttonClass("secondary", "sm")}>
              <MapPin size={13} />
              {t("disasters.openExplore")}
            </Link>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div className="panel flex flex-col gap-4 px-4 py-3.5 xl:col-span-5">
          <div>
            <p className="eyebrow flex items-center gap-1.5">
              <Sprout size={12} />
              {t("disasters.drought.steps")}
            </p>
            <ul className="mt-2.5 flex flex-col gap-2.5">
              <StepRow
                done
                title={t("disasters.drought.step.rain")}
                meta={`Nov 2025–Apr 2026: ${fmtNum(wc.dry_season_precip_mm ?? 0, 1)} mm vs climatology ${fmtNum(wc.dry_season_climatology_mm ?? 0, 1)} mm (${wc.dry_season_anomaly_pct ?? 0 > 0 ? "+" : ""}${fmtNum(wc.dry_season_anomaly_pct ?? 0, 1)}%)`}
              />
              <StepRow done title={t("disasters.drought.step.veg")} meta={`Sentinel-2 L2A · ${agri.dates.current_dry} vs ${agri.dates.baseline_dry.join(" & ")} · SCL cloud/shadow masked · 20 m grid`} />
              <StepRow done title={t("disasters.drought.step.screen")} meta={`${fmtInt(agri.stats.cropland_total_ha)} ha cropland in AOI (${fmtNum(agri.stats.cropland_share_of_aoi_pct, 1)}%) · common valid cropland ${fmtInt(dry.cropland_common_ha)} ha`} />
              <StepRow done={reviewedCount === reviewIds.length} title={t("disasters.drought.step.verify")} meta={`${t("disasters.review.progress", { n: reviewedCount, total: reviewIds.length })}`} />
            </ul>
          </div>
          <LimitationsDetails limitations={agri.limitations} />
        </div>
        <div className="xl:col-span-7">
          <FindingsPanel findings={agri.findings} reviews={reviews} onToggle={toggle} />
        </div>
      </div>
    </>
  );
}
