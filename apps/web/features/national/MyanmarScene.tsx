"use client";

import { useEffect, useState, type ComponentType, type ReactNode } from "react";
import type { FeatureCollection } from "geojson";
import { SceneBoundary, supportsWebGL } from "@/features/farming/lib/webgl";
import { usePublicJson } from "@/lib/data/hooks";
import type { NationalPredictions } from "@/lib/data/types";
import type { Myanmar3D } from "./Myanmar3D";
import type { NationalMetric } from "./metrics";

export function MyanmarScene({ predictions, metric, selected, onSelect, fallback }: {
  predictions: NationalPredictions;
  metric: NationalMetric;
  selected: string;
  onSelect: (id: string) => void;
  fallback: ReactNode;
}) {
  const geojson = usePublicJson<FeatureCollection>("/data/national/myanmar-regions.geojson");
  const [supported, setSupported] = useState<boolean>();
  const [Scene, setScene] = useState<ComponentType<Parameters<typeof Myanmar3D>[0]>>();
  const [retry, setRetry] = useState(0);
  const [lost, setLost] = useState(false);
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    setSupported(supportsWebGL());
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    if (!supported) return;
    let active = true;
    import("./Myanmar3D").then((module) => { if (active) setScene(() => module.Myanmar3D); }).catch(() => { if (active) setSupported(false); });
    return () => { active = false; };
  }, [supported]);
  if (supported === false || lost || !geojson.data) return supported === undefined && !geojson.isError ? <div className="national-map-loading" role="status">Preparing the national canvas…</div> : <>{fallback}</>;
  return (
    <div className="myanmar-scene">
      {supported === undefined || !Scene ? <div className="national-map-loading" role="status"><span className="national-loading-orbit" />Building the Earth view…</div> : (
        <SceneBoundary fallback={fallback} resetKey={retry}>
          <Scene geojson={geojson.data} predictions={predictions} metric={metric} selected={selected} onSelect={onSelect} reducedMotion={reduced} onContextLost={() => { setLost(true); setRetry((n) => n + 1); }} />
        </SceneBoundary>
      )}
    </div>
  );
}
