"use client";

/** Nationwide hazard outlook — the prediction-first section of the Hazards page.
 * Six hazard classes, district choropleth, regional ranking and live hazard context. */

import { useMemo, useState, type ReactNode } from "react";
import { Activity, Flame, Info, Mountain, Sun, Waves, Wind } from "lucide-react";
import { NationalMap } from "@/components/map/NationalMap";
import { Segmented } from "@/components/ui/Segmented";
import { Callout } from "@/components/ui/Feedback";
import { Badge } from "@/components/ui/Badge";
import { usePublicJson } from "@/lib/data/hooks";
import { useLocale, useT } from "@/lib/i18n";
import { usePrefs } from "@/stores/prefs";
import { fmtDate, fmtNum } from "@/lib/utils";
import { LevelPill, ScoreBar, SectionTitle, LEVEL_COLORS } from "./NationalWidgets";
import type {
  HazardId,
  NationalHazardsContext,
  NationalPredictions,
  RegionIndexFile,
} from "@/lib/data/types";

const HAZARD_ICON: Record<HazardId, ReactNode> = {
  flood: <Waves size={13} />,
  drought: <Sun size={13} />,
  cyclone: <Wind size={13} />,
  earthquake: <Activity size={13} />,
  wildfire: <Flame size={13} />,
  landslide: <Mountain size={13} />,
};

export function NationalHazardsSection({ predictions }: { predictions: NationalPredictions }) {
  const t = useT();
  const locale = useLocale();
  const theme = usePrefs((s) => s.theme);
  const regionsFileQ = usePublicJson<RegionIndexFile>("/data/national/regions-index.json");
  const hazardsCtxQ = usePublicJson<NationalHazardsContext>("/data/national/hazards.json");
  const [hazardId, setHazardId] = useState<HazardId>("flood");

  const regions = regionsFileQ.data?.regions ?? [];
  const isMy = locale === "my";
  const hazardLabel = (h: { label: string; label_my: string }) => (isMy ? h.label_my || h.label : h.label);
  const levelLabel = (level: string) =>
    level === "high" ? t("level.high") : level === "elevated" ? t("level.elevated") : level === "moderate" ? t("level.moderate") : t("level.low");

  const districtScores = useMemo(() => {
    const m: Record<string, number> = {};
    for (const d of predictions.districts) m[d.id] = d.hazard[hazardId];
    return m;
  }, [predictions, hazardId]);

  const districtMeta = useMemo(() => {
    const out: Record<string, { name: string; region: string; level: string; note: string }> = {};
    const hz = predictions.hazards.find((h) => h.id === hazardId);
    const note = hz ? hazardLabel(hz) : hazardId;
    for (const d of predictions.districts) {
      const rp = predictions.regions.find((r) => r.id === d.region_id);
      out[d.id] = {
        name: d.name,
        region: rp ? (isMy ? rp.name_my : rp.name) : d.region_id,
        level: levelLabel(d.hazard_levels[hazardId]),
        note,
      };
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [predictions, hazardId, isMy]);

  const rankedRegions = useMemo(
    () => [...predictions.regions].sort((a, b) => b.hazard[hazardId].score - a.hazard[hazardId].score),
    [predictions, hazardId],
  );
  const topDistricts = useMemo(
    () => [...predictions.districts].sort((a, b) => b.hazard[hazardId] - a.hazard[hazardId]).slice(0, 10),
    [predictions, hazardId],
  );
  const nationalHazard = predictions.hazards.find((h) => h.id === hazardId);
  const methodKey: Record<HazardId, string> = {
    flood: "flood",
    drought: "drought",
    cyclone: "cyclone",
    earthquake: "earthquake",
    wildfire: "wildfire",
    landslide: "landslide",
  };

  return (
    <section className="panel flex flex-col overflow-hidden">
      <SectionTitle
        icon={HAZARD_ICON[hazardId]}
        title={t("hazards.national.title")}
        sub={`${t("hazards.national.sub")} · ${predictions.regions.length} ${t("overview.nat.regions")} · ${predictions.districts.length} ${t("overview.nat.districts")}`}
        right={
          <Segmented
            size="sm"
            ariaLabel={t("hazards.select")}
            value={hazardId}
            onChange={(v) => setHazardId(v)}
            options={predictions.hazards.map((h) => ({
              value: h.id,
              label: (
                <>
                  {HAZARD_ICON[h.id]}
                  <span className="hidden sm:inline">{hazardLabel(h)}</span>
                </>
              ),
              title: hazardLabel(h),
            }))}
          />
        }
      />

      <div className="grid grid-cols-1 gap-0 xl:grid-cols-12">
        {/* District choropleth */}
        <div className="flex flex-col border-b border-line xl:col-span-7 xl:border-b-0 xl:border-r">
          <div className="relative min-h-[380px] flex-1">
            <NationalMap
              theme={theme}
              regions={regions}
              selectedRegionId={null}
              onSelectRegion={() => undefined}
              districtScores={districtScores}
              districtMeta={districtMeta}
              scoreMode="hazard"
              showAttribution={false}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2">
            <p className="text-[0.6875rem] text-muted">
              {nationalHazard ? hazardLabel(nationalHazard) : ""} · {t("hazards.districts.legend")}
            </p>
            <div className="flex items-center gap-1.5">
              {(["low", "moderate", "elevated", "high"] as const).map((lv) => (
                <span key={lv} className="flex items-center gap-1 text-[0.5625rem] uppercase tracking-[0.05em] text-faint">
                  <span aria-hidden className="h-2.5 w-2.5 rounded-[2px]" style={{ background: LEVEL_COLORS[lv], boxShadow: `0 0 6px ${LEVEL_COLORS[lv]}55` }} />
                  {levelLabel(lv)}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Ranking + top districts */}
        <div className="flex min-w-0 flex-col gap-3 px-3.5 py-3 xl:col-span-5">
          <div>
            <p className="text-[0.8125rem] font-semibold text-ink-strong">{t("hazards.ranking.title")}</p>
            <p className="mt-0.5 text-[0.6875rem] text-faint">{t("hazards.ranking.sub")}</p>
            <div className="mt-2.5 flex flex-col gap-2">
              {rankedRegions.slice(0, 6).map((r, i) => (
                <div key={r.id} className="flex items-center gap-2.5">
                  <span className="telemetry w-4 shrink-0 text-right text-[0.6875rem] text-faint">{i + 1}</span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-xs font-medium text-ink">{isMy && r.name_my ? r.name_my : r.name}</span>
                      <span className="telemetry shrink-0 text-[0.6875rem] font-semibold text-ink-strong">{fmtNum(r.hazard[hazardId].score, 1)}</span>
                    </div>
                    <div className="mt-1">
                      <ScoreBar score={r.hazard[hazardId].score} height={4} />
                    </div>
                    <p className="mt-1 line-clamp-1 text-[0.625rem] leading-snug text-faint">{r.hazard[hazardId].driver}</p>
                  </div>
                  <LevelPill level={r.hazard[hazardId].level} label={levelLabel(r.hazard[hazardId].level)} className="shrink-0" />
                </div>
              ))}
            </div>
          </div>

          <div>
            <p className="text-[0.8125rem] font-semibold text-ink-strong">{t("hazards.topdistricts.title")}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {topDistricts.map((d) => (
                <span
                  key={d.id}
                  className="inline-flex items-center gap-1.5 rounded-full border border-line bg-panel-2 px-2 py-0.5 text-[0.6875rem]"
                  style={{ borderColor: `${LEVEL_COLORS[d.hazard_levels[hazardId]]}55` }}
                >
                  <span className="text-muted">{d.name}</span>
                  <span className="telemetry font-semibold" style={{ color: LEVEL_COLORS[d.hazard_levels[hazardId]] }}>
                    {fmtNum(d.hazard[hazardId], 0)}
                  </span>
                </span>
              ))}
            </div>
          </div>

          {/* hazard-specific live context */}
          {hazardId === "earthquake" && hazardsCtxQ.data?.earthquakes_recent?.length ? (
            <div>
              <p className="text-[0.8125rem] font-semibold text-ink-strong">{t("hazards.quakes.title")}</p>
              <ul className="mt-2 flex flex-col gap-1.5">
                {hazardsCtxQ.data.earthquakes_recent.slice(0, 5).map((q) => (
                  <li key={q.id} className="flex items-center gap-2 text-[0.6875rem]">
                    <Badge tone="hazard" mono className="!px-1.5 !text-[0.5625rem]">M{fmtNum(q.mag, 1)}</Badge>
                    <span className="truncate text-muted">{q.place}</span>
                    <span className="ml-auto shrink-0 text-faint">{fmtDate(new Date(q.time_ms).toISOString().slice(0, 10))}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-1.5 text-[0.625rem] text-faint">
                {t("hazards.quakes.count", { n: hazardsCtxQ.data.earthquake_count_since_2000 })} · USGS
              </p>
            </div>
          ) : null}

          {hazardId === "cyclone" && hazardsCtxQ.data?.cyclone_history?.length ? (
            <div>
              <p className="text-[0.8125rem] font-semibold text-ink-strong">{t("hazards.cyclones.title")}</p>
              <ul className="mt-2 flex flex-col gap-1.5">
                {hazardsCtxQ.data.cyclone_history.slice(-4).reverse().map((c) => (
                  <li key={c.name} className="flex items-center gap-2 text-[0.6875rem]">
                    <Badge tone="water" mono className="!px-1.5 !text-[0.5625rem]">Cat {c.category}</Badge>
                    <span className="font-medium text-ink">{c.name}</span>
                    <span className="text-faint">{fmtDate(c.date)}</span>
                    <span className="ml-auto hidden truncate text-muted sm:inline">{c.impact}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </div>

      <div className="border-t border-line px-3.5 py-2.5">
        <Callout tone="accent" icon={<Info size={14} />}>
          <span className="font-semibold">{t("hazards.methods")} — </span>
          {predictions.methods[methodKey[hazardId]]}
        </Callout>
      </div>
    </section>
  );
}
