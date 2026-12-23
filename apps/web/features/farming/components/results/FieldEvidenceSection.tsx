"use client";

import dynamic from "next/dynamic";
import type { AtlasCopy } from "../../data/atlas-copy";
import type { SoilState } from "../../lib/useSoilMoisture";
import type { FieldFarm, Language, NasaClimate, NasaStatus } from "../../types";
import { ClimateNormalsCard } from "../context/ClimateNormalsCard";

const SatelliteHistory = dynamic(
  () => import("../context/SatelliteHistory").then((m) => m.SatelliteHistory),
  {
    ssr: false,
    loading: () => (
      <div className="atlas-loading" role="status">
        Loading…
      </div>
    ),
  },
);

interface FieldEvidenceSectionProps {
  farm: FieldFarm;
  copy: AtlasCopy;
  language: Language;
  climate: NasaClimate;
  soil?: SoilState;
}

export function FieldEvidenceSection({
  farm,
  copy,
  language,
  climate,
}: FieldEvidenceSectionProps) {
  const months = (climate.monthly?.recentMonths ?? []).slice(-12).map((month) => ({
    label: String(month.month),
    rainfall: month.rainfallMm,
    temperature: month.temperatureC,
  }));

  const climateStatus: NasaStatus = climate.status;

  return (
    <section className="field-evidence" aria-labelledby="field-evidence-title">
      <div className="field-evidence-head">
        <h2 id="field-evidence-title">{copy.evidenceTitle}</h2>
        <p>{copy.evidenceHint}</p>
      </div>
      <div className="field-evidence-grid field-evidence-grid--compact">
        <ClimateNormalsCard
          months={months}
          status={climateStatus}
          copy={copy}
          language={language}
        />
        <SatelliteHistory centroid={farm.centroid} copy={copy} language={language} />
      </div>
    </section>
  );
}
