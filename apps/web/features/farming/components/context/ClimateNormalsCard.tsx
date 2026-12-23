"use client";

import type { AtlasCopy } from "../../data/atlas-copy";
import { bilingual } from "../../lib/bilingual";
import type { Language, NasaStatus } from "../../types";
import { ContextStatusBadge } from "./ContextStatusBadge";

interface MonthDatum {
  label: string;
  rainfall: number | null;
  temperature: number | null;
}

interface ClimateNormalsCardProps {
  months: MonthDatum[];
  status: NasaStatus;
  copy: AtlasCopy;
  language: Language;
}

const RAIN_COLOR = "var(--water)";
const TEMP_COLOR = "var(--hazard)";

const VIEW_W = 320;
const VIEW_H = 120;
const PAD_X = 8;
const BASE_Y = 100;
const TOP_Y = 12;
const PLOT_H = BASE_Y - TOP_Y;
const MAX_TEMP_C = 40;

export function ClimateNormalsCard({ months, status, copy, language }: ClimateNormalsCardProps) {
  const showChart = status !== "unavailable" && months.length > 0;

  const rainValues = months.flatMap((m) => (m.rainfall === null ? [] : [m.rainfall]));
  const tempValues = months.flatMap((m) => (m.temperature === null ? [] : [m.temperature]));
  const maxRain = Math.max(1, ...rainValues);
  const rainMean =
    rainValues.length > 0
      ? (rainValues.reduce((sum, value) => sum + value, 0) / rainValues.length).toFixed(1)
      : null;
  const tempMean =
    tempValues.length > 0
      ? (tempValues.reduce((sum, value) => sum + value, 0) / tempValues.length).toFixed(1)
      : null;

  const groupW = (VIEW_W - PAD_X * 2) / Math.max(1, months.length);
  const barW = Math.max(2, Math.min(11, groupW / 2 - 2));

  return (
    <article className="context-card">
      <div className="context-card-head">
        <h3 className="context-card-title">{copy.normalsTitle}</h3>
        <ContextStatusBadge status={status} copy={copy} />
      </div>
      <p className="context-card-note">{copy.normalsHint}</p>

      {!showChart ? (
        <p className="context-empty">{copy.unavailableBody}</p>
      ) : (
        <>
          <div className="context-chart">
            <svg
              viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
              role="img"
              aria-label={bilingual(
                language,
                "Monthly rainfall and temperature",
                "လစဉ် မိုးရေချိန်နှင့် အပူချိန်",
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
              {months.map((month, index) => {
                const center = PAD_X + groupW * index + groupW / 2;
                const rainHeight =
                  month.rainfall === null ? 0 : (month.rainfall / maxRain) * PLOT_H;
                const tempRatio =
                  month.temperature === null
                    ? 0
                    : Math.min(1, Math.max(0, month.temperature / MAX_TEMP_C));
                const tempHeight = tempRatio * PLOT_H;
                return (
                  <g key={`${month.label}-${index}`}>
                    <title>{`${copy.month} ${month.label}`}</title>
                    {month.rainfall !== null && (
                      <rect
                        className="context-chart-bar context-chart-bar--rain"
                        x={center - barW - 1}
                        y={BASE_Y - Math.max(1, rainHeight)}
                        width={barW}
                        height={Math.max(1, rainHeight)}
                        rx="2"
                        fill={RAIN_COLOR}
                        style={{ fill: RAIN_COLOR }}
                      />
                    )}
                    {month.temperature !== null && (
                      <rect
                        className="context-chart-bar context-chart-bar--temp"
                        x={center + 1}
                        y={BASE_Y - Math.max(1, tempHeight)}
                        width={barW}
                        height={Math.max(1, tempHeight)}
                        rx="2"
                        fill={TEMP_COLOR}
                        style={{ fill: TEMP_COLOR }}
                      />
                    )}
                  </g>
                );
              })}
            </svg>
          </div>

          <div className="context-chart-legend">
            <span>
              <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                <rect width="10" height="10" rx="2" fill={RAIN_COLOR} />
              </svg>
              {copy.layerRain}
            </span>
            <span>
              <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true">
                <rect width="10" height="10" rx="2" fill={TEMP_COLOR} />
              </svg>
              {copy.layerTemp}
            </span>
          </div>

          <p className="context-card-value" style={{ fontSize: "14px", display: "flex", flexWrap: "wrap", gap: "6px 14px", marginTop: "8px" }}>
            <span>
              {copy.layerRain}:{" "}
              <strong>{rainMean === null ? copy.noData : `${rainMean} mm/mo`}</strong>
            </span>
            <span>
              {copy.layerTemp}:{" "}
              <strong>{tempMean === null ? copy.noData : `${tempMean} °C`}</strong>
            </span>
          </p>
        </>
      )}
    </article>
  );
}
