"use client";

import type { AtlasCopy } from "../../data/atlas-copy";
import { bilingual } from "../../lib/bilingual";
import type { SoilAnalysis } from "../../lib/soil-moisture";
import type { Language, NasaStatus } from "../../types";
import { ContextStatusBadge } from "./ContextStatusBadge";

interface SoilWetnessCardProps {
  analysis: SoilAnalysis | null;
  status: NasaStatus;
  copy: AtlasCopy;
  language: Language;
}

const VIEW_W = 180;
const VIEW_H = 70;
const PAD_X = 10;
const BASE_Y = 58;
const PLOT_H = 50;
const BAR_COLOR = "var(--primary)";

const fmt = (value: number | null): string => (value === null ? "—" : Number(value).toFixed(2));

const clamp01 = (value: number | null): number | null =>
  value === null ? null : Math.min(1, Math.max(0, value));

function trendLabel(trend: SoilAnalysis["trend"], language: Language): string {
  if (trend === "rising") return bilingual(language, "Rising", "တိုးလာ");
  if (trend === "falling") return bilingual(language, "Falling", "ကျဆင်း");
  if (trend === "steady") return bilingual(language, "Steady", "တည်ငြိမ်");
  return bilingual(language, "Unknown", "မသိရ");
}

export function SoilWetnessCard({ analysis, status, copy, language }: SoilWetnessCardProps) {
  const hasData = status !== "unavailable" && analysis !== null;

  const rootLabel = bilingual(language, "Root zone (7-day)", "အမြစ်ဇုန် (၇ ရက်)");
  const topLabel = bilingual(language, "Surface (7-day)", "မြေမျက်နှာပြင် (၇ ရက်)");
  const rainLabel = bilingual(language, "Rain (7-day, mm)", "မိုး (၇ ရက်၊ မီလီမီတာ)");

  const bars = analysis
    ? [
        {
          key: "root",
          label: rootLabel,
          raw: analysis.avg7Root,
          ratio: clamp01(analysis.avg7Root),
        },
        { key: "top", label: topLabel, raw: analysis.avg7Top, ratio: clamp01(analysis.avg7Top) },
        {
          key: "rain",
          label: rainLabel,
          raw: analysis.rain7,
          ratio: analysis.rain7 === null ? null : clamp01(analysis.rain7 / 50),
        },
      ]
    : [];

  const groupW = (VIEW_W - PAD_X * 2) / 3;
  const barW = Math.min(28, groupW * 0.5);

  return (
    <article className="context-card">
      <div className="context-card-head">
        <h3 className="context-card-title">{copy.wetnessTitle}</h3>
        <ContextStatusBadge status={status} copy={copy} />
      </div>
      <p className="context-card-note">{copy.wetnessHint}</p>

      {!hasData || analysis === null ? (
        <p className="context-empty">{copy.unavailableBody}</p>
      ) : (
        <>
          <div className="context-card-kpis">
            <div className="context-kpi">
              <span className="context-kpi-label">{rootLabel}</span>
              <strong className="context-kpi-value">{fmt(analysis.avg7Root)}</strong>
            </div>
            <div className="context-kpi">
              <span className="context-kpi-label">{topLabel}</span>
              <strong className="context-kpi-value">{fmt(analysis.avg7Top)}</strong>
            </div>
            <div className="context-kpi">
              <span className="context-kpi-label">{rainLabel}</span>
              <strong className="context-kpi-value">{fmt(analysis.rain7)}</strong>
            </div>
          </div>

          <div className="context-chart">
            <svg
              viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
              role="img"
              aria-label={bilingual(
                language,
                "Root, surface and rain comparison",
                "အမြစ်၊ မျက်နှာပြင်နှင့် မိုး နှိုင်းယှဉ်ချက်",
              )}
            >
              <line
                className="context-chart-axis"
                x1={PAD_X}
                y1={BASE_Y}
                x2={VIEW_W - PAD_X}
                y2={BASE_Y}
                stroke="var(--border)"
                strokeWidth="1"
              />
              {bars.map((bar, index) => {
                if (bar.ratio === null) return null;
                const center = PAD_X + groupW * index + groupW / 2;
                const height = Math.max(1, bar.ratio * PLOT_H);
                return (
                  <g key={bar.key}>
                    <title>{`${bar.label}: ${fmt(bar.raw)}`}</title>
                    <rect
                      className="context-chart-bar"
                      x={center - barW / 2}
                      y={BASE_Y - height}
                      width={barW}
                      height={height}
                      rx="2"
                      fill={BAR_COLOR}
                    />
                  </g>
                );
              })}
            </svg>
          </div>

          <p className="context-card-note">
            {bilingual(language, "7-day trend", "၇ ရက် လမ်းကြောင်း")}:{" "}
            {trendLabel(analysis.trend, language)}
          </p>
        </>
      )}
    </article>
  );
}
