"use client";

import { useMemo } from "react";
import { projectAtlas, regionLabel, regionPolygons, type RegionFeature } from "../../lib/atlas";
import type { AtlasCopy } from "../../data/atlas-copy";
import { bilingual } from "../../lib/bilingual";
import type { Language } from "../../types";

export interface AtlasFallbackProps {
  features: RegionFeature[];
  selectedIso: string;
  onSelectRegion: (iso: string) => void;
  copy: AtlasCopy;
  language: Language;
  retry?: () => void;
}

const VIEW_WIDTH = 860;
const VIEW_HEIGHT = 620;
const PADDING = 24;

interface FallbackPath {
  iso: string;
  d: string;
}

function buildPaths(features: RegionFeature[]): FallbackPath[] {
  const polygons: { iso: string; points: [number, number][] }[] = [];
  for (const feature of features) {
    for (const polygon of regionPolygons(feature, 0.02)) {
      const outer = polygon[0];
      if (!outer) continue;
      const points = outer.map((point) => projectAtlas(point));
      if (points.length < 3) continue;
      polygons.push({ iso: feature.properties.shapeISO, points });
    }
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const polygon of polygons) {
    for (const [x, z] of polygon.points) {
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minZ = Math.min(minZ, z);
      maxZ = Math.max(maxZ, z);
    }
  }
  const spanX = maxX - minX;
  const spanZ = maxZ - minZ;
  if (!Number.isFinite(spanX) || !Number.isFinite(spanZ) || spanX <= 0 || spanZ <= 0) {
    return [];
  }

  const scale = Math.min((VIEW_WIDTH - PADDING * 2) / spanX, (VIEW_HEIGHT - PADDING * 2) / spanZ);
  const offsetX = (VIEW_WIDTH - spanX * scale) / 2;
  const offsetZ = (VIEW_HEIGHT - spanZ * scale) / 2;

  return polygons.map(({ iso, points }) => {
    const d =
      points
        .map(([x, z], index) => {
          const px = (x - minX) * scale + offsetX;
          const py = (z - minZ) * scale + offsetZ;
          return `${index === 0 ? "M" : "L"}${px.toFixed(1)} ${py.toFixed(1)}`;
        })
        .join("") + "Z";
    return { iso, d };
  });
}

export function AtlasFallback({
  features,
  selectedIso,
  onSelectRegion,
  copy,
  language,
  retry,
}: AtlasFallbackProps) {
  const paths = useMemo(() => buildPaths(features), [features]);
  const label = bilingual(language, "Myanmar regions", "မြန်မာ့ဒေသများ");

  return (
    <div className="atlas-fallback">
      <svg
        className="atlas-fallback-map"
        viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
        role="group"
        aria-label={label}
      >
        {paths.map(({ iso, d }, index) => {
          const selected = iso === selectedIso;
          return (
            <g
              key={`${iso}-${index}`}
              className={`atlas-fallback-region ${selected ? "is-selected" : ""}`}
              onClick={() => onSelectRegion(iso)}
              role="button"
              aria-label={regionLabel(iso,language)}
              tabIndex={0}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onSelectRegion(iso);
                }
              }}
            >
              <title>{regionLabel(iso, language)}</title>
              <path d={d} fill="currentColor" />
            </g>
          );
        })}
      </svg>
      <div className="atlas-fallback-note">
        <strong>{copy.fallbackTitle}</strong>
        <p>{copy.fallbackBody}</p>
        {retry ? (
          <button type="button" className="atlas-fallback-retry" onClick={retry}>
            {copy.retry3d}
          </button>
        ) : null}
      </div>
    </div>
  );
}
