"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import {
  Activity,
  ArrowUpRight,
  CloudRain,
  Flame,
  MapPin,
  Mountain,
  Satellite,
  Sprout,
  Sun,
  Waves,
  Wheat,
  Wind,
} from "lucide-react";
import { useLocale, useT } from "@/lib/i18n";
import { navItemForPath } from "@/lib/nav";
import { usePrefs } from "@/stores/prefs";
import { usePublicJson } from "@/lib/data/hooks";
import type { NationalPredictions, RegionIndexFile, DistrictPrediction, HazardId } from "@/lib/data/types";
import { placeId } from "@/lib/data/places";
import { NationalMap } from "@/components/map/NationalMap";
import { Skeleton } from "@/components/ui/Feedback";
import { DistrictBrief } from "./DistrictBrief";
import { useScope } from "./Scope";
import { OfficialPanel } from "./OfficialPanel";
import { SatellitePanel } from "./SatellitePanel";
import { useLocalWeather } from "./useLocalWeather";
import { ScoreBar } from "./NationalWidgets";
import { AISituationBrief, DistrictCompareMatrix, DriverWaterfall, OutlookTrajectoryChart } from "./AIIntelligence";
import { WorkspaceTools } from "./WorkspaceTools";
import "./regional.css";

const HAZARD_ICONS: Record<HazardId, typeof Waves> = {
  flood: Waves,
  drought: Sun,
  cyclone: Wind,
  earthquake: Activity,
  wildfire: Flame,
  landslide: Mountain,
};

export function RegionalWorkspace() {
  const predictions = usePublicJson<NationalPredictions>("/data/national/predictions.json");
  const locale = useLocale();
  if (!predictions.data)
    return predictions.isError ? (
      <div className="grid h-full place-items-center p-6">
        <button className="obs-button" onClick={() => predictions.refetch()}>
          {locale === "my" ? "ပြန်ကြိုးစားပါ" : "Try again"}
        </button>
      </div>
    ) : (
      <div className="mx-auto grid max-w-[1550px] gap-4 p-4 sm:p-6 lg:px-8" aria-busy="true">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="space-y-2">
            <Skeleton className="h-3 w-28" />
            <Skeleton className="h-8 w-48" />
          </div>
          <div className="flex gap-2">
            <Skeleton className="h-9 w-36" />
            <Skeleton className="h-9 w-36" />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
        <Skeleton className="h-[465px]" />
      </div>
    );
  return <Workspace data={predictions.data} />;
}
function Workspace({ data }: { data: NationalPredictions }) {
  const locale = useLocale(),
    my = locale === "my",
    tr = (a: string, b: string) => (my ? b : a),
    t = useT();
  const path = usePathname(),
    page = path.slice(1),
    title = t(navItemForPath(path)!.key);
  const overview = page === "overview",
    agri = page === "agriculture",
    hazards = page === "disasters",
    explore = page === "explore";
  const { area, district, choose, snapshot } = useScope();
  const query = useSearchParams();
  const theme = usePrefs((s) => s.theme);
  const regions = usePublicJson<RegionIndexFile>("/data/national/regions-index.json").data?.regions;
  const names = [...data.regions, { id: "naypyitaw", name: "Nay Pyi Taw", name_my: "နေပြည်တော်" }].sort(
    (a, b) => a.name.localeCompare(b.name),
  );
  const label = (id: string) => {
    const n = names.find((r) => r.id === id);
    return n ? (my ? n.name_my : n.name) : tr("Myanmar", "မြန်မာနိုင်ငံ");
  };
  const region = names.find((r) => r.id === area);
  const selected = data.districts.find((d) => d.id === district);
  const select = (id: string) => {
    const d = data.districts.find((row) => row.id === id);
    choose(d ? placeId(d) : area, d?.id);
  };
  const pool = data.districts.filter((d) => !area || placeId(d) === area);
  const rows = selected ? [selected] : pool;
  const name = selected ? selected.name + " · " + label(placeId(selected)) : label(area);
  const avg = (fn: (d: DistrictPrediction) => number) => rows.reduce((n, d) => n + fn(d), 0) / rows.length;
  const model = !district && area !== "mandalay" ? data.regions.find((r) => r.id === area) : undefined;
  const total = !area
    ? data.national.production_forecast_t
    : (model?.yield.production_t ?? rows.reduce((n, d) => n + d.yield.production_t, 0));
  const weather = useLocalWeather(district || area || undefined);
  const [layer, setLayer] = useState<HazardId | "crop" | "pest">(agri ? "crop" : "flood");
  const [kind, setKind] = useState<"ndvi" | "flood">(
    agri ? "ndvi" : explore && snapshot ? snapshot.kind : "flood",
  );
  const score = (d: DistrictPrediction) =>
    layer === "crop" ? d.crop.cci : layer === "pest" ? d.pest : d.hazard[layer];
  const options = [
    ...data.hazards.map((h) => ({ id: h.id, label: my ? h.label_my : h.label })),
    { id: "crop", label: tr("Crop condition", "သီးနှံအခြေအနေ") },
    { id: "pest", label: tr("Pest risk", "ပိုးမွှားအန္တရာယ်") },
  ];
  const metric = options.find((h) => h.id === layer)!.label;
  const topHazardEntry = (() => {
    const hazardIds = data.hazards.map((h) => h.id);
    if (!area) {
      const id = (hazardIds.includes(data.national.max_hazard as HazardId)
        ? data.national.max_hazard
        : "flood") as HazardId;
      return {
        id,
        score: data.national.hazard_rank[id] ?? 0,
      };
    }
    if (selected) {
      const id = (hazardIds.includes(selected.composite.top as HazardId)
        ? selected.composite.top
        : hazardIds[0]) as HazardId;
      return { id, score: selected.hazard[id] };
    }
    if (model) {
      const id = model.composite.top;
      return { id, score: model.hazard[id].score };
    }
    let bestId: HazardId = hazardIds[0];
    let bestVal = -1;
    for (const hid of hazardIds) {
      const v = avg((d) => d.hazard[hid]);
      if (v > bestVal) {
        bestVal = v;
        bestId = hid;
      }
    }
    return { id: bestId, score: Math.max(0, bestVal) };
  })();
  const topHazardMeta = data.hazards.find((h) => h.id === topHazardEntry.id);
  const topHazardName = topHazardMeta ? (my ? topHazardMeta.label_my : topHazardMeta.label) : topHazardEntry.id;
  const TopHazardIcon = HAZARD_ICONS[topHazardEntry.id] ?? Waves;
  const topHazardTone =
    topHazardEntry.id === "flood" || topHazardEntry.id === "cyclone" ? "water" : "hazard";
  useEffect(() => {
    const r = query.get("region"),
      d = query.get("district");
    if (d && data.districts.some((x) => x.id === d)) select(d);
    else if (r && names.some((n) => n.id === r)) choose(r);
    document.getElementById("main")?.scrollTo(0, 0);
    // Apply a deep link only when its URL changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path, query]);
  const items = [
    {
      href: "/disasters",
      label: my ? `အမြင့်ဆုံးဘေး · ${topHazardName}` : `Top hazard · ${topHazardName}`,
      value: topHazardEntry.score.toFixed(1),
      unit: "/ 100",
      icon: TopHazardIcon,
      tone: topHazardTone,
    },
    {
      href: "/agriculture",
      label: tr("Crop condition", "သီးနှံအခြေအနေ"),
      value: (!area ? data.national.mean_cci : (model?.crop.cci ?? avg((d) => d.crop.cci))).toFixed(1),
      unit: "/ 100",
      icon: Sprout,
      tone: "agri",
    },
    {
      href: "/agriculture",
      label: tr("Production", "ထုတ်လုပ်မှု"),
      value: Math.round(total).toLocaleString("en"),
      unit: "t",
      icon: Wheat,
      tone: "accent",
    },
    {
      href: "/disasters",
      label: weather ? tr("16-day rain", "၁၆ ရက်မိုး") : tr("Elevated or high", "အန္တရာယ်များ"),
      value: weather ? weather.total.toFixed(1) : rows.filter((d) => d.composite.score >= 55).length,
      unit: weather ? "mm" : tr("districts", "ခရိုင်"),
      icon: CloudRain,
      tone: "hazard",
    },
  ];
  const map = (
    <section className="panel overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line p-4">
        <h2 className="font-semibold">
          {tr("District comparison", "ခရိုင်နှိုင်းယှဉ်မှု")} · {label(area)}
        </h2>
        <select
          aria-label={tr("Map layer", "မြေပုံအလွှာ")}
          className="obs-select"
          value={layer}
          onChange={(e) => setLayer(e.target.value as typeof layer)}
        >
          {options.map((h) => (
            <option value={h.id} key={h.id}>
              {h.label}
            </option>
          ))}
        </select>
      </div>
      <div className="grid lg:grid-cols-[1.35fr_1fr]">
        <div className="relative h-[420px] bg-panel-2 sm:h-[465px]">
          {regions && (
            <NationalMap
              theme={theme}
              regions={regions}
              selectedRegionId={area || null}
              focusDistricts={area ? rows.map((d) => d.id).join(",") : undefined}
              onSelectRegion={choose}
              onSelectDistrict={select}
              scoreMode={layer === "crop" ? "crop" : "hazard"}
              districtScores={Object.fromEntries(data.districts.map((d) => [d.id, score(d)]))}
              districtMeta={Object.fromEntries(
                data.districts.map((d) => [
                  d.id,
                  { name: d.name, region: label(placeId(d)), level: metric },
                ]),
              )}
            />
          )}
          <div className="absolute bottom-5 left-3 rounded-md bg-panel px-3 py-2 text-xs">
            <div className="mb-1">{metric}</div>
            <div className="flex items-center gap-2">
              0{" "}
              <span
                className="block h-1.5 w-20 rounded"
                style={{
                  background:
                    "linear-gradient(" +
                    (layer === "crop" ? 270 : 90) +
                    "deg,#2f9e63,#d9a521,#e2712a,#d94343)",
                }}
              />
              100
            </div>
          </div>
        </div>
        <div className="max-h-[465px] overflow-auto border-l border-line">
          <div className="sticky top-0 z-10 flex justify-between bg-panel-2 px-4 py-3 text-xs text-muted">
            <span>
              {pool.length} {tr("districts", "ခရိုင်")}
            </span>
            <span>{metric} / 100</span>
          </div>
          {[...pool]
            .sort((a, b) => score(b) - score(a))
            .map((d) => (
              <button
                key={d.id}
                aria-pressed={d.id === district}
                onClick={() => select(d.id)}
                className="grid w-full grid-cols-[1fr_28%_3rem] items-center gap-3 border-b border-line px-4 py-2 text-left text-sm hover:bg-panel-2 aria-pressed:bg-accent-soft"
              >
                <span>
                  {d.name}
                  <small className="block text-muted">{label(placeId(d))}</small>
                </span>
                <ScoreBar score={score(d)} mode={layer === "crop" ? "crop" : "hazard"} />
                <strong className="text-right tabular-nums">{score(d).toFixed(1)}</strong>
              </button>
            ))}
        </div>
      </div>
    </section>
  );
  const official = <OfficialPanel area={area} regionMy={region?.name_my ?? ""} my={my} />;
  const sat = <SatellitePanel ids={rows.map((d) => d.id)} name={name} kind={kind} my={my} />;
  return (
    <div className="obs-work mx-auto grid max-w-[1550px] min-w-0 gap-4 p-3 sm:gap-5 sm:p-6 lg:px-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-accent-strong">
            <MapPin size={14} />
            {name}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
        </div>
        <div className="flex min-w-0 flex-wrap items-end gap-2">
          <label className="grid gap-1 text-xs text-muted">
            {tr("State or region", "ပြည်နယ် / တိုင်း")}
            <select
              aria-label={tr("Region", "ဒေသ")}
              className="obs-select"
              value={area}
              onChange={(e) => choose(e.target.value)}
            >
              <option value="">{tr("All Myanmar", "မြန်မာတစ်နိုင်ငံလုံး")}</option>
              {names.map((n) => (
                <option key={n.id} value={n.id}>
                  {label(n.id)}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-xs text-muted">
            {tr("District", "ခရိုင်")}
            <select
              aria-label={tr("District", "ခရိုင်")}
              className="obs-select"
              value={district}
              onChange={(e) => select(e.target.value)}
            >
              <option value="">{tr("All districts", "ခရိုင်အားလုံး")}</option>
              {names
                .filter((n) => !area || area === n.id)
                .map((n) => (
                  <optgroup key={n.id} label={label(n.id)}>
                    {data.districts
                      .filter((d) => placeId(d) === n.id)
                      .map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                  </optgroup>
                ))}
            </select>
          </label>
          {area && (
            <button className="obs-button" onClick={() => choose("")}>
              {tr("Reset", "ပြန်စရန်")}
            </button>
          )}
        </div>
      </header>
      {(overview || agri || hazards || explore) && (
        <>
          <div>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
              <span>
                {data.anchor_date} ·{" "}
                {!area
                  ? tr("National model", "နိုင်ငံလုံးဆိုင်ရာ မော်ဒယ်")
                  : model
                    ? tr("Regional model", "ဒေသမော်ဒယ်")
                    : selected
                      ? tr("District model", "ခရိုင်မော်ဒယ်")
                      : tr(
                          "District mean scores & total output",
                          "ခရိုင်ပျမ်းမျှအမှတ်နှင့် စုစုပေါင်းထွက်နှုန်း",
                        )}
                {weather && " · " + weather.time[0] + " → " + weather.time[15]}
              </span>
              {overview ? (
                <Link className="obs-button" href="/explore">
                  <Satellite size={15} />
                  {tr("Compare satellite images", "ဂြိုဟ်တုပုံနှိုင်းရန်")}
                </Link>
              ) : (
                <div className="flex gap-1">
                  {(["flood", "ndvi"] as const).map((k) => (
                    <button
                      key={k}
                      className="obs-button"
                      aria-pressed={kind === k}
                      onClick={() => setKind(k)}
                    >
                      {k === "flood" ? tr("Flood", "ရေလွှမ်းမှု") : "NDVI"}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2 sm:gap-3 xl:grid-cols-4">
              {items.map(({ href, label, value, unit, icon: Icon, tone }) => (
                <Link
                  className="panel metric-card min-w-0 p-3 sm:p-4"
                  data-tone={tone}
                  key={label}
                  href={href}
                >
                  <div className="flex items-center gap-2 text-xs text-muted">
                    <Icon size={17} style={{ color: "var(--" + tone + ")" }} />
                    {label}
                    <ArrowUpRight size={15} className="ml-auto" />
                  </div>
                  <p className="mt-3 text-lg font-semibold tracking-tight tabular-nums sm:text-2xl">
                    {value} <small className="text-xs font-normal text-muted">{unit}</small>
                  </p>
                </Link>
              ))}
            </div>
          </div>
          <AISituationBrief
            predictions={data}
            region={model ?? (selected ? data.regions.find((r) => r.id === selected.region_id) ?? null : null)}
            district={selected ?? null}
            focusLabel={name}
          />
          {(() => {
            const focusRegion =
              model ??
              (selected ? data.regions.find((r) => r.id === selected.region_id) : undefined) ??
              [...data.regions].sort((a, b) => b.composite.score - a.composite.score)[0];
            const hazId = (selected ? selected.composite.top : focusRegion?.composite.top) as HazardId | undefined;
            const hazFactors = selected?.top_factors?.hazard ?? (hazId && focusRegion ? focusRegion.hazard[hazId]?.factors : undefined) ?? [];
            const hazScore = selected ? selected.composite.score : (focusRegion?.composite.score ?? 0);
            const cropFactors = selected?.top_factors?.crop ?? focusRegion?.crop.factors ?? [];
            const cropScore = selected ? selected.crop.cci : (focusRegion?.crop.cci ?? 0);
            if (!hazFactors.length && !cropFactors.length) return null;
            return (
              <div className="grid gap-3 lg:grid-cols-2">
                {hazFactors.length > 0 && hazId && (
                  <DriverWaterfall
                    title={
                      my
                        ? `${selected ? selected.name : focusRegion?.name_my ?? ""} · ${options.find((h) => h.id === hazId)?.label ?? hazId}`
                        : `${selected ? selected.name : focusRegion?.name ?? ""} · Top hazard (${hazId})`
                    }
                    score={hazScore}
                    factors={hazFactors}
                    confidencePct={focusRegion?.confidence_pct}
                    tone="hazard"
                    compact
                  />
                )}
                {cropFactors.length > 0 && (
                  <DriverWaterfall
                    title={
                      my
                        ? `${selected ? selected.name : focusRegion?.name_my ?? ""} · သီးနှံအခြေအနေ (CCI)`
                        : `${selected ? selected.name : focusRegion?.name ?? ""} · Crop Condition Index`
                    }
                    score={cropScore}
                    factors={cropFactors}
                    confidencePct={focusRegion?.yield.confidence_pct}
                    tone="agri"
                    compact
                  />
                )}
              </div>
            );
          })()}
          {overview ? map : sat}
          {overview && model && <OutlookTrajectoryChart region={model} />}
          {overview && !selected && <DistrictCompareMatrix districts={pool.length >= 2 ? pool : data.districts} />}
          {selected && <DistrictBrief district={selected} predictions={data} language={locale} />}
          {official}
          {!overview && map}
        </>
      )}
      {!overview && !agri && !hazards && !explore && (
        <WorkspaceTools
          page={page}
          data={data}
          rows={rows}
          name={name}
          my={my}
          regionMy={region?.name_my ?? ""}
        />
      )}
      {(page === "data" || page === "reports" || page === "simulation") && official}
    </div>
  );
}
