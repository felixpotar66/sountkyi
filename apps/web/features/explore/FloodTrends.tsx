"use client";

import { useMemo } from "react";
import type { EChartsOption } from "echarts";
import { EChart } from "@/components/charts/EChart";
import { baseTooltip, chartTheme } from "@/lib/charts/theme";
import { useT } from "@/lib/i18n";
import { fmtInt } from "@/lib/utils";
import type { FloodCase, WeatherFile } from "@/lib/data/types";
import type { Theme } from "@/stores/prefs";

export function FloodTrends({ flood, weather, theme }: { flood: FloodCase; weather: WeatherFile; theme: Theme }) {
  const t = useT();

  const rainOption = useMemo<EChartsOption>(() => {
    const c = chartTheme(theme);
    const days = weather.daily.filter((d) => d.date >= "2024-08-20" && d.date <= "2024-10-08");
    const labels = days.map((d) => {
      const [, m, dd] = d.date.split("-");
      return `${Number(dd)}/${Number(m)}`;
    });
    return {
      animationDuration: 450,
      grid: { left: 34, right: 10, top: 16, bottom: 22 },
      tooltip: {
        ...baseTooltip(theme),
        trigger: "axis",
        axisPointer: { type: "shadow" },
        formatter: (params: unknown) => {
          const arr = Array.isArray(params) ? params : [params];
          const first = arr[0] as { dataIndex?: number } | undefined;
          const d = days[first?.dataIndex ?? 0];
          if (!d) return "";
          return `<div><div style="font-weight:600;margin-bottom:2px">${d.date}</div><div>Rainfall <b>${d.precip_mm ?? 0} mm</b></div></div>`;
        },
      },
      xAxis: {
        type: "category",
        data: labels,
        axisLine: { lineStyle: { color: c.axis } },
        axisTick: { show: false },
        axisLabel: { color: c.faint, fontSize: 9, interval: 6, margin: 6 },
      },
      yAxis: {
        type: "value",
        name: "mm",
        nameTextStyle: { color: c.faint, fontSize: 9, padding: [0, 0, 0, -22] },
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: c.faint, fontSize: 9 },
        splitLine: { lineStyle: { color: c.grid, type: "dashed" } },
      },
      series: [
        {
          type: "bar",
          data: days.map((d) => d.precip_mm ?? 0),
          barWidth: "62%",
          itemStyle: { color: c.water, opacity: theme === "dark" ? 0.62 : 0.7, borderRadius: [2, 2, 0, 0] },
          markArea: {
            silent: true,
            itemStyle: { color: c.hazard, opacity: 0.14 },
            label: { show: false },
            data: [[{ xAxis: "8/9" }, { xAxis: "12/9" }]],
          },
        },
      ],
    };
  }, [weather, theme]);

  const waterOption = useMemo<EChartsOption>(() => {
    const c = chartTheme(theme);
    const s = flood.stats;
    const rows = [
      { name: t("stat.waterPre"), value: s.water_pre_ha, color: c.neutral },
      { name: t("stat.waterPost"), value: s.water_post_ha, color: c.water },
      { name: t("stat.floodExtent"), value: s.flood_extent_ha, color: c.accent },
    ];
    return {
      animationDuration: 450,
      grid: { left: 4, right: 58, top: 6, bottom: 6, containLabel: true },
      tooltip: {
        ...baseTooltip(theme),
        trigger: "axis",
        axisPointer: { type: "shadow" },
        formatter: (params: unknown) => {
          const arr = Array.isArray(params) ? params : [params];
          const p = arr[0] as { dataIndex?: number } | undefined;
          const r = rows[p?.dataIndex ?? 0];
          return r ? `<div>${r.name}: <b>${fmtInt(r.value)} ha</b></div>` : "";
        },
      },
      xAxis: { type: "value", show: false },
      yAxis: {
        type: "category",
        inverse: true,
        data: rows.map((r) => r.name),
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: c.text, fontSize: 10 },
      },
      series: [
        {
          type: "bar",
          data: rows.map((r) => ({ value: r.value, itemStyle: { color: r.color, borderRadius: [0, 3, 3, 0] } })),
          barWidth: 14,
          label: {
            show: true,
            position: "right",
            color: c.ink,
            fontSize: 10,
            formatter: (p: { value?: unknown }) => `${fmtInt(Number(p.value))} ha`,
          },
        },
      ],
    };
  }, [flood, theme, t]);

  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="eyebrow !text-[0.625rem]">{t("explore.trends.flood.rain")}</p>
        <EChart option={rainOption} height={140} ariaLabel={t("explore.trends.flood.rain")} />
        <p className="mt-1 text-[0.625rem] text-faint">
          <span className="mr-1 inline-block h-2 w-2 rounded-[2px] bg-hazard/40 align-middle" aria-hidden />
          {t("explore.trends.flood.eventWindow")} · ERA5 reanalysis, nearest grid cell to Taungoo · not station data
        </p>
      </div>
      <div>
        <p className="eyebrow !text-[0.625rem]">{t("explore.trends.flood.water")}</p>
        <EChart option={waterOption} height={108} ariaLabel={t("explore.trends.flood.water")} />
        <p className="mt-1 text-[0.625rem] text-faint">
          Water = model water after permanent-water exclusion; flood extent = post-event water not present before the event. 1 px = 0.01 ha (10 m).
        </p>
      </div>
    </div>
  );
}
