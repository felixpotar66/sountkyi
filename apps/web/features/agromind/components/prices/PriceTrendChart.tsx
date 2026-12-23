"use client";

import { useMemo } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { PriceForecast } from "../../lib/priceForecast";
import { formatMmk, formatMonthLabel, formatMonthShort } from "../../data/cropPriceDemo";
import {
  CHART_COLORS,
  chartLegendStyle,
  chartTooltipLabelStyle,
  chartTooltipStyle,
} from "../charts/chartTheme";
import { formatAxisPrice, pricePerKgToDisplay, weightUnitLabel } from "../../lib/priceUnits";
import type { WeightUnit } from "../../lib/priceUnits";
import { usePriceI18n } from "../../lib/price-locales";

interface PriceTrendChartProps {
  forecast: PriceForecast;
  weightUnit: WeightUnit;
}

interface ChartPoint {
  label: string;
  fullLabel: string;
  historical?: number;
  forecast?: number | undefined;
  range?: [number, number];
}

function buildChartData(forecast: PriceForecast, weightUnit: WeightUnit): ChartPoint[] {
  const history = forecast.historical;
  const lastHistoryIndex = history.length - 1;

  return [
    ...history.map((record, index) => {
      const price = pricePerKgToDisplay(record.price, weightUnit);
      return {
        label: formatMonthShort(record.month),
        fullLabel: formatMonthLabel(record.month),
        historical: price,
        forecast: index === lastHistoryIndex ? price : undefined,
      };
    }),
    ...forecast.forecast.map((point) => ({
      label: point.shortLabel,
      fullLabel: point.label,
      forecast: pricePerKgToDisplay(point.price, weightUnit),
      range: [
        pricePerKgToDisplay(point.lower, weightUnit),
        pricePerKgToDisplay(point.upper, weightUnit),
      ] as [number, number],
    })),
  ];
}

export function PriceTrendChart({ forecast, weightUnit }: PriceTrendChartProps) {
  const chartData = useMemo(() => buildChartData(forecast, weightUnit), [forecast, weightUnit]);
  const { t } = usePriceI18n();
  const forecastStartLabel = forecast.forecast[0]?.shortLabel;
  const historicalName = forecast.historyStatus === "actual" ? t("sourcePrice") : t("priceHistory");
  const forecastName = t("forecast");
  const rangeName =
    forecast.forecastStatus === "estimated" ? t("forecastRange80") : t("forecastRange");

  return (
    <div className="h-[320px] w-full sm:h-[360px]">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={chartData} margin={{ top: 10, right: 14, left: 8, bottom: 8 }}>
          <CartesianGrid strokeDasharray="3 4" stroke={CHART_COLORS.grid} vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fill: CHART_COLORS.axis, fontSize: 10 }}
            axisLine={false}
            tickLine={false}
            dy={8}
            interval="preserveStartEnd"
            minTickGap={40}
            height={38}
            label={{
              value: t("month"),
              position: "insideBottom",
              offset: -2,
              fill: CHART_COLORS.axis,
              fontSize: 10,
            }}
          />
          <YAxis
            tick={{ fill: CHART_COLORS.axis, fontSize: 10 }}
            axisLine={false}
            tickLine={false}
            width={64}
            tickFormatter={(value) => formatAxisPrice(Number(value))}
            label={{
              value: weightUnitLabel(weightUnit),
              angle: -90,
              position: "insideLeft",
              fill: CHART_COLORS.axis,
              fontSize: 10,
            }}
          />
          <Tooltip
            cursor={{ stroke: CHART_COLORS.sage, strokeDasharray: "3 4" }}
            contentStyle={chartTooltipStyle}
            labelStyle={chartTooltipLabelStyle}
            labelFormatter={(label, payload) => {
              const point = payload?.[0]?.payload as ChartPoint | undefined;
              return point?.fullLabel ?? String(label);
            }}
            formatter={(value, name) => {
              if (Array.isArray(value)) {
                const lower = Number(value[0]);
                const upper = Number(value[1]);
                return [
                  `${formatMmk(lower)} – ${formatMmk(upper)} ${weightUnitLabel(weightUnit)}`,
                  String(name ?? t("forecastRange")),
                ];
              }

              return [
                `${formatMmk(Number(value))} ${weightUnitLabel(weightUnit)}`,
                String(name ?? t("forecast")),
              ];
            }}
          />
          <Legend iconType="circle" iconSize={8} wrapperStyle={chartLegendStyle} />
          <Area
            type="monotone"
            dataKey="range"
            name={rangeName}
            stroke="none"
            fill={CHART_COLORS.harvest}
            fillOpacity={0.14}
            activeDot={false}
            isAnimationActive={false}
          />
          {forecastStartLabel ? (
            <ReferenceLine
              x={forecastStartLabel}
              stroke={CHART_COLORS.axis}
              strokeDasharray="3 4"
              label={{
                value: t("forecastStart"),
                position: "insideTopRight",
                fill: CHART_COLORS.axis,
                fontSize: 10,
              }}
            />
          ) : null}
          <Line
            type="monotone"
            dataKey="historical"
            name={historicalName}
            stroke={CHART_COLORS.forest}
            strokeWidth={2.4}
            dot={false}
            activeDot={{ r: 4 }}
            connectNulls={false}
          />
          <Line
            type="monotone"
            dataKey="forecast"
            name={forecastName}
            stroke={CHART_COLORS.harvest}
            strokeWidth={2.4}
            strokeDasharray="6 4"
            dot={false}
            activeDot={{ r: 4 }}
            connectNulls
          />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
