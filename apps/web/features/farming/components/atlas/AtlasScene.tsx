"use client";

import { useEffect, useState, type ComponentType } from "react";
import { regionLabel, type AtlasLayer, type RegionClimate, type RegionFeature } from "../../lib/atlas";
import type { AtlasCopy } from "../../data/atlas-copy";
import type { Language } from "../../types";
import { SceneBoundary, supportsWebGL } from "../../lib/webgl";
import { AtlasFallback } from "./AtlasFallback";
import type { MyanmarAtlas3DProps } from "./MyanmarAtlas3D";

export interface AtlasSceneProps {
  features: RegionFeature[];
  regions: RegionClimate[];
  selectedIso: string;
  onSelectRegion: (iso: string) => void;
  layer: AtlasLayer;
  month: number;
  reducedMotion: boolean;
  language: Language;
  copy: AtlasCopy;
}

export function AtlasScene({
  features,
  regions,
  selectedIso,
  onSelectRegion,
  layer,
  month,
  reducedMotion,
  language,
  copy,
}: AtlasSceneProps) {
  const [pointed, setPointed] = useState<string | null>(null);
  const [webgl, setWebgl] = useState<boolean | null>(null);
  const [retryKey, setRetryKey] = useState(0);
  const [contextLost, setContextLost] = useState(false);
  const [Atlas3D, setAtlas3D] = useState<ComponentType<MyanmarAtlas3DProps> | null>(null);

  useEffect(() => {
    setWebgl(supportsWebGL());
  }, []);

  // Load the 3D scene only on the client and only when WebGL is available, so
  // the loading label can come from the active copy (no module-level state).
  useEffect(() => {
    if (webgl !== true) return;
    let cancelled = false;
    void import("./MyanmarAtlas3D")
      .then((module) => {
        if (!cancelled) setAtlas3D(() => module.MyanmarAtlas3D);
      })
      .catch(() => {
        if (!cancelled) setWebgl(false);
      });
    return () => {
      cancelled = true;
    };
  }, [webgl]);

  const handleRetry = () => {
    setContextLost(false);
    setRetryKey((key) => key + 1);
  };

  const fallback = (
    <AtlasFallback
      features={features}
      selectedIso={selectedIso}
      onSelectRegion={onSelectRegion}
      copy={copy}
      language={language}
      retry={handleRetry}
    />
  );

  return (
    <div className="atlas-scene">
      <p className="atlas-scene-hint">{copy.sceneHint}</p>
      <span className="atlas-overlay-badge">{regionLabel(pointed ?? selectedIso, language)}</span>

      {webgl === null || (webgl === true && !contextLost && !Atlas3D) ? (
        <div className="atlas-loading" role="status">
          {copy.loading}
        </div>
      ) : webgl === false ? (
        <AtlasFallback
          features={features}
          selectedIso={selectedIso}
          onSelectRegion={onSelectRegion}
          copy={copy}
          language={language}
        />
      ) : contextLost || !Atlas3D ? (
        fallback
      ) : (
        <SceneBoundary fallback={fallback} resetKey={retryKey}>
          <Atlas3D
            features={features}
            regions={regions}
            selectedIso={selectedIso}
            onSelectRegion={onSelectRegion}
            layer={layer}
            month={month}
            reducedMotion={reducedMotion}
            language={language}
            onPointRegion={setPointed}
            onContextLost={() => setContextLost(true)}
          />
        </SceneBoundary>
      )}
    </div>
  );
}
