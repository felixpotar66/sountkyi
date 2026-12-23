"use client";

import { useEffect, useState } from "react";
import { ArrowRight, Compass, Layers, MapPin } from "lucide-react";
import { Button } from "@/features/farming/ui/button";
import { Link, useNavigate } from "../navigation";
import { ATLAS_COPY } from "../data/atlas-copy";
import { useApp } from "../lib/AppContext";
import {
  ATLAS_LAYERS,
  MONTHS,
  atlasValue,
  loadAtlas,
  regionLabel,
  type AtlasDataset,
  type AtlasLayer,
} from "../lib/atlas";
import { bilingual } from "../lib/bilingual";
import { fieldDestination } from "../lib/field-destination";
import { useI18n } from "../lib/useI18n";
import { useReducedMotion } from "../lib/useReducedMotion";
import { AtlasScene } from "../components/atlas/AtlasScene";
import { RegionList } from "../components/atlas/RegionList";

export default function ExplorePage() {
  const { language } = useI18n();
  const { activeFarm } = useApp();
  const navigate = useNavigate();
  const reducedMotion = useReducedMotion();
  const copy = ATLAS_COPY[language];

  const [dataset, setDataset] = useState<AtlasDataset | null>(null);
  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">("loading");
  const [reloadToken, setReloadToken] = useState(0);
  const [selectedIso, setSelectedIso] = useState(activeFarm?.regionCode || "MM-03");
  const [layer, setLayer] = useState<AtlasLayer>("PRECTOTCORR");
  const [month, setMonth] = useState(0);
  useEffect(() => {
    if (activeFarm?.regionCode) {
      setSelectedIso((current) => current || activeFarm.regionCode || "MM-03");
    }
  }, [activeFarm?.regionCode]);
  useEffect(() => {
    const controller = new AbortController();
    let cancelled = false;
    setLoadState("loading");
    loadAtlas(controller.signal)
      .then((result) => {
        if (cancelled) return;
        setDataset(result);
        setLoadState("ready");
      })
      .catch(() => {
        if (cancelled || controller.signal.aborted) return;
        setLoadState("error");
      });
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [reloadToken]);

  const onSelectRegion = setSelectedIso;
  const selectedRegion = dataset?.regions.find(
    (region) => region.iso === (selectedIso === "MM-18" ? "MM-04" : selectedIso),
  );
  const value = atlasValue(selectedRegion, layer, month);
  const unit = layer === "PRECTOTCORR" ? copy.unitRain : layer === "T2M" ? copy.unitTemp : copy.unitWet;

  const layerLabels: Record<AtlasLayer, string> = {
    PRECTOTCORR: copy.layerRain,
    T2M: copy.layerTemp,
    GWETROOT: copy.layerWet,
  };

  const sparkValues = MONTHS.slice(1).map((_, index) => atlasValue(selectedRegion, layer, index + 1));
  const sparkMax = Math.max(0.0001, ...sparkValues.map((entry) => entry ?? 0));
  const sparkMin = Math.min(0, ...sparkValues.map((entry) => entry ?? 0));
  const spark = sparkValues.map((entry) => {
    if (entry === null) return 6;
    return Math.max(6, Math.round(((entry - sparkMin) / (sparkMax - sparkMin || 1)) * 88 + 6));
  });

  return (
    <>
      <main id="main" className="atlas-page">
        <div className="atlas-intro">
          <p className="atlas-eyebrow">
            <Compass size={16} aria-hidden="true" /> {copy.eyebrow}
          </p>
          <h1 className="display">{copy.title}</h1>
          <p className="atlas-description">{copy.lead}</p>
        </div>

        {loadState === "loading" && (
          <div className="atlas-loading" role="status">
            {copy.loading}
          </div>
        )}

        {loadState === "error" && (
          <div className="atlas-status atlas-status--error" role="alert">
            <h2>{copy.loadErrorTitle}</h2>
            <p>{copy.loadErrorBody}</p>
            <div className="atlas-actions">
              <Button
                variant="ghost"
                type="button"
                className="btn btn-primary"
                onClick={() => setReloadToken((token) => token + 1)}
              >
                {copy.retry}
              </Button>
              <Link to="/" className="atlas-secondary-link">
                {copy.ctaDraw}
              </Link>
            </div>
          </div>
        )}

        {loadState === "ready" && dataset && (
          <>
            <div className="atlas-layout">
              <div className="atlas-viewport">
                <AtlasScene
                  features={dataset.features}
                  regions={dataset.regions}
                  selectedIso={selectedIso}
                  onSelectRegion={onSelectRegion}
                  layer={layer}
                  month={month}
                  reducedMotion={reducedMotion}
                  language={language}
                  copy={copy}
                />
              </div>

              <aside className="atlas-inspector" aria-label={copy.inspectorTitle}>
                <div className="atlas-inspector-head">
                  <p className="atlas-eyebrow">{copy.inspectorTitle}</p>
                  <h2 className="atlas-region-title">{regionLabel(selectedIso, language)}</h2>
                  <p className="atlas-region-meta">
                    {selectedIso === "MM-18" ? regionLabel("MM-04", language) + " · " : ""}
                    {dataset.period}
                  </p>
                </div>

                <div className="atlas-layer-controls" role="group" aria-label={copy.inspectorTitle}>
                  {ATLAS_LAYERS.map((entry) => (
                    <button
                      key={entry}
                      type="button"
                      className={`atlas-layer-btn ${layer === entry ? "is-active" : ""}`}
                      aria-pressed={layer === entry}
                      onClick={() => setLayer(entry)}
                    >
                      {layerLabels[entry]}
                    </button>
                  ))}
                </div>

                <div className="atlas-measure">
                  <strong className="atlas-measure-value">{value === null ? "—" : value.toFixed(2)}</strong>
                  <span className="atlas-measure-unit">{unit}</span>
                </div>

                <div className="climate-spark" aria-hidden="true">
                  {spark.map((height, index) => (
                    <span
                      key={index}
                      className={`climate-spark-bar ${month === index + 1 ? "is-active" : ""}`}
                      style={{ height: `${height}%` }}
                    />
                  ))}
                </div>
                <div className="spark-labels" aria-hidden="true">
                  <span>JAN</span>
                  <span>JUN</span>
                  <span>DEC</span>
                </div>

                <label className="atlas-month">
                  <span>
                    {copy.month}:{" "}
                    <b>{MONTHS[month] === "ANN" ? copy.annual : (MONTHS[month] ?? copy.annual)}</b>
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={12}
                    step={1}
                    value={month}
                    onChange={(event) => setMonth(Number(event.target.value))}
                    aria-label={copy.month}
                  />
                </label>

                <details className="atlas-source-note">
                  <summary>
                    <Layers size={14} aria-hidden="true" /> {copy.sourceTitle}
                  </summary>
                  <p>{copy.sourceBody}</p>
                  {dataset.attribution ? <p>{dataset.attribution}</p> : null}
                </details>
              </aside>
            </div>

            <div className="atlas-bottom">
              <RegionList
                selectedIso={selectedIso}
                onSelectRegion={onSelectRegion}
                language={language}
                copy={copy}
              />

              <div className="atlas-actions">
                <Button
                  variant="ghost"
                  type="button"
                  className="btn btn-primary btn-block"
                  onClick={() => navigate(selectedIso ? "/draw?region=" + selectedIso : "/")}
                >
                  <MapPin size={16} aria-hidden="true" />
                  {selectedIso
                    ? bilingual(language, "Mark field", "စိုက်ခင်းဆွဲပါ") +
                      " · " +
                      regionLabel(selectedIso, language)
                    : bilingual(language, "Choose region", "ဒေသရွေးပါ")}{" "}
                  <ArrowRight size={16} aria-hidden="true" />
                </Button>
                {activeFarm && (
                  <Button
                    variant="ghost"
                    type="button"
                    className="btn btn-secondary btn-block"
                    onClick={() => navigate(fieldDestination(activeFarm))}
                  >
                    {copy.ctaSaved}
                  </Button>
                )}
                <Link to="/" className="atlas-secondary-link">
                  {copy.ctaDraw}
                </Link>
              </div>

              <p className="atlas-legend">
                <b>{copy.legendTitle}.</b> {copy.legendBody}
              </p>
            </div>
          </>
        )}
      </main>
    </>
  );
}
