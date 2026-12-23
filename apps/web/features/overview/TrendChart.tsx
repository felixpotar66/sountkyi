"use client";

import { useMemo } from "react";
import type { EChartsOption } from "echarts";
import { EChart } from "@/components/charts/EChart";
import { baseTooltip, chartTheme } from "@/lib/charts/theme";
import type { AgriSeriesPoint, WeatherFile } from "@/lib/data/types";
import type { Theme } from "@/stores/prefs";
import { fmtNum } from "@/lib/utils";

function monthRange(startYm: string, endYm: string): string[] {
  const [sy, sm] = startYm.split("-").map(Number);
  const [ey, em] = endYm.split("-").map(Number);
  const out: string[] = [];
  let y = sy;
  let m = sm;
  while (y < ey || (y === ey && m <= em)) {
    out.push(`${y}-${String(m).padStart(2, "0")}`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return out;
}

function shortMonth(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  const names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${names[m - 1]} '${String(y).slice(2)}`;
}

export function TrendChart({
  series,
  weather,
  baseline,
  theme,
  height = 236,
  ariaLabel,
}: {
  series: Pick<AgriSeriesPoint, "month" | "ndvi_cropland_mean">[];
  weather: Pick<WeatherFile, "monthly">;
  baseline: number;
  theme: Theme;
  height?: number;
  ariaLabel: string;
}) {
  const option = useMemo<EChartsOption>(() => {
    const c = chartTheme(theme);
    const months = monthRange("2024-03", "2026-12");
    const labels = months.map(shortMonth);
    const ndviBy = new Map(series.map((s) => [s.month, s.ndvi_cropland_mean]));
    const rainBy = new Map(weather.monthly.map((m) => [m.month, m]));
    const maxRain = Math.max(100, ...months.map((m) => rainBy.get(m)?.precip_mm ?? 0));
    const rainMax = Math.ceil(maxRain / 100) * 100;

    return {
      animationDuration: 500,
      grid: { left: 40, right: 44, top: 30, bottom: 24 },
      tooltip: {
        ...baseTooltip(theme),
        trigger: "axis",
        axisPointer: { type: "line", lineStyle: { color: c.axis, width: 1 } },
        formatter: (params: unknown) => {
          const arr = Array.isArray(params) ? params : [params];
          const first = arr[0] as { dataIndex?: number } | undefined;
          const idx = first?.dataIndex ?? 0;
          const ym = months[idx];
          if (!ym) return "";
          const n = ndviBy.get(ym);
          const r = rainBy.get(ym);
          const ndviTxt = n === null || n === undefined ? `<span style="color:${c.faint}">no low-cloud scene</span>` : `<b>${fmtNum(n, 2)}</b>`;
          const rainTxt = r ? `<b>${fmtNum(r.precip_mm, 1)} mm</b>${r.anomaly_pct !== null && r.anomaly_pct !== undefined ? ` <span style="color:${c.faint}">(${r.anomaly_pct > 0 ? "+" : ""}${fmtNum(r.anomaly_pct, 0)}% vs clim.)</span>` : ""}` : "—";
          return `<div style="min-width:150px"><div style="font-weight:600;margin-bottom:4px">${shortMonth(ym)} ${ym.slice(0, 4)}</div><div style="display:flex;justify-content:space-between;gap:14px"><span style="color:${c.text}">Cropland NDVI</span><span>${ndviTxt}</span></div><div style="display:flex;justify-content:space-between;gap:14px"><span style="color:${c.text}">Rainfall</span><span>${rainTxt}</span></div></div>`;
        },
      },
      xAxis: {
        type: "category",
        data: labels,
        axisLine: { lineStyle: { color: c.axis } },
        axisTick: { show: false },
        axisLabel: { color: c.faint, fontSize: 10, interval: 5, margin: 8 },
      },
      yAxis: [
        {
          type: "value",
          name: "NDVI",
          min: 0.3,
          max: 1.0,
          interval: 0.1,
          nameTextStyle: { color: c.faint, fontSize: 10, align: "left", padding: [0, 0, 0, -28] },
          axisLine: { show: false },
          axisTick: { show: false },
          axisLabel: { color: c.faint, fontSize: 10, formatter: (v: number) => v.toFixed(1) },
          splitLine: { lineStyle: { color: c.grid, type: "dashed" } },
        },
        {
          type: "value",
          name: "mm",
          min: 0,
          max: rainMax,
          interval: rainMax / 4,
          nameTextStyle: { color: c.faint, fontSize: 10, align: "right", padding: [0, -30, 0, 0] },
          axisLine: { show: false },
          axisTick: { show: false },
          axisLabel: { color: c.faint, fontSize: 10 },
          splitLine: { show: false },
        },
      ],
      series: [
        {
          name: "Rainfall",
          type: "bar",
          yAxisIndex: 1,
          data: months.map((m) => rainBy.get(m)?.precip_mm ?? null),
          barWidth: "52%",
          itemStyle: { color: c.water, opacity: theme === "dark" ? 0.26 : 0.3, borderRadius: [2, 2, 0, 0] },
          z: 1,
        },
        {
          name: "Cropland NDVI",
          type: "line",
          yAxisIndex: 0,
          data: months.map((m) => {
            const v = ndviBy.get(m);
            return v === undefined ? null : v;
          }),
          connectNulls: false,
          symbol: "circle",
          symbolSize: 6,
          lineStyle: { color: c.agri, width: 2 },
          itemStyle: { color: c.agri, borderColor: c.panel, borderWidth: 1.5 },
          emphasis: { scale: 1.4 },
          z: 3,
          markLine: {
            silent: true,
            symbol: ["none", "none"],
            lineStyle: { color: c.agri, type: "dashed", width: 1, opacity: 0.6 },
            label: { color: c.agri, fontSize: 10, formatter: `baseline ${baseline.toFixed(2)}`, position: "insideEndTop" },
            data: [{ yAxis: baseline }],
          },
        },
      ],
    };
  }, [series, weather, baseline, theme]);

  return <EChart option={option} height={height} ariaLabel={ariaLabel} />;
}
