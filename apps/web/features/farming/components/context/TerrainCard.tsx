"use client";

import type { AtlasCopy } from "../../data/atlas-copy";
import { bilingual } from "../../lib/bilingual";
import type { Language, NasaStatus } from "../../types";
import { ContextStatusBadge } from "./ContextStatusBadge";

interface TerrainCardProps {
  shape: [number, number][] | null;
  copy: AtlasCopy;
  language: Language;
}

const VIEW_W = 220;
const VIEW_H = 160;
const PAD = 18;
const INNER_W = VIEW_W - PAD * 2;
const INNER_H = VIEW_H - PAD * 2;

const GRID_LINES = [0.25, 0.5, 0.75] as const;

export function TerrainCard({ shape, copy, language }: TerrainCardProps) {
  // Elevation/terrain data is never available in this build, so the badge is a
  // constant honest state rather than a fabricated per-request status. The
  // polygon below is real boundary geometry, not a hillshade.
  const status: NasaStatus = "unavailable";
  const hasShape = shape !== null && shape.length > 0;

  let polygonPoints = "";
  let vertices: [number, number][] = [];

  if (hasShape && shape !== null) {
    const xs = shape.map((point) => point[0]);
    const zs = shape.map((point) => point[1]);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minZ = Math.min(...zs);
    const maxZ = Math.max(...zs);
    const spanX = Math.max(1e-6, maxX - minX);
    const spanZ = Math.max(1e-6, maxZ - minZ);
    const scale = Math.min(INNER_W / spanX, INNER_H / spanZ);
    const offsetX = PAD + (INNER_W - spanX * scale) / 2;
    const offsetY = PAD + (INNER_H - spanZ * scale) / 2;

    vertices = shape.map(
      (point) =>
        [offsetX + (point[0] - minX) * scale, offsetY + (point[1] - minZ) * scale] as [
          number,
          number,
        ],
    );
    polygonPoints = vertices.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(" ");
  }

  return (
    <article className="context-card">
      <div className="context-card-head">
        <h3 className="context-card-title">{copy.terrainTitle}</h3>
        <ContextStatusBadge status={status} copy={copy} />
      </div>
      <p className="context-card-note">{copy.terrainHint}</p>

      {hasShape ? (
        <svg
          className="field-shape-svg"
          viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
          role="img"
          aria-label={bilingual(language, "Field outline", "လယ်ကွင်း နယ်နိမိတ်ပုံ")}
        >
          <g className="field-shape-grid" stroke="var(--border)" strokeWidth="1">
            {GRID_LINES.map((fraction) => (
              <line
                key={`v-${fraction}`}
                x1={PAD + INNER_W * fraction}
                y1={PAD}
                x2={PAD + INNER_W * fraction}
                y2={PAD + INNER_H}
              />
            ))}
            {GRID_LINES.map((fraction) => (
              <line
                key={`h-${fraction}`}
                x1={PAD}
                y1={PAD + INNER_H * fraction}
                x2={PAD + INNER_W}
                y2={PAD + INNER_H * fraction}
              />
            ))}
          </g>
          <polygon
            className="field-shape-polygon"
            points={polygonPoints}
            fill="var(--primary)"
            fillOpacity="0.16"
            stroke="var(--primary)"
            strokeWidth="2"
          />
          {vertices.map(([x, y], index) => (
            <circle
              key={index}
              className="field-shape-vertex"
              cx={x}
              cy={y}
              r="2.4"
              fill="var(--accent)"
            />
          ))}
        </svg>
      ) : (
        <p className="context-empty">{copy.unavailableBody}</p>
      )}

      {/* Elevation is never available in this build — the polygon is real geometry, not a hillshade. */}
      <p className="context-empty">{copy.terrainEmpty}</p>
      <p className="context-card-note">
        {bilingual(
          language,
          "Field outline from your drawn boundary — not elevation.",
          "သင့်ဆွဲထားသော နယ်နိမိတ်ပုံ — အမြင့် မဟုတ်ပါ။",
        )}
      </p>
    </article>
  );
}
