"use client";

import { DistrictBrief } from "@/features/national/DistrictBrief";
import { useLocalWeather } from "@/features/national/useLocalWeather";
import { capitalDistricts } from "@/lib/data/places";

import Link from "next/link";
import { useEffect, useMemo, useState, useRef, type ReactNode } from "react";
import {
  ArrowRight, ArrowUpRight, Crosshair,
  Clock,
  ListChecks,
  Map as MapIcon,
  MapPin,
  Satellite,
  Sprout,
  TrendingDown,
  TrendingUp,
  Waves,
} from "lucide-react";
import { PageHeader } from "@/components/shell/PageHeader";
import { NationalMap } from "@/components/map/NationalMap";
import dynamic from "next/dynamic";
const TrendChart = dynamic(() => import("./TrendChart").then(m => m.TrendChart), { ssr: false });
import { Badge, DataKindBadge, DataModeBadge } from "@/components/ui/Badge";
import { buttonClass } from "@/components/ui/Button";
import { cn, daysAgo, fmtDate, fmtInt, fmtNum, fmtSigned } from "@/lib/utils";
import { usePublicJson } from "@/lib/data/hooks";
import { LEVEL_COLORS, LevelPill, ScoreBar, SectionTitle, Sparkline } from "@/features/national/NationalWidgets";
import { useInvestigations } from "@/lib/investigations";
import { useReviews } from "@/lib/review";
import { usePrefs } from "@/stores/prefs";
import { useLocale, useT } from "@/lib/i18n";
import { CASE_SEEDS } from "@/lib/cases";
import type { AgriCase, FloodCase, Investigation, NationalPredictions, OverviewPayload, RegionIndex, WeatherFile } from "@/lib/data/types";

interface OverviewClientProps {
  regions: RegionIndex[];
  overview: OverviewPayload;
  flood: Pick<FloodCase, "aoi" | "stats">;
  agri: Pick<AgriCase, "stats" | "dates"> & { series: Pick<AgriCase["series"][number], "month" | "ndvi_cropland_mean">[] };
  weather: Pick<WeatherFile, "monthly">;
  investigations: Investigation[];
}

type Tone = "accent" | "agri" | "hazard" | "water";

function KpiShell({
  tone,
  icon,
  label,
  badge,
  href,
  cta,
  children,
}: {
  tone: Tone;
  icon: ReactNode;
  label: string;
  badge?: ReactNode;
  href: string;
  cta: string;
  children: ReactNode;
}) {
  return (
    <Link href={href} title={cta} className="panel metric-card group" data-tone={tone}>
      <svg className="metric-art" viewBox="0 0 160 100" aria-hidden>
        {Array.from({length: 15}, (_,i) => (
          <path key={i} d={tone === "water"
            ? `M0 ${45+i*5} Q40 ${10+i*5} 80 ${45+i*4} T165 ${34+i*4}`
            : tone === "agri"
            ? `M${i*7} 112 C${i*8} 42 110 ${70-i*5} 165 ${15-i*4}`
            : tone === "accent"
            ? `M${i*7} 115 Q${110+i*5} ${100-i*3} 172 ${i*4-10}`
            : `M${i*6} 110 Q${30+i*6} ${44+i*3} 92 ${33+i*4} T172 ${i*6-18}`} />
        ))}
      </svg>
      <div className="flex items-center gap-2.5">
        <span className="metric-icon">{icon}</span>
        <span className="text-sm font-medium">{label}</span>
        <ArrowUpRight className="ml-auto shrink-0 text-faint group-hover:text-accent" size={16}/>
      </div>
      <div className="metric-readout">{children}</div>
      <div className="sr-only">{badge} {cta}</div>
    </Link>
  );
}

function MiniStat({ label, value, tone }: { label: string; value: ReactNode; tone?: "water" | "agri" | "hazard" | "accent" }) {
  return (
    <div className="mini-stat">
      <p className="text-xs text-muted">{label}</p>
      <p
        className="mt-1.5 text-[1.22rem] font-semibold leading-none text-ink-strong"
        style={tone ? { color: `var(--${tone === "accent" ? "ink-strong" : tone})` } : undefined}
      >
        {value}
      </p>
    </div>
  );
}

export function OverviewClient({ regions, overview, flood, agri, weather, investigations }: OverviewClientProps) {
  const t = useT();
  const locale = useLocale();
  const theme = usePrefs((s) => s.theme);
  const natQ = usePublicJson<NationalPredictions>("/data/national/predictions.json");
  const nat = natQ.data ?? null;
  const natRegions = useMemo(() => new Map((nat?.regions ?? []).map((r) => [r.id, r])), [nat]);
  const districtMeta = useMemo(() => {
    if (!nat) return null;
    const levelLabel = (lv: string) =>
      lv === "high" ? t("level.high") : lv === "elevated" ? t("level.elevated") : lv === "moderate" ? t("level.moderate") : t("level.low");
    const hazLabel = (id: string) => {
      const h = nat.hazards.find((x) => x.id === id);
      return h ? (locale === "my" ? h.label_my : h.label) : id;
    };
    const out: Record<string, { name: string; region: string; level: string; note: string }> = {};
    for (const d of nat.districts) {
      const rp = natRegions.get(d.region_id);
      out[d.id] = {
        name: d.name,
        region: rp ? (locale === "my" ? rp.name_my : rp.name) : d.region_id,
        level: levelLabel(d.composite.level),
        note: hazLabel(d.composite.top),
      };
    }
    return out;
  }, [nat, natRegions, locale, t]);
  const outlook = useMemo(() => {
    if (!nat) return [] as { month: string; label: string; expected_rain_mm: number; flood: number; drought: number; cyclone: number; wildfire: number }[];
    const months = nat.regions[0]?.outlook ?? [];
    return months.map((m, i) => {
      const rs = nat.regions.map((r) => r.outlook[i]).filter(Boolean);
      const avg = (sel: (o: (typeof rs)[number]) => number) => rs.reduce((s, o) => s + sel(o), 0) / Math.max(1, rs.length);
      return {
        month: m.month,
        label: m.label,
        expected_rain_mm: rs.reduce((s, o) => s + o.expected_rain_mm, 0) / Math.max(1, rs.length),
        flood: avg((o) => o.flood),
        drought: avg((o) => o.drought),
        cyclone: avg((o) => o.cyclone),
        wildfire: avg((o) => o.wildfire),
      };
    });
  }, [nat]);
  const [selectedId, setRegion] = useState<string>("bago");
  const [districtId,setDistrictId]=useState("");
  const districtHost = useRef<HTMLElement>(null);
  const [openedRegion,setOpenedRegion]=useState("");
  const regionalWeather=useLocalWeather(openedRegion);
  const setSelectedId=(id:string)=>{setRegion(id);setOpenedRegion(id);setDistrictId("");};
  const district=nat?.districts.find(d=>d.id===districtId);
  const selectDistrict=(id:string)=>{
    const d=nat?.districts.find(x=>x.id===id);
    if(d) { setRegion(d.region_id); setOpenedRegion(""); }
    setDistrictId(id);
  };
  const chartHost = useRef<HTMLDivElement>(null);
  const [showChart, setShowChart] = useState(false);
  useEffect(() => {
    const host = chartHost.current;
    if (!host) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setShowChart(true);
        observer.disconnect();
      }
    }, {rootMargin: "60px"});
    observer.observe(host);
    return () => observer.disconnect();
  }, []);
  const [freshDays, setFreshDays] = useState<number | null>(null);

  useEffect(() => {
    setFreshDays(daysAgo(overview.latest_acquisition.date));
  }, [overview.latest_acquisition.date]);

  const { list } = useInvestigations(investigations);
  const { reviews } = useReviews();
  const pendingCount = (inv: Investigation) =>
    inv.findings.filter(f => f.review_status === "pending" && !reviews[f.id]).length;
  const reviewed = new Map<string, number>();
  for (const inv of investigations) {
    const count = inv.findings.filter(f => f.review_status === "pending" && reviews[f.id]).length;
    reviewed.set(inv.region_id, (reviewed.get(inv.region_id) ?? 0) + count);
  }
  const reviewedByRegion = (id: string) => reviewed.get(id) ?? 0;
  const k = overview.kpis;
  const pending = k.pending_findings - overview.regions.reduce((sum, r) => sum + reviewedByRegion(r.id), 0);
  const selected = overview.regions.find((r) => r.id === selectedId) ?? overview.regions[0];

  const workbench = useRef<HTMLElement>(null);
  const inspectRegion = (id: string) => {
    setSelectedId(id);
    workbench.current?.scrollIntoView({ block: "start" });
  };
  const floodCase = CASE_SEEDS.find((c) => c.kind === "flood");
  const agriCase = CASE_SEEDS.find((c) => c.kind === "vegetation");

  return (
    <div className="overview-screen flex h-full min-h-0 flex-col">
      <PageHeader
        eyebrow={
          <>
            <span className="h-1.5 w-1.5 rounded-full bg-agri" aria-hidden />
            {t("overview.eyebrow")}
          </>
        }
        title={t("overview.title")}
        subtitle={t("overview.subtitle")}
        actions={
          <>
            <Badge tone="neutral" mono className="hidden lg:inline-flex">
              {t("overview.header.badge")}
            </Badge>
            <Link href="/explore" className={buttonClass("primary", "md")}>
              <MapIcon size={15} />
              {t("overview.exploreCta")}
            </Link>
          </>
        }
      />

      <div className="scroll-area min-h-0 flex-1 px-5 py-4 lg:px-6">
        <div className="dashboard mx-auto flex max-w-[1700px] flex-col gap-5">
          {/* ---------------- National prediction KPIs ---------------- */}
          {nat ? (
            <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="National predictions">
              <KpiShell
                tone="agri"
                icon={<Sprout size={18} />}
                label={t("overview.kpi.production")}
                badge={<DataKindBadge kind="derived" className="inline-flex" />}
                href="/agriculture"
                cta={t("overview.kpi.open")}
              >
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1.5">
                  <span className="telemetry text-[1.7rem] font-semibold leading-none text-ink-strong">{fmtNum(nat.national.production_forecast_t / 1e6, 2)}</span>
                  <span className="text-[0.8125rem] font-medium text-muted">M t</span>
                  <Badge tone="ok" mono className="ml-1">{t("overview.kpi.production.badge")}</Badge>
                </div>
                <p className="mt-1 text-[0.6875rem] leading-snug text-muted">{t("overview.kpi.production.sub")}</p>
                <div className="mt-1.5 flex items-center gap-2">
                  <span className="text-[0.6875rem] text-faint">{t("overview.kpi.cci.sub")}</span>
                  <Sparkline values={nat.regions[0]?.series.map((s) => s.ndvi_proxy) ?? []} mode="crop" width={90} height={22} />
                </div>
              </KpiShell>

              <KpiShell
                tone="accent"
                icon={<TrendingUp size={18} />}
                label={t("overview.kpi.cci")}
                badge={<DataKindBadge kind="derived" className="inline-flex" />}
                href="/agriculture"
                cta={t("overview.kpi.open")}
              >
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1.5">
                  <span className="telemetry text-[1.7rem] font-semibold leading-none text-ink-strong">{fmtNum(nat.national.mean_cci, 1)}</span>
                  <Badge tone={nat.national.mean_cci >= 50 ? "ok" : "hazard"} mono className="ml-1">
                    {fmtSigned(nat.national.mean_cci - 50, 1)} {t("overview.kpi.vsBaseline")}
                  </Badge>
                </div>
                <p className="mt-1 text-[0.6875rem] leading-snug text-muted">{t("agri.nat.anomaly")}</p>
                <div className="mt-1.5"><ScoreBar score={nat.national.mean_cci} mode="crop" height={5} /></div>
              </KpiShell>

              <KpiShell
                tone="water"
                icon={<Waves size={18} />}
                label={t("overview.kpi.tophazard")}
                badge={<DataKindBadge kind="derived" className="inline-flex" />}
                href="/disasters"
                cta={t("overview.kpi.open")}
              >
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1.5">
                  <span className="telemetry text-[1.7rem] font-semibold leading-none text-ink-strong">
                    {fmtNum(nat.national.hazard_rank[nat.national.max_hazard] ?? 0, 1)}
                  </span>
                  <Badge tone="water" mono className="ml-1">
                    {locale === "my" ? nat.hazards.find((h) => h.id === nat.national.max_hazard)?.label_my : nat.hazards.find((h) => h.id === nat.national.max_hazard)?.label}
                  </Badge>
                </div>
                <p className="mt-1 text-[0.6875rem] leading-snug text-muted">{t("overview.kpi.tophazard.sub")}</p>
                <div className="mt-1.5">
                  <ScoreBar score={nat.national.hazard_rank[nat.national.max_hazard] ?? 0} height={5} />
                </div>
              </KpiShell>

              <KpiShell
                tone="hazard"
                icon={<ListChecks size={18} />}
                label={t("overview.kpi.alerts")}
                href="/disasters"
                cta={t("overview.kpi.open")}
              >
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                  <span className="telemetry text-[1.7rem] font-semibold leading-none text-ink-strong">{nat.national.districts_elevated}</span>
                  <span className="text-[0.8125rem] font-medium text-muted">/ {nat.districts.length}</span>
                  <Badge tone="critical" dot pulse>{nat.national.districts_high}</Badge>
                </div>
                <p className="mt-1 text-[0.6875rem] leading-snug text-muted">{t("overview.kpi.alerts.sub")}</p>
                <p className="mt-0.5 text-[0.6875rem] leading-snug text-faint">{nat.districts.length} {t("overview.nat.districts")} · {nat.regions.length} {t("overview.nat.regions")}</p>
              </KpiShell>
            </section>
          ) : null}

          {/* ---------------- KPI row ---------------- */}
          <section className={cn("grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4", nat && "hidden")} aria-label="Key indicators">
            <KpiShell
              tone="agri"
              icon={<Sprout size={18} />}
              label={t("overview.kpi.crop")}
              badge={<DataKindBadge kind="derived" className="inline-flex" />}
              href="/agriculture"
              cta={t("overview.kpi.open")}
            >
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1.5">
                <span className="telemetry text-[1.7rem] font-semibold leading-none text-ink-strong">{fmtNum(k.crop.ndvi, 2)}</span>
                <span className="text-[0.625rem] font-semibold uppercase tracking-[0.08em] text-faint">NDVI</span>
                <Badge tone={k.crop.anomaly >= 0 ? "ok" : "hazard"} mono className="ml-1">
                  {k.crop.anomaly >= 0 ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
                  <span>{fmtSigned(k.crop.anomaly, 2)} {t("overview.kpi.vsBaseline")}</span>
                </Badge>
              </div>
              <p className="mt-1 text-[0.6875rem] leading-snug text-muted">{t("overview.kpi.crop.sub")}</p>
              <p className="mt-0.5 text-[0.6875rem] leading-snug text-faint">{t("overview.kpi.crop.negative", { pct: fmtNum(k.crop.negative_share_pct, 1) })}</p>
            </KpiShell>

            <KpiShell
              tone="water"
              icon={<Waves size={18} />}
              label={t("overview.kpi.flood")}
              badge={<DataKindBadge kind="derived" className="inline-flex" />}
              href="/disasters?case=bago-flood-yagi-2024"
              cta={t("overview.kpi.open")}
            >
              <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-1">
                <span className="telemetry text-[1.7rem] font-semibold leading-none text-ink-strong">{fmtNum(k.flood.extent_km2, 1)}</span>
                <span className="text-[0.8125rem] font-medium text-muted">km²</span>
                <Badge tone="water" mono className="ml-1">
                  {t("overview.kpi.flood.cropland", { ha: fmtInt(k.flood.cropland_ha) })}
                </Badge>
              </div>
              <p className="mt-1 text-[0.6875rem] leading-snug text-muted">{t("overview.kpi.flood.sub")}</p>
              <p className="mt-0.5 text-[0.6875rem] leading-snug text-faint">{t("overview.kpi.flood.share", { pct: fmtNum(k.flood.cropland_share_pct, 1) })}</p>
            </KpiShell>

            <KpiShell
              tone="accent"
              icon={<Satellite size={18} />}
              label={t("overview.kpi.fresh")}
              
              href="/data"
              cta={t("overview.kpi.open")}
            >
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <span className="telemetry text-[1.7rem] font-semibold leading-none text-ink-strong">
                  {freshDays === null ? "·" : freshDays === 0 ? t("overview.kpi.fresh.today") : freshDays}
                </span>
                {freshDays !== null && freshDays > 0 ? (
                  <span className="text-[0.8125rem] font-medium text-muted">{freshDays === 1 ? t("studio.day") : t("overview.kpi.fresh.days.unit")}</span>
                ) : null}
                <DataModeBadge mode="cached" />
              </div>
              <p className="mt-1 text-[0.6875rem] leading-snug text-muted">
                {t("overview.kpi.fresh.latest", { date: fmtDate(overview.latest_acquisition.date) })}
              </p>
              <p className="mt-0.5 text-[0.6875rem] leading-snug text-faint">{t("overview.kpi.fresh.note")}</p>
            </KpiShell>

            <KpiShell
              tone="accent"
              icon={<ListChecks size={18} />}
              label={t("overview.kpi.pending")}
              href="/investigations"
              cta={t("overview.kpi.open")}
            >
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <span className="telemetry text-[1.7rem] font-semibold leading-none text-ink-strong">{pending}</span>
                <span className="text-[0.8125rem] font-medium text-muted">/ {k.total_findings}</span>
                <Badge tone="accent" dot>{t("overview.kpi.pending.badge")}</Badge>
              </div>
              <p className="mt-1 text-[0.6875rem] leading-snug text-muted">{t("overview.kpi.pending.note")}</p>
              <p className="mt-0.5 text-[0.6875rem] leading-snug text-faint">{t("studio.localReview")}</p>
            </KpiShell>
          </section>


          {/* ---------------- Map + inspector ---------------- */}
          <section ref={workbench} className="region-workbench">
            <div className="panel coverage-map">
              <div className="map-heading">
                <h2>{nat ? t("overview.natmap.title") : t("overview.map.title")}</h2>
                <div className="flex flex-wrap gap-1.5">
                  {overview.regions.filter(r => r.coverage === "vegetation" || r.coverage === "flood").map(r =>
                    <button key={r.id} aria-pressed={selectedId === r.id} onClick={() => setSelectedId(r.id)}>
                      <span className={r.coverage === "flood" ? "bg-water" : "bg-agri"}/>
                      {locale === "my" ? r.name_my : r.name}
                    </button>
                  )}
                </div>
              </div>
              <div className="relative min-h-0 flex-1">
                <NationalMap
                  theme={theme}
                  regions={regions}
                  selectedRegionId={selectedId}
                  onSelectRegion={setSelectedId}
                  onSelectDistrict={(id)=>{
                    selectDistrict(id);
                    districtHost.current?.scrollIntoView({block:"start"});
                  }}
                  districtScores={nat ? Object.fromEntries(nat.districts.map((d) => [d.id, d.composite.score])) : null}
                  districtMeta={districtMeta}
                  scoreMode="hazard"
                />
              </div>
              {nat ? (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-3 py-1.5">
                  <p className="text-[0.625rem] text-muted">{t("overview.natmap.sub")}</p>
                  <div className="flex items-center gap-1.5">
                    {(["low", "moderate", "elevated", "high"] as const).map((lv) => (
                      <span key={lv} className="flex items-center gap-1 text-[0.5625rem] uppercase tracking-[0.05em] text-faint">
                        <span aria-hidden className="h-2.5 w-2.5 rounded-[2px]" style={{ background: LEVEL_COLORS[lv], boxShadow: `0 0 6px ${LEVEL_COLORS[lv]}55` }} />
                        {lv === "low" ? t("level.low") : lv === "moderate" ? t("level.moderate") : lv === "elevated" ? t("level.elevated") : t("level.high")}
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
            <div className="region-detail">
              {/* Inspector */}
              <div className="panel flex min-h-0 flex-1 flex-col overflow-hidden">
                <div className="flex items-center justify-between border-b border-line px-3.5 py-2.5">
                  <h2 className="flex items-center gap-2"><Crosshair size={16} className="text-accent"/>{t("overview.inspector.title")}</h2>
                  {selected ? (
                    <Badge
                      tone={selected.coverage === "flood" ? "water" : selected.coverage === "vegetation" ? "agri" : selected.coverage === "national" ? "accent" : "neutral"}
                      dot
                    >
                      {selected.coverage === "flood"
                        ? t("region.coverage.flood")
                        : selected.coverage === "vegetation"
                          ? t("region.coverage.vegetation")
                          : selected.coverage === "national"
                            ? t("region.coverage.national")
                            : t("region.coverage.none")}
                    </Badge>
                  ) : null}
                </div>
                <div className="scroll-area min-h-0 flex-1 px-3.5 py-3">
                  {selected ? (
                    <>
                      <div className="region-photo" data-region={selected.id}>
                        <div className="flex items-baseline gap-2">
                        <h2 className="text-[1.0625rem] font-semibold leading-tight text-ink-strong">
                          {locale === "my" && selected.name_my ? selected.name_my : selected.name}
                        </h2>
                        <span className="text-xs text-faint">
                          {locale === "my" ? selected.name : selected.name_my}
                        </span>
                      </div>

                      </div>
                      {selected.coverage === "flood" ? (
                        <>
                          <div className="mt-3 grid grid-cols-2 gap-2">
                            <MiniStat
                              label={t("overview.inspector.flood.headline")}
                              value={
                                <>
                                  {fmtNum(flood.stats.flood_extent_km2, 1)} <span className="text-[0.6875rem] font-medium text-muted">km²</span>
                                </>
                              }
                              tone="water"
                            />
                            <MiniStat
                              label={t("overview.inspector.flood.cropland")}
                              value={
                                <>
                                  {fmtInt(flood.stats.cropland_flooded_ha)} <span className="text-[0.6875rem] font-medium text-muted">ha</span>
                                </>
                              }
                            />
                            <MiniStat label={t("overview.inspector.area")} value={<>{fmtInt(flood.aoi.area_km2)} km²</>} />
                            <MiniStat label={t("overview.inspector.findings")} value={<>{selected.findings_pending - reviewedByRegion(selected.id)}</>} />
                          </div>
                          <p className="mt-2.5 line-clamp-2 text-[0.6875rem] leading-relaxed text-muted">
                            {locale === "my" ? floodCase?.short_my : floodCase?.short}
                          </p>
                          <div className="mt-3 flex flex-wrap gap-2">
                            <Link href="/disasters?case=bago-flood-yagi-2024" className={buttonClass("primary", "sm")}>
                              {t("overview.inspector.viewFlood")}
                              <ArrowRight size={13} />
                            </Link>
                            <Link href="/explore?case=bago-flood-yagi-2024" className={buttonClass("secondary", "sm")}>
                              {t("overview.inspector.openExplore")}
                            </Link>
                          </div>
                        </>
                      ) : selected.coverage === "vegetation" ? (
                        <>
                          <div className="mt-3 grid grid-cols-2 gap-2">
                            <MiniStat label={`${t("overview.inspector.agri.headline")} · ${fmtDate(agri.dates.current_dry)}`} value={<>{fmtNum(agri.stats.dry_march_2026.ndvi_current_mean, 2)}</>} tone="agri" />
                            <MiniStat label={t("overview.inspector.agri.baseline")} value={<>{fmtNum(agri.stats.dry_march_2026.ndvi_baseline_mean, 2)}</>} />
                            <MiniStat
                              label={t("overview.inspector.agri.negative")}
                              value={
                                <>
                                  {fmtNum(agri.stats.dry_march_2026.share_negative_pct, 1)}% <span className="text-[0.6875rem] font-medium text-muted">· {fmtInt(agri.stats.dry_march_2026.area_negative_ha)} ha</span>
                                </>
                              }
                              tone="hazard"
                            />
                            <MiniStat label={`${t("overview.inspector.agri.post")} · ${fmtDate(agri.dates.current_post)}`} value={<>{fmtNum(agri.stats.post_november_2026.ndvi_current_mean, 2)}</>} />
                          </div>
                          <p className="mt-2.5 line-clamp-2 text-[0.6875rem] leading-relaxed text-muted">
                            {locale === "my" ? agriCase?.short_my : agriCase?.short}
                          </p>
                          <div className="mt-3 flex flex-wrap gap-2">
                            <Link href="/agriculture" className={buttonClass("primary", "sm")}>
                              {t("overview.inspector.viewAgri")}
                              <ArrowRight size={13} />
                            </Link>
                            <Link href="/explore?case=magway-vegetation-2026" className={buttonClass("secondary", "sm")}>
                              {t("overview.inspector.openExplore")}
                            </Link>
                          </div>
                        </>
                      ) : selected.coverage === "national" && natRegions.get(selected.id) ? (
                        (() => {
                          const np = natRegions.get(selected.id)!;
                          const hazardsSorted = Object.entries(np.hazard).sort((a, b) => b[1].score - a[1].score).slice(0, 3);
                          return (
                            <>
                              <div className="mt-3">
                                <p className="text-[0.5625rem] font-semibold uppercase tracking-[0.06em] text-faint">{t("overview.inspector.nat.hazards")}</p>
                                <div className="mt-2 flex flex-col gap-2">
                                  {hazardsSorted.map(([hid, h]) => (
                                    <div key={hid} className="flex items-center gap-2">
                                      <span className="w-[5.5rem] shrink-0 truncate text-[0.6875rem] text-muted">
                                        {locale === "my" ? nat?.hazards.find((x) => x.id === hid)?.label_my : nat?.hazards.find((x) => x.id === hid)?.label}
                                      </span>
                                      <div className="min-w-0 flex-1"><ScoreBar score={h.score} height={5} /></div>
                                      <span className="telemetry w-8 shrink-0 text-right text-[0.6875rem] font-semibold text-ink-strong">{fmtNum(h.score, 0)}</span>
                                    </div>
                                  ))}
                                </div>
                              </div>
                              <div className="mt-3 grid grid-cols-2 gap-2">
                                <MiniStat label={t("overview.inspector.nat.crop")} value={<>{fmtNum(np.crop.cci, 1)} <span className="text-[0.6875rem] font-medium text-muted">CCI</span></>} tone="agri" />
                                <MiniStat label={t("agri.nat.yield")} value={<>{fmtNum(np.yield.t_per_ha, 2)} <span className="text-[0.6875rem] font-medium text-muted">t/ha</span></>} />
                                <MiniStat label={t("overview.inspector.nat.pest")} value={<>{fmtNum(np.pest.score, 0)}<span className="text-[0.625rem] text-muted"> / 100</span></>} tone={np.pest.score >= 55 ? "hazard" : undefined} />
                                <MiniStat label={t("overview.inspector.nat.confidence")} value={<>{np.confidence_pct}%</>} />
                              </div>
                              <p className="mt-2.5 text-[0.6875rem] leading-relaxed text-muted">{np.hazard[np.composite.top].driver}</p>
                              <div className="mt-3 flex flex-wrap gap-2">
                                <Link href="/disasters" className={buttonClass("primary", "sm")}>
                                  {t("overview.inspector.viewFlood")}
                                  <ArrowRight size={13} />
                                </Link>
                                <Link href="/agriculture" className={buttonClass("secondary", "sm")}>
                                  {t("overview.inspector.viewAgri")}
                                </Link>
                              </div>
                            </>
                          );
                        })()
                      ) : (
                        <div className="mt-3 rounded-md border border-dashed border-line bg-panel-2 px-3 py-3">
                          <div className="flex items-start gap-2.5">
                            <MapPin size={15} className="mt-0.5 shrink-0 text-faint" />
                            <div>
                              <p className="text-xs font-medium text-ink">{t("overview.inspector.notAnalyzed.title")}</p>
                              <p className="mt-1 text-[0.6875rem] leading-relaxed text-muted">{t("overview.inspector.notAnalyzed.body")}</p>
                            </div>
                          </div>
                          <Link href={`/explore?region=${selected.id}`} className={buttonClass("secondary", "sm", "mt-3")}>
                            {t("overview.inspector.openExplore")}
                          </Link>
                        </div>
                      )}
                    </>
                  ) : (
                    <p className="p-4 text-center text-xs text-muted">{t("overview.inspector.empty")}</p>
                  )}
                </div>
              </div>

            </div>
          </section>
          {/* Public district view */}
          {nat && <section ref={districtHost} className="scroll-mt-24 rounded-2xl border border-line bg-panel p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-ink">{locale==="my"?"ခရိုင်အလိုက် စိုက်ပျိုးရေး":"District agriculture and risks"}</h2>
                <p className="mt-1 text-xs text-muted">{regionalWeather ?
                  regionalWeather.name+" · "+regionalWeather.time[0]+" – "+regionalWeather.time[15]+" · "+regionalWeather.total+" mm · Open-Meteo" :
                  district ? (locale==="my"?"အများသုံး ဒေတာ":"Public district data")+" · "+nat.anchor_date :
                  locale==="my"?"မြေပုံပေါ်မှ ခရိုင်ရွေးပါ":"Select a district on the map or use the list."}</p>
              </div>
              <select aria-label={locale==="my"?"ခရိုင်":"District"} className="max-w-full rounded-lg border border-line bg-panel-2 px-3 py-2 text-sm text-ink" value={districtId} onChange={e=>selectDistrict(e.target.value)}>
                <option value="">{locale==="my"?"ခရိုင်ရွေးပါ":"Choose a district"}</option>
                {nat.regions.map(r=><optgroup key={r.id} label={locale==="my"?r.name_my:r.name}>
                  {nat.districts.filter(d=>d.region_id===r.id && !capitalDistricts.has(d.id)).map(d=><option key={d.id} value={d.id}>{d.name}</option>)}
                </optgroup>)}
                <optgroup label={locale==="my"?"နေပြည်တော်":"Nay Pyi Taw"}>{nat.districts.filter(d=>capitalDistricts.has(d.id)).map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</optgroup>
              </select>
            </div>
            {district && <DistrictBrief district={district} predictions={nat} language={locale}/>}
          </section>}

          {/* ---------------- Trend + region table ---------------- */}
          <section className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            <div className="panel flex flex-col overflow-hidden xl:col-span-7">
              <div className="flex flex-wrap items-start justify-between gap-2 border-b border-line px-3.5 py-2.5">
                <div className="min-w-0">
                  <p className="text-[0.8125rem] font-semibold text-ink-strong">{t("overview.trend.title")}</p>
                  <p className="mt-0.5 text-[0.6875rem] text-faint">{t("overview.trend.sub")}</p>
                </div>
                <div className="flex shrink-0 items-center gap-3 text-[0.6875rem] text-muted">
                  <span className="flex items-center gap-1.5">
                    <span className="h-[3px] w-4 rounded-full bg-agri" aria-hidden />
                    {t("overview.trend.ndvi")}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-[2px] bg-water/40" aria-hidden />
                    {t("overview.trend.rain")}
                  </span>
                </div>
              </div>
              <div ref={chartHost} className="min-h-[260px] px-2 pb-2 pt-1">
                {showChart && <TrendChart
                  series={agri.series}
                  weather={weather}
                  baseline={agri.stats.dry_march_2026.ndvi_baseline_mean}
                  theme={theme}
                  height={248}
                  ariaLabel={t("overview.trend.title")}
                />}
              </div>
              <p className="border-t border-line px-3.5 py-2 text-[0.625rem] text-faint">
                {t("overview.trend.gaps")} · {t("common.source")}: Sentinel-2 L2A · Open-Meteo ERA5-Land
              </p>
            </div>

            <div className="panel flex flex-col overflow-hidden xl:col-span-5">
              <div className="flex items-center justify-between border-b border-line px-3.5 py-2.5">
                <div>
                  <p className="text-[0.8125rem] font-semibold text-ink-strong">{t("overview.table.title")}</p>
                  <p className="mt-0.5 text-[0.6875rem] text-faint">{t("overview.table.sub")}</p>
                </div>
                <Badge tone="neutral" mono className="shrink-0">
                  {overview.regions.filter((r) => r.coverage).length} / {overview.regions.length}
                </Badge>
              </div>
              <div className="scroll-area min-h-0 flex-1" style={{ maxHeight: 292 }}>
                <table className="w-full table-fixed border-collapse text-left text-xs">
                  <colgroup>
                    <col />
                    <col className="w-[9rem]" />
                    <col className="w-[5.25rem]" />
                  </colgroup>
                  <thead className="sticky top-0 z-10 bg-panel-2 text-xs text-muted">
                    <tr>
                      <th scope="col" className="px-3.5 py-2 font-semibold">{t("overview.table.region")}</th>
                      <th scope="col" className="px-2 py-2 font-semibold">{t("overview.table.coverage")}</th>
                      <th scope="col" className="px-3 py-2 text-right font-semibold">{t("overview.table.findings")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {overview.regions.map((r) => {
                      const isSel = r.id === selectedId;
                      return (
                        <tr
                          key={r.id}
                          onClick={() => inspectRegion(r.id)}
                          className={cn(
                            "cursor-pointer border-t border-line transition-colors",
                            isSel ? "bg-accent-soft" : "hover:bg-panel-2",
                          )}
                        >
                          <td className="px-3.5 py-2">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                inspectRegion(r.id);
                              }}
                              aria-pressed={isSel}
                              className="block max-w-full text-left outline-none"
                            >
                              <span className={cn("block truncate font-medium", isSel ? "text-accent-strong" : "text-ink")}>
                                {locale === "my" && r.name_my ? r.name_my : r.name}
                              </span>
                              <span className="mt-0.5 block truncate text-[0.625rem] text-faint">
                                {r.headline ?? (locale === "my" ? r.name : r.name_my)}
                              </span>
                            </button>
                          </td>
                          <td className="px-2 py-2">
                            {r.coverage === "flood" ? (
                              <Badge tone="water" dot className="!px-1.5 !text-[0.625rem]">
                                {t("region.coverage.flood")}
                              </Badge>
                            ) : r.coverage === "vegetation" ? (
                              <Badge tone="agri" dot className="!px-1.5 !text-[0.625rem]">
                                {t("region.coverage.vegetation")}
                              </Badge>
                            ) : r.coverage === "national" ? (
                              <Badge tone="accent" dot className="!px-1.5 !text-[0.625rem]">
                                {t("region.coverage.national")}
                              </Badge>
                            ) : (
                              <span className="text-[0.625rem] text-faint">{t("region.coverage.none")}</span>
                            )}
                          </td>
                          <td className="telemetry px-3 py-2 text-right text-ink">
                            {r.findings_pending > 0 ? r.findings_pending - reviewedByRegion(r.id) : <span className="text-faint">—</span>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
          {nat ? (
            <section className="grid grid-cols-1 gap-4 xl:grid-cols-12">
              {/* Priority alerts */}
              <div className="panel flex min-w-0 flex-col overflow-hidden xl:col-span-5">
                <SectionTitle title={t("overview.alerts.title")} sub={t("overview.alerts.sub")} right={<Badge tone="critical" dot pulse>{nat.national.alerts.length}</Badge>} />
                <div className="scroll-area min-h-0 flex-1 divide-y divide-line" style={{ maxHeight: 300 }}>
                  {nat.national.alerts.map((a) => {
                    const np = natRegions.get(a.region_id);
                    return (
                      <Link key={a.district_id} href="/disasters" className="flex items-center gap-2.5 px-3 py-2 transition-colors hover:bg-panel-2">
                        <span className="telemetry w-10 shrink-0 text-[1.05rem] font-semibold" style={{ color: LEVEL_COLORS[a.level] }}>{fmtNum(a.score, 0)}</span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-xs font-medium text-ink">
                            {a.district}
                            <span className="ml-1.5 text-[0.625rem] font-normal text-faint">{np ? (locale === "my" ? np.name_my : np.name) : ""}</span>
                          </p>
                          <p className="mt-0.5 text-[0.625rem] text-muted">
                            {locale === "my" ? nat.hazards.find((h) => h.id === a.hazard)?.label_my : nat.hazards.find((h) => h.id === a.hazard)?.label}
                            {" · "}CCI {fmtNum(a.cci, 0)}
                          </p>
                        </div>
                        <LevelPill level={a.level} label={a.level === "high" ? t("level.high") : t("level.elevated")} className="shrink-0" />
                      </Link>
                    );
                  })}
                </div>
              </div>

              {/* 3-month outlook */}
              <div className="panel flex min-w-0 flex-col overflow-hidden xl:col-span-4">
                <SectionTitle title={t("overview.outlook.title")} sub={t("overview.outlook.sub")} />
                <div className="flex flex-col gap-2.5 px-3 py-3">
                  {outlook.map((o, i) => (
                    <div key={o.month} className="rounded-md border border-line bg-panel-2 px-2.5 py-2">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="text-[0.6875rem] font-semibold text-ink">{o.label}</p>
                        <p className="telemetry text-[0.625rem] text-faint">{fmtNum(o.expected_rain_mm, 0)} mm · {t("overview.outlook.rain")}</p>
                      </div>
                      <div className="mt-1.5 grid grid-cols-4 gap-1.5">
                        {([["flood", o.flood], ["drought", o.drought], ["cyclone", o.cyclone], ["wildfire", o.wildfire]] as const).map(([hid, score]) => (
                          <div key={hid} title={locale === "my" ? nat.hazards.find((h) => h.id === hid)?.label_my : nat.hazards.find((h) => h.id === hid)?.label}>
                            <div className="flex items-baseline justify-between gap-1">
                              <span className="truncate text-[0.5625rem] uppercase tracking-[0.04em] text-faint">
                                {locale === "my" ? nat.hazards.find((h) => h.id === hid)?.label_my : nat.hazards.find((h) => h.id === hid)?.label}
                              </span>
                              <span className="telemetry text-[0.625rem] font-semibold text-ink-strong">{fmtNum(score, 0)}</span>
                            </div>
                            <div className="mt-0.5"><ScoreBar score={score} height={3} /></div>
                          </div>
                        ))}
                      </div>
                      {i === 0 ? null : null}
                    </div>
                  ))}
                  <p className="text-[0.625rem] leading-relaxed text-faint">{nat.methods.outlook}</p>
                </div>
              </div>

              {/* Hazard classes nationwide */}
              <div className="panel flex min-w-0 flex-col overflow-hidden xl:col-span-3">
                <SectionTitle title={t("overview.hazardrank.title")} />
                <div className="flex flex-col gap-2.5 px-3 py-3">
                  {Object.entries(nat.national.hazard_rank)
                    .sort((a, b) => b[1] - a[1])
                    .map(([hid, score]) => (
                      <div key={hid}>
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="text-[0.6875rem] text-muted">
                            {locale === "my" ? nat.hazards.find((h) => h.id === hid)?.label_my : nat.hazards.find((h) => h.id === hid)?.label}
                          </span>
                          <span className="telemetry text-[0.6875rem] font-semibold text-ink-strong">{fmtNum(score, 1)}</span>
                        </div>
                        <div className="mt-1"><ScoreBar score={score} height={5} /></div>
                      </div>
                    ))}
                  <div className="mt-auto border-t border-line pt-2 text-[0.625rem] text-faint">
                    {t("overview.nat.updated")}: {fmtDate(nat.anchor_date)} · {nat.national.districts_elevated}/{nat.districts.length}
                  </div>
                </div>
              </div>
            </section>
          ) : null}
          <section className="recent-grid">
              {/* Recent investigations */}
              <div className="panel flex min-h-0 flex-col overflow-hidden">
                <div className="flex items-center justify-between border-b border-line px-3.5 py-2.5">
                  <p className="text-[0.8125rem] font-semibold text-ink-strong">{t("overview.investigations.title")}</p>
                  <Link href="/investigations" className="inline-flex items-center gap-1 text-[0.6875rem] font-medium text-muted transition-colors hover:text-accent-strong">
                    {t("nav.investigations")}
                    <ArrowRight size={12} />
                  </Link>
                </div>
                <div className="scroll-area min-h-0 flex-1 divide-y divide-line">
                  {list.length === 0 ? (
                    <p className="px-3.5 py-4 text-xs text-muted">{t("overview.recent.empty")}</p>
                  ) : (
                    list.slice(0, 5).map((inv) => {
                      const href = `/investigations?open=${encodeURIComponent(inv.id)}`;
                      const pending = pendingCount(inv);
                      return (
                        <Link key={inv.id} href={href} className="flex items-center gap-2.5 px-3.5 py-2.5 transition-colors hover:bg-panel-2">
                          <span
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-sm"
                            style={{
                              background: inv.kind === "flood" ? "var(--water-soft)" : "var(--agri-soft)",
                              color: inv.kind === "flood" ? "var(--water)" : "var(--agri)",
                            }}
                          >
                            {inv.kind === "flood" ? <Waves size={14} /> : <Sprout size={18} />}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-xs font-medium text-ink">
                              {inv.title}
                            </span>
                            <span className="mt-0.5 flex items-center gap-1.5 text-[0.625rem] text-faint">
                              <Clock size={10} />
                              {t("overview.recent.pending", { n: pending })}
                            </span>
                          </span>
                          <Badge tone={inv.kind === "flood" ? "water" : "agri"} mono className="shrink-0">
                            {inv.kind === "flood" ? "FLOOD" : "AGRI"}
                          </Badge>
                        </Link>
                      );
                    })
                  )}
                </div>
              </div>
          </section>
        </div>
      </div>
    </div>
  );
}
