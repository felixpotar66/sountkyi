"use client";

/** Nationwide crop-condition dashboard — the prediction-first section of the
 * Agriculture page: region selector, condition gauge, yield forecast, pest risk,
 * modeled series, and the all-region table. */

import { useMemo, useState } from "react";
import { Bug, Info, Sprout, TrendingDown, TrendingUp, Wheat } from "lucide-react";
import { NationalMap } from "@/components/map/NationalMap";
import { Segmented } from "@/components/ui/Segmented";
import { Callout } from "@/components/ui/Feedback";
import { Badge } from "@/components/ui/Badge";
import { usePublicJson } from "@/lib/data/hooks";
import { useLocale, useT } from "@/lib/i18n";
import { usePrefs } from "@/stores/prefs";
import { cn, fmtInt, fmtNum, fmtSigned } from "@/lib/utils";
import { ScoreBar, ScoreGauge, SectionTitle, Sparkline } from "./NationalWidgets";
import type { NationalPredictions, RegionIndexFile, RegionPrediction } from "@/lib/data/types";

export function NationalAgriSection({ predictions }: { predictions: NationalPredictions }) {
  const t = useT();
  const locale = useLocale();
  const theme = usePrefs((s) => s.theme);
  const regionsFileQ = usePublicJson<RegionIndexFile>("/data/national/regions-index.json");
  const [regionId, setRegionId] = useState<string>(predictions.regions[0]?.id ?? "bago");

  const isMy = locale === "my";
  const regions = regionsFileQ.data?.regions ?? [];
  const region = useMemo(
    () => predictions.regions.find((r) => r.id === regionId) ?? predictions.regions[0],
    [predictions, regionId],
  );
  const districtScores = useMemo(() => {
    const m: Record<string, number> = {};
    for (const d of predictions.districts) if (d.region_id === regionId) m[d.id] = d.crop.cci;
    return m;
  }, [predictions, regionId]);

  const districtMeta = useMemo(() => {
    const out: Record<string, { name: string; region: string; level: string; note: string }> = {};
    const rp = predictions.regions.find((r) => r.id === regionId);
    const regionName = rp ? (isMy && rp.name_my ? rp.name_my : rp.name) : regionId;
    for (const d of predictions.districts) {
      if (d.region_id !== regionId) continue;
      out[d.id] = { name: d.name, region: regionName, level: `${Math.round(d.crop.cci)}/100`, note: t("agri.nat.cci") };
    }
    return out;
  }, [predictions, regionId, isMy, t]);

  const ranked = useMemo(() => [...predictions.regions].sort((a, b) => b.crop.cci - a.crop.cci), [predictions]);
  const regionName = (r: RegionPrediction) => (isMy && r.name_my ? r.name_my : r.name);

  if (!region) return null;
  const series = region.series;
  const ndviVals = series.map((s) => s.ndvi_proxy);

  return (
    <section className="panel flex flex-col overflow-hidden">
      <SectionTitle
        icon={<Sprout size={13} />}
        title={t("agri.nat.title")}
        sub={t("agri.nat.sub")}
        right={
          <Segmented
            size="sm"
            ariaLabel={t("agri.nat.region")}
            value={regionId}
            onChange={(v) => setRegionId(v)}
            options={predictions.regions.map((r) => ({
              value: r.id,
              label: <span className="hidden md:inline">{regionName(r)}</span>,
              title: regionName(r),
            }))}
          />
        }
      />

      <div className="grid grid-cols-1 gap-0 xl:grid-cols-12">
        {/* Region prediction cards */}
        <div className="flex flex-col gap-3 border-b border-line px-3.5 py-3 xl:col-span-5 xl:border-b-0 xl:border-r">
          <div className="flex items-center gap-3">
            <ScoreGauge value={region.crop.cci} label={t("agri.nat.cci")} sub={t("agri.nat.anomaly")} mode="crop" size={124} />
            <div className="min-w-0 flex-1">
              <div className="flex items-baseline gap-2">
                <span className="text-[1.05rem] font-semibold text-ink-strong">{regionName(region)}</span>
                <Badge tone={region.crop.anomaly >= 0 ? "ok" : "hazard"} mono>
                  {region.crop.anomaly >= 0 ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
                  {fmtSigned(region.crop.anomaly, 1)}
                </Badge>
              </div>
              <p className="mt-1 text-[0.6875rem] leading-relaxed text-muted">
                {t("agri.nat.crops")}: {region.dominant_crops.join(" · ")}
              </p>
              <p className="mt-0.5 text-[0.6875rem] leading-relaxed text-faint">
                {t("agri.nat.cropland")}: {fmtInt(region.cropland_ha)} ha · {t("agri.nat.confidence")} {region.confidence_pct}%
              </p>
              <div className="mt-2 flex items-center gap-2">
                <span className="text-[0.6875rem] text-muted">{t("agri.nat.ndvi")}</span>
                <Sparkline values={ndviVals} mode="crop" width={110} height={26} />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-md border border-line bg-panel-2 px-2.5 py-2">
              <p className="flex items-center gap-1 text-[0.5625rem] uppercase tracking-[0.06em] text-faint">
                <Wheat size={10} /> {t("agri.nat.yield")}
              </p>
              <p className="telemetry mt-1 text-[1.05rem] font-semibold leading-none text-agri-strong">{fmtNum(region.yield.t_per_ha, 2)}</p>
              <p className="mt-0.5 text-[0.5625rem] text-faint">t/ha · {region.yield.main_crop}</p>
            </div>
            <div className="rounded-md border border-line bg-panel-2 px-2.5 py-2">
              <p className="flex items-center gap-1 text-[0.5625rem] uppercase tracking-[0.06em] text-faint">
                <Wheat size={10} /> {t("agri.nat.production")}
              </p>
              <p className="telemetry mt-1 text-[1.05rem] font-semibold leading-none text-ink-strong">{fmtInt(region.yield.production_t)}</p>
              <p className="mt-0.5 text-[0.5625rem] text-faint">t · {region.yield.confidence_pct}% conf.</p>
            </div>
            <div className="rounded-md border border-line bg-panel-2 px-2.5 py-2">
              <p className="flex items-center gap-1 text-[0.5625rem] uppercase tracking-[0.06em] text-faint">
                <Bug size={10} /> {t("agri.nat.pest")}
              </p>
              <p className="telemetry mt-1 text-[1.05rem] font-semibold leading-none" style={{ color: `var(--${region.pest.level === "high" || region.pest.level === "elevated" ? "hazard" : "ok"})` }}>
                {fmtNum(region.pest.score, 0)}
              </p>
              <div className="mt-1.5">
                <ScoreBar score={region.pest.score} height={4} />
              </div>
              <p className="mt-0.5 line-clamp-1 text-[0.5625rem] text-faint">{region.pest.driver}</p>
            </div>
          </div>

          {/* 3-month outlook */}
          <div className="rounded-md border border-line bg-panel-2 px-2.5 py-2">
            <p className="text-[0.5625rem] uppercase tracking-[0.06em] text-faint">{t("agri.nat.outlook")}</p>
            <div className="mt-1.5 grid grid-cols-3 gap-2">
              {region.outlook.map((o) => (
                <div key={o.month}>
                  <p className="text-[0.625rem] font-medium text-muted">{o.label}</p>
                  <p className="telemetry mt-0.5 text-[0.6875rem] text-ink-strong">
                    {fmtNum(o.flood, 0)} <span className="text-faint">fld</span> · {fmtNum(o.drought, 0)} <span className="text-faint">drt</span>
                  </p>
                  <p className="telemetry text-[0.5625rem] text-faint">{fmtNum(o.expected_rain_mm, 0)} mm</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* District crop choropleth */}
        <div className="flex flex-col border-b border-line xl:col-span-4 xl:border-b-0 xl:border-r">
          <div className="relative min-h-[320px] flex-1">
            <NationalMap
              theme={theme}
              regions={regions}
              selectedRegionId={regionId}
              onSelectRegion={(id) => setRegionId(id)}
              districtScores={districtScores}
              districtMeta={districtMeta}
              scoreMode="crop"
              showAttribution={false}
            />
          </div>
        </div>

        {/* All-region table */}
        <div className="flex min-w-0 flex-col xl:col-span-3">
          <div className="flex items-center justify-between border-b border-line px-3 py-2">
            <p className="text-[0.8125rem] font-semibold text-ink-strong">{t("agri.nat.table")}</p>
            <Badge tone="neutral" mono className="!px-1.5 !text-[0.5625rem]">{predictions.regions.length}</Badge>
          </div>
          <div className="scroll-area min-h-0 flex-1" style={{ maxHeight: 380 }}>
            <table className="w-full table-fixed border-collapse text-left text-[0.6875rem]">
              <thead className="sticky top-0 z-10 bg-panel-2 text-[0.5625rem] uppercase tracking-[0.05em] text-faint">
                <tr>
                  <th scope="col" className="px-2.5 py-1.5 font-semibold">{t("overview.table.region")}</th>
                  <th scope="col" className="px-1 py-1.5 text-right font-semibold">{t("agri.nat.table.cci")}</th>
                  <th scope="col" className="px-1 py-1.5 text-right font-semibold">{t("agri.nat.table.yield")}</th>
                  <th scope="col" className="px-2.5 py-1.5 text-right font-semibold">{t("agri.nat.table.pest")}</th>
                </tr>
              </thead>
              <tbody>
                {ranked.map((r) => (
                  <tr
                    key={r.id}
                    onClick={() => setRegionId(r.id)}
                    className={cn("cursor-pointer border-t border-line transition-colors", r.id === regionId ? "bg-agri-soft" : "hover:bg-panel-2")}
                  >
                    <td className="max-w-0 truncate px-2.5 py-1.5 font-medium text-ink">{regionName(r)}</td>
                    <td className="telemetry px-1 py-1.5 text-right font-semibold text-ink-strong">{fmtNum(r.crop.cci, 0)}</td>
                    <td className="telemetry px-1 py-1.5 text-right text-muted">{fmtNum(r.yield.t_per_ha, 1)}</td>
                    <td className="telemetry px-2.5 py-1.5 text-right" style={{ color: r.pest.score >= 55 ? "var(--hazard)" : "var(--ok)" }}>
                      {fmtNum(r.pest.score, 0)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="border-t border-line px-3.5 py-2.5">
        <Callout tone="agri" icon={<Info size={14} />}>
          <span className="font-semibold">{t("hazards.methods")} — </span>
          {predictions.methods.crop} {predictions.methods.yield}
        </Callout>
      </div>
    </section>
  );
}
