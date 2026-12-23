"use client";

import * as Tabs from "@radix-ui/react-tabs";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Database,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Info,
  Layers, Maximize2, Minimize2,
  MapPin,
  RefreshCw,
  Satellite,
  Sparkles,
  Sprout,
  Waves,
} from "lucide-react";
import { CaseMap, type LayerState } from "./CaseMap";
import { FloodTrends } from "./FloodTrends";
import { TrendChart } from "@/features/overview/TrendChart";
import { SatellitePanel } from "@/features/national/SatellitePanel";
import { useScope } from "@/features/national/Scope";
import { placeId } from "@/lib/data/places";
import { useReviews } from "@/lib/review";
import { Badge, DataKindBadge, DataModeBadge, type BadgeTone } from "@/components/ui/Badge";
import { Button, buttonClass } from "@/components/ui/Button";
import { Callout, EmptyState, Skeleton } from "@/components/ui/Feedback";
import { Segmented } from "@/components/ui/Segmented";
import { Slider, Switch } from "@/components/ui/Slider";
import { usePublicJson } from "@/lib/data/hooks";
import {
  DEFAULT_SELECTED_LAYER,
  DEFAULT_STOP,
  TIME_STOPS,
  applyStopToState,
  initialLayerState,
} from "@/lib/map/caseStyle";
import { useT, useLocale, type MessageKey } from "@/lib/i18n";
import { usePrefs } from "@/stores/prefs";
import { useUI } from "@/stores/ui";
import { cn, fmtDate, fmtInt, fmtNum, fmtSigned } from "@/lib/utils";
import type {
  AgriCase,
  DataKind,
  FloodCase,
  Investigation,
  LayerDef,
  NationalPredictions,
  RegionIndexFile,
  WeatherFile,
} from "@/lib/data/types";

type CaseId = "flood" | "agri";

const CASE_DATA_ID: Record<CaseId, string> = { flood: "bago-flood-yagi-2024", agri: "magway-vegetation-2026" };
const KIND_TONE: Record<DataKind, BadgeTone> = { observed: "accent", derived: "agri", simulated: "hazard", unavailable: "neutral" };

function formatFindingValue(v: number | null, unit: string): string {
  if (v === null || v === undefined) return "—";
  if (unit === "NDVI") return fmtSigned(v, 3).replace("−", "−");
  if (unit === "%") return fmtNum(v, 1);
  if (unit === "ha") return fmtInt(v);
  return fmtNum(v, 1);
}

/* ========================================================================== */
/*  Loader                                                                     */
/* ========================================================================== */

export function ExploreClient() {
  const t = useT();
  const searchParams = useSearchParams();
  const floodQ = usePublicJson<FloodCase>("/data/flood-bago/case.json");
  const agriQ = usePublicJson<AgriCase>("/data/agri-magway/case.json");
  const weatherBagoQ = usePublicJson<WeatherFile>("/data/weather/bago-daily.json");
  const weatherAgriQ = usePublicJson<WeatherFile>("/data/weather/magway-daily.json");
  const invQ = usePublicJson<Investigation[]>("/data/investigations.json");
  const regionsQ = usePublicJson<RegionIndexFile>("/data/national/regions-index.json");
  const natQ = usePublicJson<NationalPredictions>("/data/national/predictions.json");

  const queries = [floodQ, agriQ, weatherBagoQ, weatherAgriQ, invQ, regionsQ];
  const loading = queries.some((q) => q.isLoading);
  const error = queries.some((q) => q.isError);

  const caseParam = searchParams.get("case");
  const regionParam = searchParams.get("region");
  const viewParam = searchParams.get("view");
  const initialCaseId: CaseId = caseParam?.includes("magway") || regionParam === "magway" ? "agri" : "flood";
  const regions = regionsQ.data?.regions ?? [];
  const notAnalyzed = regionParam && !["bago", "magway"].includes(regionParam) ? regions.find((r) => r.id === regionParam) ?? null : null;

  if (loading) {
    return (
      <div className="flex h-full min-h-0">
        <div className="hidden w-[15.75rem] shrink-0 flex-col gap-3 border-r border-line bg-panel p-3 lg:flex">
          <Skeleton className="h-6 w-32" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-8 w-full" />
          <Skeleton className="h-8 w-full" />
          <Skeleton className="mt-2 h-4 w-24" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
        </div>
        <div className="flex flex-1 items-center justify-center bg-[var(--map-void)]">
          <div className="flex items-center gap-2.5 text-xs text-muted">
            <RefreshCw size={15} className="animate-spin-slow" />
            {t("explore.loading")}
          </div>
        </div>
        <div className="hidden w-[21.5rem] shrink-0 flex-col gap-3 border-l border-line bg-panel p-4 xl:flex">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-6 w-full" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="mt-2 h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      </div>
    );
  }

  if (error || !floodQ.data || !agriQ.data || !weatherBagoQ.data || !weatherAgriQ.data || !invQ.data || !regionsQ.data) {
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

  return (
    <ExploreWorkspace
      flood={floodQ.data}
      agri={agriQ.data}
      weatherBago={weatherBagoQ.data}
      weatherAgri={weatherAgriQ.data}
      investigations={invQ.data}
      regions={regionsQ.data.regions}
      predictions={natQ.data ?? null}
      initialCaseId={initialCaseId}
      initialView={viewParam === "viirs" ? "viirs" : "cases"}
      initialRegionParam={regionParam}
      notAnalyzedRegion={notAnalyzed}
    />
  );
}

/* ========================================================================== */
/*  Workspace                                                                  */
/* ========================================================================== */

interface WorkspaceProps {
  flood: FloodCase;
  agri: AgriCase;
  weatherBago: WeatherFile;
  weatherAgri: WeatherFile;
  investigations: Investigation[];
  regions: RegionIndexFile["regions"];
  predictions: NationalPredictions | null;
  initialCaseId: CaseId;
  initialView: "cases" | "viirs";
  initialRegionParam: string | null;
  notAnalyzedRegion: { id: string; name: string; name_my: string } | null;
}

const TAB_KEYS: { value: "summary" | "evidence" | "trends" | "related"; key: MessageKey }[] = [
  { value: "summary", key: "explore.inspector.summary" },
  { value: "evidence", key: "explore.inspector.evidence" },
  { value: "trends", key: "explore.inspector.trends" },
  { value: "related", key: "explore.inspector.related" },
];

function ExploreWorkspace({
  flood,
  agri,
  weatherBago,
  weatherAgri,
  investigations,
  regions,
  predictions,
  initialCaseId,
  initialView,
  initialRegionParam,
  notAnalyzedRegion,
}: WorkspaceProps) {
  const t = useT();
  const locale = useLocale();
  const my = locale === "my";
  const theme = usePrefs((s) => s.theme);
  const pushToast = useUI((s) => s.pushToast);
  const router = useRouter();
  const { reviews, toggle: toggleReview } = useReviews();
  const { area: scopeArea } = useScope();

  const [viewMode, setViewMode] = useState<"cases" | "viirs">(initialView);
  const [viirsKind, setViirsKind] = useState<"flood" | "ndvi">("flood");
  const [viirsArea, setViirsArea] = useState<string>(initialRegionParam ?? scopeArea ?? "");
  const [caseId, setCaseId] = useState<CaseId>(initialCaseId);
  const [layerStates, setLayerStates] = useState<Record<CaseId, Record<string, LayerState>>>(() => ({
    flood: initialLayerState(flood),
    agri: initialLayerState(agri),
  }));
  const [selectedLayer, setSelectedLayer] = useState<Record<CaseId, string>>({ flood: DEFAULT_SELECTED_LAYER[flood.id], agri: DEFAULT_SELECTED_LAYER[agri.id] });
  const [stops, setStops] = useState<Record<CaseId, string>>({ flood: DEFAULT_STOP[flood.id], agri: DEFAULT_STOP[agri.id] });
  const [wide, setWide] = useState(false);
  const [pane, setPane] = useState<"layers" | "map" | "info">("map");
  const [swipe, setSwipe] = useState(false);
  const [basemap, setBasemap] = useState<"satellite" | "plain">("satellite");
  const [tab, setTab] = useState<"summary" | "evidence" | "trends" | "related">("summary");
  const [fitRequest, setFitRequest] = useState<{ bounds: [number, number, number, number]; nonce: number } | null>(null);

  const caseData = caseId === "flood" ? flood : agri;
  const otherCase = caseId === "flood" ? agri : flood;
  const activeLayerState = layerStates[caseId];
  const timeStops = TIME_STOPS[caseData.id] ?? [];

  // Follow external URL changes (e.g. navigation from other pages)
  useEffect(() => {
    setCaseId(initialCaseId);
  }, [initialCaseId]);

  // When adopting a restored case id, make sure tab state is sensible
  const switchCase = useCallback(
    (next: CaseId) => {
      if (next === caseId) return;
      setCaseId(next);
      setSwipe(false);
      setTab("summary");
      const target = next === "flood" ? "flood" : "agri";
      router.replace(`/explore?case=${CASE_DATA_ID[target]}`, { scroll: false });
    },
    [caseId, router],
  );

  const applyStop = (key: string) => {
    const stop = timeStops.find((s) => s.key === key);
    if (!stop) return;
    setStops((prev) => ({ ...prev, [caseId]: key }));
    setLayerStates((prev) => ({ ...prev, [caseId]: applyStopToState(prev[caseId], caseData, key) }));
  };

  const toggleLayer = (id: string) => {
    setLayerStates((prev) => {
      const cur = prev[caseId];
      const st = cur[id];
      if (!st) return prev;
      return { ...prev, [caseId]: { ...cur, [id]: { ...st, visible: !st.visible } } };
    });
  };

  const setLayerOpacity = (id: string, opacity: number) => {
    setLayerStates((prev) => {
      const cur = prev[caseId];
      const st = cur[id];
      if (!st) return prev;
      return { ...prev, [caseId]: { ...cur, [id]: { ...st, opacity } } };
    });
  };

  const selectLayer = (id: string) => setSelectedLayer((prev) => ({ ...prev, [caseId]: id }));

  const fitToLayer = (l: LayerDef) => setFitRequest({ bounds: l.bounds, nonce: Date.now() });

  const onRegionChange = (regionId: string) => {
    if (regionId === "bago") switchCase("flood");
    else if (regionId === "magway") switchCase("agri");
    else pushToast({ title: t("explore.regionNotAnalyzed"), tone: "info" });
  };

  const regionInfo = regions.find((r) => r.id === caseData.region_id);
  const regionLabel = regionInfo ? (locale === "my" && regionInfo.name_my ? regionInfo.name_my : regionInfo.name) : caseData.region_id;

  // group layers preserving case.layers order
  const groups = useMemo(() => {
    const out: { name: string; layers: LayerDef[] }[] = [];
    for (const l of caseData.layers) {
      let g = out.find((x) => x.name === l.group);
      if (!g) {
        g = { name: l.group, layers: [] };
        out.push(g);
      }
      g.layers.push(l);
    }
    return out;
  }, [caseData]);

  const visibleCount = caseData.layers.filter((l) => activeLayerState[l.id]?.visible).length;
  const selectedLayerId = selectedLayer[caseId];
  const probVisible = Boolean(caseId === "flood" && !swipe && layerStates.flood["flood-prob"]?.visible);

  const toggleFloodProb = () => {
    const turningOn = !probVisible;
    setSwipe(false);
    setLayerStates((prev) => {
      const cur = prev.flood;
      const next = { ...cur };
      if (turningOn) {
        if (next["s1-post"]) next["s1-post"] = { ...next["s1-post"], visible: true };
        if (next["flood-prob"]) next["flood-prob"] = { ...next["flood-prob"], visible: true, opacity: Math.max(next["flood-prob"].opacity, 0.78) };
        if (next["flood-mask"]) next["flood-mask"] = { ...next["flood-mask"], visible: false };
      } else {
        if (next["flood-prob"]) next["flood-prob"] = { ...next["flood-prob"], visible: false };
        if (next["flood-mask"]) next["flood-mask"] = { ...next["flood-mask"], visible: true };
      }
      return { ...prev, flood: next };
    });
  };

  const relatedInvestigation = investigations.find((i) => i.case_id === caseData.id);
  const viirsRegionChoices = [...regions, { id: "naypyitaw", name: "Nay Pyi Taw", name_my: "နေပြည်တော်", label: [96.13, 19.75] as [number, number] }].sort((a, b) => a.name.localeCompare(b.name));
  const viirsIds = useMemo(() => {
    if (!predictions) return [];
    return predictions.districts
      .filter((d) => !viirsArea || placeId(d) === viirsArea)
      .map((d) => d.id);
  }, [predictions, viirsArea]);
  const viirsAreaLabel = (() => {
    if (!viirsArea) return my ? "မြန်မာနိုင်ငံ" : "All Myanmar";
    const found = viirsRegionChoices.find((r) => r.id === viirsArea);
    return found ? (my && found.name_my ? found.name_my : found.name) : viirsArea;
  })();

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-panel px-4 py-2">
        <Segmented
          ariaLabel={my ? "မြေပုံမြင်ကွင်း" : "Explore view mode"}
          size="sm"
          value={viewMode}
          onChange={setViewMode}
          options={[
            {
              value: "cases",
              label: (
                <>
                  <Layers size={13} />
                  {my ? "အသေးစိတ် ဖြစ်ရပ်များ (10 m)" : "High-Res Cases (10 m)"}
                </>
              ),
            },
            {
              value: "viirs",
              label: (
                <>
                  <Satellite size={13} />
                  {my ? "နိုင်ငံလုံးဆိုင်ရာ VIIRS (1 km)" : "National VIIRS (1 km)"}
                </>
              ),
            },
          ]}
        />
        {viewMode === "viirs" ? (
          <div className="flex flex-wrap items-center gap-2">
            <Segmented
              ariaLabel={my ? "VIIRS အမျိုးအစား" : "VIIRS product"}
              size="sm"
              value={viirsKind}
              onChange={setViirsKind}
              options={[
                { value: "flood", label: my ? "ရေလွှမ်းမှု" : "Flood" },
                { value: "ndvi", label: "NDVI" },
              ]}
            />
            <select
              aria-label={my ? "ဒေသ" : "Region"}
              value={viirsArea}
              onChange={(e) => setViirsArea(e.target.value)}
              className="h-8 rounded-md border border-line bg-panel-2 px-2.5 text-xs text-ink outline-none focus-visible:border-accent"
            >
              <option value="">{my ? "မြန်မာတစ်နိုင်ငံလုံး" : "All Myanmar"}</option>
              {viirsRegionChoices.map((r) => (
                <option key={r.id} value={r.id}>
                  {my && r.name_my ? r.name_my : r.name}
                </option>
              ))}
            </select>
          </div>
        ) : caseId === "flood" && flood.layers.some((l) => l.id === "flood-prob") ? (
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
            {my ? "FloodUNet ဖြစ်နိုင်ခြေ" : "FloodUNet Probability"}
          </button>
        ) : null}
      </div>

      {viewMode === "viirs" ? (
        <div className="scroll-area min-h-0 flex-1 p-4 lg:p-6">
          <div className="mx-auto max-w-[1600px]">
            {predictions && viirsIds.length > 0 ? (
              <SatellitePanel ids={viirsIds} name={viirsAreaLabel} kind={viirsKind} my={my} />
            ) : (
              <Skeleton className="h-[440px] w-full rounded-xl" />
            )}
          </div>
        </div>
      ) : (
      <div className="explore-workspace flex min-h-0 flex-1" data-pane={pane} data-wide={wide}>
      <div className="explore-switch">
        <Segmented value={pane} onChange={setPane} ariaLabel={t("nav.explore")} options={[
          {value:"layers", label:t("explore.layers")},
          {value:"map", label:t("studio.map")},
          {value:"info", label:t("overview.inspector.title")}
        ]}/>
      </div>
      {/* ------------------------------------------------------------------ */}
      {/* Left panel                                                         */}
      {/* ------------------------------------------------------------------ */}
      <aside className="flex w-[15.75rem] shrink-0 flex-col overflow-hidden border-r border-line bg-panel">
        <div className="shrink-0 border-b border-line px-3 py-3">
          <p className="eyebrow">
            {t("app.workspace")} · {t("nav.explore")}
          </p>
          <h1 className="mt-1 text-[0.9375rem] font-semibold leading-tight text-ink-strong">{t("page.explore.title")}</h1>
        </div>

        <div className="scroll-area min-h-0 flex-1">
          <div className="space-y-3.5 border-b border-line px-3 py-3">
            {/* case switch */}
            <div>
              <p className="mb-1.5 text-[0.6875rem] font-medium text-muted">{t("explore.case")}</p>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => switchCase("flood")}
                  aria-pressed={caseId === "flood"}
                  className={cn(
                    "rounded-md border px-2 py-2 text-left transition-colors",
                    caseId === "flood" ? "border-water/60 bg-water-soft" : "border-line bg-panel-2 hover:border-line-strong",
                  )}
                >
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                    <span className="h-2 w-2 shrink-0 rounded-full bg-water" aria-hidden />
                    Bago
                  </span>
                  <span className="mt-0.5 block text-[0.625rem] leading-tight text-faint">{t("explore.case.flood.sub")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => switchCase("agri")}
                  aria-pressed={caseId === "agri"}
                  className={cn(
                    "rounded-md border px-2 py-2 text-left transition-colors",
                    caseId === "agri" ? "border-agri/60 bg-agri-soft" : "border-line bg-panel-2 hover:border-line-strong",
                  )}
                >
                  <span className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                    <span className="h-2 w-2 shrink-0 rounded-full bg-agri" aria-hidden />
                    Magway
                  </span>
                  <span className="mt-0.5 block text-[0.625rem] leading-tight text-faint">{t("explore.case.agri.sub")}</span>
                </button>
              </div>
            </div>

            {/* region select */}
            <label className="flex items-center gap-2">
              <span className="w-[3.75rem] shrink-0 text-[0.6875rem] font-medium text-muted">{t("explore.region")}</span>
              <select
                value={caseData.region_id}
                onChange={(e) => onRegionChange(e.target.value)}
                className="h-8 min-w-0 flex-1 rounded-sm border border-line bg-panel-2 px-2 text-xs text-ink outline-none focus-visible:border-accent"
                aria-label={t("explore.region")}
              >
                {regions.map((r) => (
                  <option key={r.id} value={r.id}>
                    {locale === "my" && r.name_my ? r.name_my : r.name}
                    {r.id !== "bago" && r.id !== "magway" ? " — —" : ""}
                  </option>
                ))}
              </select>
            </label>

            {/* time stops */}
            <div>
              <p className="mb-1.5 text-[0.6875rem] font-medium text-muted">{t("explore.time")}</p>
              <Segmented
                ariaLabel={t("explore.time")}
                size="sm"
                stretch
                value={stops[caseId]}
                onChange={(k) => !swipe && applyStop(k)}
                options={timeStops.map((s) => ({ value: s.key, label: t(s.labelKey), title: swipe ? t("explore.swipe.locked") : undefined }))}
              />
            </div>

            {/* swipe compare */}
            <div className="flex items-center justify-between gap-2 rounded-md border border-line bg-panel-2 px-2.5 py-2">
              <div className="min-w-0">
                <p className="text-xs font-medium text-ink">{t("explore.swipe")}</p>
                <p className="mt-0.5 text-[0.625rem] leading-tight text-faint">{t("explore.swipe.note")}</p>
              </div>
              <Switch checked={swipe} onCheckedChange={setSwipe} ariaLabel={t("explore.swipe")} />
            </div>

            {/* basemap */}
            <div className="flex items-center justify-between gap-2">
              <span className="text-[0.6875rem] font-medium text-muted">{t("explore.basemap")}</span>
              <Segmented
                ariaLabel={t("explore.basemap")}
                size="sm"
                value={basemap}
                onChange={setBasemap}
                options={[
                  { value: "satellite", label: t("explore.basemap.satellite") },
                  { value: "plain", label: t("explore.basemap.plain") },
                ]}
              />
            </div>
          </div>

          {/* layer tree */}
          <div className={cn("px-3 py-3", swipe && "pointer-events-none opacity-55")}>
            <div className="flex items-center justify-between">
              <p className="eyebrow flex items-center gap-1.5">
                <Layers size={12} />
                {t("explore.layers")}
              </p>
              <span className="telemetry text-[0.625rem] text-faint">
                {swipe ? "—" : `${visibleCount}/${caseData.layers.length}`}
              </span>
            </div>
            <p className="mt-1 text-[0.625rem] leading-relaxed text-faint">{swipe ? t("explore.swipe.locked") : t("explore.layers.hint")}</p>

            {groups.map((group) => (
              <div key={group.name} className="mt-3.5">
                <p className="mb-1 text-[0.625rem] font-semibold uppercase tracking-[0.07em] text-faint">{group.name}</p>
                <ul className="flex flex-col gap-0.5">
                  {group.layers.map((l) => {
                    const st = activeLayerState[l.id] ?? { visible: l.visible_default, opacity: l.opacity };
                    const isSel = selectedLayerId === l.id;
                    return (
                      <li
                        key={l.id}
                        className={cn(
                          "rounded-md border transition-colors",
                          isSel ? "border-accent-line bg-accent-soft/50" : "border-transparent hover:bg-panel-2",
                        )}
                      >
                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            aria-label={`${st.visible ? "Hide" : "Show"}: ${l.label}`}
                            aria-pressed={st.visible}
                            disabled={swipe}
                            onClick={() => toggleLayer(l.id)}
                            className="flex h-8 w-7 shrink-0 items-center justify-center rounded-sm text-muted transition-colors hover:text-ink disabled:opacity-50"
                          >
                            {st.visible ? <Eye size={14} className="text-accent-strong" /> : <EyeOff size={14} className="text-faint" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => selectLayer(l.id)}
                            className="flex min-w-0 flex-1 items-center py-1.5 pr-1 text-left outline-none"
                            title={l.label}
                            aria-expanded={isSel}
                          >
                            <span className={cn("line-clamp-2 text-[0.7188rem] font-medium leading-snug", st.visible ? "text-ink" : "text-faint")}>{l.label}</span>
                          </button>
                        </div>
                        {isSel && !swipe ? (
                          <div className="pb-2.5 pl-7 pr-2">
                            <div className="flex items-center gap-2">
                              <span className="w-[3.25rem] shrink-0 text-[0.625rem] text-faint">{t("explore.opacity")}</span>
                              <Slider
                                ariaLabel={`${t("explore.opacity")}: ${l.label}`}
                                min={0}
                                max={100}
                                step={5}
                                value={Math.round(st.opacity * 100)}
                                onValueChange={(v) => setLayerOpacity(l.id, v / 100)}
                              />
                              <span className="telemetry w-8 shrink-0 text-right text-[0.625rem] text-muted">{Math.round(st.opacity * 100)}%</span>
                            </div>
                            <div className="mt-1.5 flex items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => fitToLayer(l)}
                                className="inline-flex items-center gap-1 rounded-sm border border-line bg-panel px-1.5 py-1 text-[0.625rem] font-medium text-muted transition-colors hover:border-line-strong hover:text-ink"
                              >
                                <Maximize2Icon />
                                {t("explore.fitLayer")}
                              </button>
                              <Badge tone={KIND_TONE[l.kind]} mono className="!px-1 !text-[0.5625rem]">
                                {l.kind}
                              </Badge>
                            </div>
                            {l.credit ? <p className="mt-1.5 text-[0.5625rem] leading-relaxed text-faint">{l.credit}</p> : null}
                          </div>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </aside>

      {/* ------------------------------------------------------------------ */}
      {/* Map                                                                */}
      {/* ------------------------------------------------------------------ */}
      <section className="relative min-w-0 flex-1">
        <button className="map-expand" data-swipe={swipe} aria-pressed={wide} onClick={() => setWide(!wide)}>
          {wide ? <Minimize2 size={15}/> : <Maximize2 size={15}/>}
          {t(wide ? "studio.panes" : "studio.wide")}
        </button>
        <CaseMap
          caseData={caseData}
          theme={theme}
          layers={caseData.layers}
          layerState={activeLayerState}
          basemap={basemap}
          swipe={swipe}
          fitRequest={fitRequest}
        />
      </section>

      {/* ------------------------------------------------------------------ */}
      {/* Right inspector                                                    */}
      {/* ------------------------------------------------------------------ */}
      <aside className="flex w-[21.5rem] shrink-0 flex-col overflow-hidden border-l border-line bg-panel 2xl:w-[23rem]">
        <div className="shrink-0 border-b border-line px-4 pb-3 pt-3.5">
          <div className="flex items-start justify-between gap-2">
            <p className="eyebrow">
              {t("explore.case")} · {regionLabel}
            </p>
            <div className="flex shrink-0 items-center gap-1.5">
              <DataKindBadge kind={caseData.kind === "flood" ? "derived" : "derived"} />
              <DataModeBadge mode="cached" />
            </div>
          </div>
          <h2 className="mt-1.5 text-[0.9375rem] font-semibold leading-snug text-ink-strong">
            {locale === "my" ? caseData.title_my : caseData.title}
          </h2>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.6875rem] text-muted">
            <span className="inline-flex items-center gap-1">
              <MapPin size={11} />
              {caseData.aoi.name}
            </span>
            <span className="text-faint" aria-hidden>
              ·
            </span>
            <span>{fmtInt(caseData.aoi.area_km2)} km²</span>
            <span className="text-faint" aria-hidden>
              ·
            </span>
            <span>{caseData.aoi.resolution_m} m grid</span>
          </p>
        </div>

        <Tabs.Root value={tab} onValueChange={(v) => setTab(v as typeof tab)} className="flex min-h-0 flex-1 flex-col">
          <Tabs.List className="flex shrink-0 items-center gap-1 border-b border-line px-3">
            {TAB_KEYS.map((tk) => (
              <Tabs.Trigger
                key={tk.value}
                value={tk.value}
                className="relative h-9 px-2 text-xs font-medium text-muted outline-none transition-colors hover:text-ink data-[state=active]:text-accent-strong after:absolute after:inset-x-1.5 after:bottom-0 after:h-[2px] after:rounded-full after:bg-accent after:opacity-0 data-[state=active]:after:opacity-100"
              >
                {t(tk.key)}
              </Tabs.Trigger>
            ))}
          </Tabs.List>

          {/* -------------------------- SUMMARY -------------------------- */}
          <Tabs.Content value="summary" className="scroll-area min-h-0 flex-1 px-4 py-3.5 outline-none">
            {notAnalyzedRegion ? (
              <Callout tone="accent" icon={<Info size={14} />} className="mb-3">
                <span className="font-medium">{locale === "my" && notAnalyzedRegion.name_my ? notAnalyzedRegion.name_my : notAnalyzedRegion.name}:</span>{" "}
                {t("explore.regionNotAnalyzed")}
              </Callout>
            ) : null}

            <p className="text-xs leading-relaxed text-muted">{caseData.summary}</p>

            <Callout tone="neutral" icon={<Info size={14} />} className="mt-3">
              {t("explore.inspector.reviewNote")}
            </Callout>

            <p className="eyebrow mt-4">{t("explore.inspector.keyStats")}</p>
            <div className="mt-2 grid grid-cols-2 gap-2">
              {caseData.kind === "flood" ? <FloodStatsGrid flood={flood} /> : <AgriStatsGrid agri={agri} />}
            </div>

            <p className="eyebrow mt-4">{t("explore.inspector.findings")}</p>
            <div className="mt-2 flex flex-col gap-2">
              {caseData.findings.map((f) => {
                const isReviewed = Boolean(reviews[f.id] || f.review_status === "reviewed");
                return (
                <div key={f.id} className="rounded-md border border-line bg-panel-2 px-3 py-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-medium leading-snug text-ink">{f.title}</p>
                    <button
                      type="button"
                      onClick={() => toggleReview(f.id)}
                      title={isReviewed ? t("common.reviewed") : t("common.pendingShort")}
                      className="shrink-0"
                    >
                      <Badge tone={isReviewed ? "ok" : "hazard"} dot className="!px-1 !text-[0.5625rem]">
                        {isReviewed ? t("common.reviewed") : t("common.pendingShort")}
                      </Badge>
                    </button>
                  </div>
                  <div className="mt-1.5 flex items-baseline gap-1.5">
                    <span className="telemetry text-[1.0625rem] font-semibold leading-none text-ink-strong">{formatFindingValue(f.value, f.unit)}</span>
                    <span className="text-[0.625rem] text-faint">{f.unit}</span>
                    <DataKindBadge kind={f.data_kind} className="ml-auto !px-1 !text-[0.5625rem]" />
                  </div>
                  <p className="mt-1.5 text-[0.625rem] leading-relaxed text-faint">{f.method}</p>
                </div>
                );
              })}
            </div>

            <Link
              href={caseId === "flood" ? "/disasters?case=bago-flood-yagi-2024" : "/agriculture"}
              className={buttonClass("primary", "md", "mt-4 w-full")}
            >
              {t("explore.inspector.openFull")}
              <ArrowRight size={14} />
            </Link>
          </Tabs.Content>

          {/* -------------------------- EVIDENCE ------------------------- */}
          <Tabs.Content value="evidence" className="scroll-area min-h-0 flex-1 px-4 py-3.5 outline-none">
            <p className="eyebrow">{t("explore.inspector.scenes")}</p>
            <ul className="mt-2 flex flex-col gap-2">
              {caseData.scenes.map((s, i) => (
                <li key={i} className="rounded-md border border-line bg-panel-2 px-3 py-2">
                  <div className="flex items-center justify-between gap-2">
                    <Badge tone="accent" mono>
                      {t(`explore.role.${s.role}` as MessageKey)}
                    </Badge>
                    <span className="telemetry text-[0.625rem] text-muted">{Array.isArray(s.acquired_at) ? s.acquired_at.join(" / ") : fmtDate(s.acquired_at)}</span>
                  </div>
                  <p className="telemetry mt-1.5 break-all text-[0.625rem] leading-relaxed text-muted">
                    {"id" in s && s.id ? s.id : "ids" in s && Array.isArray(s.ids) ? s.ids.join(" · ") : "—"}
                  </p>
                  <p className="mt-0.5 text-[0.625rem] text-faint">{s.provider}</p>
                </li>
              ))}
            </ul>

            <p className="eyebrow mt-4">{t("common.sources")}</p>
            <ul className="mt-2 flex flex-col gap-2">
              {caseData.sources.map((src) => (
                <li key={src.id} className="rounded-md border border-line bg-panel-2 px-3 py-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-xs font-medium leading-snug text-ink">{src.name}</p>
                    <a
                      href={src.source_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`${t("explore.evidence.open")}: ${src.name}`}
                      className="mt-0.5 shrink-0 rounded-sm p-0.5 text-muted transition-colors hover:text-accent-strong"
                    >
                      <ExternalLink size={13} />
                    </a>
                  </div>
                  <dl className="mt-1.5 grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5 text-[0.625rem] leading-relaxed">
                    <dt className="text-faint">{t("explore.evidence.provider")}</dt>
                    <dd className="text-muted">{src.provider}</dd>
                    <dt className="text-faint">{t("explore.evidence.acquired")}</dt>
                    <dd className="telemetry text-muted">{Array.isArray(src.acquired_at) ? src.acquired_at.join(" / ") : src.acquired_at ?? "—"}</dd>
                    <dt className="text-faint">{t("explore.evidence.license")}</dt>
                    <dd className="text-muted">{src.license}</dd>
                  </dl>
                  {src.note ? <p className="mt-1.5 text-[0.625rem] leading-relaxed text-faint">{src.note}</p> : null}
                </li>
              ))}
            </ul>

            <p className="eyebrow mt-4">{t("explore.inspector.processing")}</p>
            <ol className="mt-2 flex flex-col gap-1.5">
              {caseData.processing.pipeline.map((step, i) => (
                <li key={i} className="flex gap-2 text-[0.6875rem] leading-relaxed text-muted">
                  <span className="telemetry mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border border-line bg-panel-2 text-[0.5625rem] text-faint">
                    {i + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>

            <p className="eyebrow mt-4">{t("explore.inspector.limitations")}</p>
            <ul className="mt-2 flex list-disc flex-col gap-1.5 pl-4 text-[0.6875rem] leading-relaxed text-muted marker:text-faint">
              {caseData.limitations.slice(0, 5).map((l, i) => (
                <li key={i}>{l}</li>
              ))}
            </ul>
          </Tabs.Content>

          {/* -------------------------- TRENDS --------------------------- */}
          <Tabs.Content value="trends" className="scroll-area min-h-0 flex-1 px-4 py-3.5 outline-none">
            {caseData.kind === "vegetation" ? (
              <>
                <p className="eyebrow">{t("explore.trends.agri")}</p>
                <div className="mt-1 -mx-1">
                  <TrendChart
                    series={agri.series}
                    weather={weatherAgri}
                    baseline={agri.stats.dry_march_2026.ndvi_baseline_mean}
                    theme={theme}
                    height={228}
                    ariaLabel={t("explore.trends.agri")}
                  />
                </div>
                <p className="text-[0.625rem] leading-relaxed text-faint">{t("overview.trend.gaps")}</p>
                <p className="eyebrow mt-4">{t("explore.inspector.keyStats")}</p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <AgriStatsGrid agri={agri} />
                </div>
              </>
            ) : (
              <FloodTrends flood={flood} weather={weatherBago} theme={theme} />
            )}
          </Tabs.Content>

          {/* -------------------------- RELATED -------------------------- */}
          <Tabs.Content value="related" className="scroll-area min-h-0 flex-1 px-4 py-3.5 outline-none">
            <p className="eyebrow">{t("explore.related.investigation")}</p>
            {relatedInvestigation ? (
              <div className="mt-2 rounded-md border border-line bg-panel-2 px-3 py-2.5">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-medium leading-snug text-ink">{relatedInvestigation.title}</p>
                  <Badge tone={relatedInvestigation.kind === "flood" ? "water" : "agri"} mono className="shrink-0">
                    {relatedInvestigation.kind === "flood" ? "FLOOD" : "AGRI"}
                  </Badge>
                </div>
                <p className="mt-1.5 line-clamp-4 text-[0.6875rem] leading-relaxed text-muted">{relatedInvestigation.notes}</p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  <Link href={`/investigations?open=${relatedInvestigation.id}`} className={buttonClass("secondary", "sm")}>
                    <BookOpen size={13} />
                    {t("explore.related.openInv")}
                  </Link>
                  <Link href={caseId === "flood" ? "/disasters?case=bago-flood-yagi-2024" : "/agriculture"} className={buttonClass("primary", "sm")}>
                    {t("explore.inspector.openFull")}
                  </Link>
                </div>
              </div>
            ) : (
              <p className="mt-2 text-xs text-muted">{t("overview.recent.empty")}</p>
            )}

            <p className="eyebrow mt-4">{t("explore.related.otherCase")}</p>
            <button
              type="button"
              onClick={() => switchCase(caseId === "flood" ? "agri" : "flood")}
              className="mt-2 flex w-full items-center gap-2.5 rounded-md border border-line bg-panel-2 px-3 py-2.5 text-left transition-colors hover:border-line-strong"
            >
              <span
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-sm"
                style={{
                  background: otherCase.kind === "flood" ? "var(--water-soft)" : "var(--agri-soft)",
                  color: otherCase.kind === "flood" ? "var(--water)" : "var(--agri)",
                }}
              >
                {otherCase.kind === "flood" ? <Waves size={14} /> : <Sprout size={14} />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-xs font-medium text-ink">{locale === "my" ? otherCase.title_my : otherCase.title}</span>
                <span className="text-[0.625rem] text-faint">{otherCase.aoi.name}</span>
              </span>
              <ArrowRight size={13} className="shrink-0 text-faint" />
            </button>

            <p className="eyebrow mt-4">{t("explore.related.datasets")}</p>
            <ul className="mt-2 flex flex-col gap-1.5">
              {caseData.sources.slice(0, 7).map((src) => (
                <li key={src.id}>
                  <Link
                    href={`/data#${src.id}`}
                    className="flex items-center gap-2 rounded-md border border-transparent px-2 py-1.5 text-[0.6875rem] text-muted transition-colors hover:border-line hover:bg-panel-2 hover:text-ink"
                  >
                    <Database size={12} className="shrink-0 text-faint" />
                    <span className="min-w-0 flex-1 truncate">{src.name}</span>
                    <ArrowUpRight size={12} className="shrink-0 text-faint" />
                  </Link>
                </li>
              ))}
            </ul>

            <div className="mt-4 grid grid-cols-2 gap-2">
              <Link href="/data" className={buttonClass("secondary", "sm")}>
                {t("explore.related.openData")}
              </Link>
              <Link href="/reports" className={buttonClass("secondary", "sm")}>
                <FileText size={13} />
                {t("explore.related.openReport")}
              </Link>
            </div>
          </Tabs.Content>
        </Tabs.Root>
      </aside>
      </div>
      )}
    </div>
  );
}

/* ========================================================================== */
/*  Small pieces                                                               */
/* ========================================================================== */

function Maximize2Icon() {
  return (
    <svg width="11" height="11" viewBox="0 0 12 12" fill="none" aria-hidden>
      <path d="M1.5 4.5V1.5H4.5M7.5 1.5H10.5V4.5M10.5 7.5V10.5H7.5M4.5 10.5H1.5V7.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Stat({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: string; tone?: "water" | "agri" | "hazard" | "accent" }) {
  return (
    <div className="rounded-md border border-line bg-panel-2 px-2.5 py-2">
      <p className="text-[0.5625rem] font-medium uppercase leading-tight tracking-[0.05em] text-faint">{label}</p>
      <p
        className="telemetry mt-1 text-[0.875rem] font-semibold leading-none text-ink-strong"
        style={tone ? { color: `var(--${tone})` } : undefined}
      >
        {value}
      </p>
      {sub ? <p className="mt-1 text-[0.5625rem] leading-tight text-faint">{sub}</p> : null}
    </div>
  );
}

function FloodStatsGrid({ flood }: { flood: FloodCase }) {
  const t = useT();
  const s = flood.stats;
  return (
    <>
      <Stat
        label={t("stat.floodExtent")}
        value={
          <>
            {fmtNum(s.flood_extent_km2, 1)} <span className="text-[0.625rem] font-medium text-muted">km²</span>
          </>
        }
        sub={`${fmtInt(s.flood_extent_ha)} ha · ${t("common.pendingShort")}`}
        tone="water"
      />
      <Stat
        label={t("stat.croplandFlooded")}
        value={
          <>
            {fmtInt(s.cropland_flooded_ha)} <span className="text-[0.625rem] font-medium text-muted">ha</span>
          </>
        }
        sub={`${fmtNum(s.cropland_exposed_pct, 1)}% of AOI cropland`}
      />
      <Stat label={t("stat.croplandShare")} value={`${fmtNum(s.cropland_share_of_flood_pct, 1)}%`} />
      <Stat
        label={t("stat.waterPre")}
        value={
          <>
            {fmtInt(s.water_pre_ha)} <span className="text-[0.625rem] font-medium text-muted">ha</span>
          </>
        }
      />
      <Stat
        label={t("stat.waterPost")}
        value={
          <>
            {fmtInt(s.water_post_ha)} <span className="text-[0.625rem] font-medium text-muted">ha</span>
          </>
        }
      />
      <Stat
        label={t("stat.modelIou")}
        value={flood.model.test_metrics?.iou !== undefined ? fmtNum(flood.model.test_metrics.iou, 2) : "—"}
        sub={flood.model.test_metrics?.test_events?.join(" · ") ?? undefined}
      />
    </>
  );
}

function AgriStatsGrid({ agri }: { agri: AgriCase }) {
  const t = useT();
  const dry = agri.stats.dry_march_2026;
  const post = agri.stats.post_november_2026;
  const wc = agri.weather_context;
  return (
    <>
      <Stat label={t("stat.ndviMarch")} value={fmtNum(dry.ndvi_current_mean, 2)} sub={fmtDate(agri.dates.current_dry)} tone="agri" />
      <Stat label={t("stat.ndviBaseline")} value={fmtNum(dry.ndvi_baseline_mean, 2)} sub={agri.dates.baseline_dry.map((d) => fmtDate(d)).join(" · ")} />
      <Stat label={t("stat.anomalyMean")} value={fmtSigned(dry.anomaly_mean, 3)} tone={dry.anomaly_mean >= 0 ? "agri" : "hazard"} />
      <Stat
        label={t("stat.below")}
        value={
          <>
            {fmtNum(dry.share_negative_pct, 1)}% <span className="text-[0.625rem] font-medium text-muted">· {fmtInt(dry.area_negative_ha)} ha</span>
          </>
        }
        tone="hazard"
      />
      <Stat label={t("stat.strongBelow")} value={`${fmtNum(dry.share_strong_negative_pct, 1)}%`} sub={`${fmtInt(dry.area_strong_negative_ha)} ha`} />
      <Stat
        label={t("stat.ndviPost")}
        value={fmtNum(post.ndvi_current_mean, 2)}
        sub={`baseline ${fmtNum(post.ndvi_baseline_mean, 2)} · ${fmtSigned(post.anomaly_mean, 3)}`}
      />
      <Stat
        label={t("stat.rainAnomaly")}
        value={wc.dry_season_anomaly_pct !== null && wc.dry_season_anomaly_pct !== undefined ? `${wc.dry_season_anomaly_pct > 0 ? "+" : ""}${fmtNum(wc.dry_season_anomaly_pct, 1)}%` : "—"}
        sub={wc.dry_season_precip_mm !== undefined ? `${fmtNum(wc.dry_season_precip_mm, 1)} mm vs ${fmtNum(wc.dry_season_climatology_mm ?? 0, 1)} mm` : undefined}
        tone="water"
      />
      <Stat
        label={t("stat.croplandAoi")}
        value={
          <>
            {fmtInt(agri.stats.cropland_total_ha)} <span className="text-[0.625rem] font-medium text-muted">ha</span>
          </>
        }
        sub={`${fmtNum(agri.stats.cropland_share_of_aoi_pct, 1)}% of AOI`}
      />
    </>
  );
}
