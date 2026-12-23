"use client";

import { REGION_NAMES, regionLabel } from "../../lib/atlas";
import type { AtlasCopy } from "../../data/atlas-copy";
import type { Language } from "../../types";

export interface RegionListProps {
  selectedIso: string;
  onSelectRegion: (iso: string) => void;
  language: Language;
  copy: AtlasCopy;
}

export function RegionList({ selectedIso, onSelectRegion, language, copy }: RegionListProps) {
  return (
    <div className="atlas-region-list">
      <h2>{copy.regionListTitle}</h2>
      <ul>
        {Object.entries(REGION_NAMES).map(([iso]) => {
          const selected = iso === selectedIso;
          const label = regionLabel(iso, language);
          return (
            <li key={iso}>
              <button
                type="button"
                className={`atlas-region-btn${selected ? " is-selected" : ""}`}
                aria-pressed={selected}
                onClick={() => onSelectRegion(iso)}
              >
                <span className="atlas-region-name">{label}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
