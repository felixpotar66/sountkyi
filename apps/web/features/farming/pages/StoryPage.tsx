"use client";

import dynamic from "next/dynamic";
import { Button } from "@/features/farming/ui/button";
import { Component, Suspense, type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "@/features/farming/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Box,
  CloudRain,
  Droplets,
  Info,
  Layers,
  Pause,
  Play,
  RotateCcw,
  Sprout,
} from "lucide-react";
import { CropIllustration } from "../components/CropIllustration";
import { PageFooter } from "../components/PageFooter";
import { InlineNotice } from "../components/ui";
import { Timeline2D, type StoryScene } from "../components/story/Timeline2D";
import { ATLAS_COPY } from "../data/atlas-copy";
import { useApp } from "../lib/AppContext";
import { farmDisplayName, useFarmPlan } from "../lib/use-farm-plan";
import { bilingual } from "../lib/bilingual";
import { orderedTimeline } from "../lib/dates";
import { findPlan } from "../lib/rotation";
import { defaultScenarioEntries, isCropIdValue } from "../lib/scenario";
import { useI18n } from "../lib/useI18n";
import { useReducedMotion } from "../lib/useReducedMotion";
import type { FieldFarm, RotationPlan, ScenarioCrop, ScenarioEntry, StrategyKey } from "../types";

const FieldScene = dynamic(
  () => import("../components/story/FieldScene").then((module) => module.FieldScene),
  {
    ssr: false,
    loading: () => (
      <div className="story-loading" role="status">
        Loading scene…
      </div>
    ),
  },
);

class SceneBoundary extends Component<
  { children: ReactNode; fallback: ReactNode; onError: () => void },
  { failed: boolean }
> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch() {
    this.props.onError();
  }

  override render() {
    if (this.state.failed) return this.props.fallback;
    return this.props.children;
  }
}

function supportsWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      window.WebGLRenderingContext &&
      (canvas.getContext("webgl") || canvas.getContext("experimental-webgl")),
    );
  } catch {
    return false;
  }
}

function planCrop(plan: RotationPlan | undefined): ScenarioCrop {
  if (!plan || plan.kind === "undecided") return "undecided";
  if (plan.kind === "fallow") return "fallow";
  return plan.cropId ?? "undecided";
}

function timelineMatches(
  entries: ScenarioEntry[] | undefined,
  planningSeason: string,
  now: Date,
): entries is ScenarioEntry[] {
  if (!entries) return false;
  const expected = orderedTimeline(planningSeason as ScenarioEntry["season"], now, 6);
  return (
    entries.length === expected.length &&
    entries.every(
      (entry, index) =>
        entry.season === expected[index]?.season && entry.year === expected[index]?.year,
    )
  );
}

function storedTimeline(
  farm: FieldFarm,
  key: string,
  side: "a" | "b",
  planningSeason: string,
  now: Date,
): ScenarioEntry[] | null {
  const entries = farm.scenarios?.[key]?.[side];
  return timelineMatches(entries, planningSeason, now) ? entries : null;
}

export default function StoryPage() {
  const { strategy = "baseline" } = useParams();
  const [searchParams] = useSearchParams();
  const routeStrategy = (
    ["baseline", "alt-1", "alt-2", "custom"].includes(strategy) ? strategy : "baseline"
  ) as StrategyKey;
  const queryCropRaw = searchParams.get("crop");
  const queryCrop = queryCropRaw && isCropIdValue(queryCropRaw) ? queryCropRaw : undefined;
  const { t, language, cropName, seasonName, seasonWithYear, formatNumber: number } = useI18n();
  const copy = ATLAS_COPY[language];
  const { activeFarm } = useApp();
  const { now, setup, rotationSet } = useFarmPlan();
  const reducedMotion = useReducedMotion();
  const webglAvailable = useMemo(() => supportsWebGL(), []);
  const [view, setView] = useState<"3d" | "2d">(webglAvailable ? "3d" : "2d");
  const [sceneError, setSceneError] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  const [strategyChoice, setStrategyChoice] = useState<StrategyKey>(routeStrategy);
  const [dioramaLayer, setDioramaLayer] = useState<"field" | "terrain">("field");
  const scenesLengthRef = useRef(1);

  const availableStrategies = useMemo<StrategyKey[]>(() => {
    if (!rotationSet) return ["baseline"];
    const alternatives = rotationSet.alternatives.map((plan) => plan.key);
    return [
      "baseline",
      ...alternatives,
      ...(routeStrategy === "custom" ? ["custom" as StrategyKey] : []),
    ];
  }, [rotationSet, routeStrategy]);
  const strategyActive = availableStrategies.includes(strategyChoice)
    ? strategyChoice
    : (availableStrategies[0] ?? "baseline");

  const sequences = useMemo(() => {
    if (!activeFarm || !setup || !rotationSet) return {} as Record<string, ScenarioEntry[]>;
    const result: Record<string, ScenarioEntry[]> = {};

    const baselineStored = storedTimeline(activeFarm, "baseline", "a", setup.planningSeason, now);
    result["baseline"] =
      baselineStored ??
      defaultScenarioEntries(setup.planningSeason, planCrop(rotationSet.baseline), now);

    rotationSet.alternatives.forEach((plan) => {
      const stored = storedTimeline(activeFarm, plan.key, "b", setup.planningSeason, now);
      result[plan.key] =
        stored ?? defaultScenarioEntries(setup.planningSeason, planCrop(plan), now);
    });

    if (routeStrategy === "custom") {
      const customStorageKey = queryCrop ? `custom:${queryCrop}` : "custom";
      const stored =
        storedTimeline(activeFarm, customStorageKey, "b", setup.planningSeason, now) ??
        storedTimeline(activeFarm, "custom", "b", setup.planningSeason, now);
      const first = queryCrop ?? stored?.[0]?.crop ?? "undecided";
      result["custom"] = stored ?? defaultScenarioEntries(setup.planningSeason, first, now);
    }

    return result;
  }, [activeFarm, setup, rotationSet, now, routeStrategy, queryCrop]);

  useEffect(() => {
    setActiveIndex(0);
    setPlaying(false);
  }, [strategyActive]);

  useEffect(() => {
    if (reducedMotion) setPlaying(false);
  }, [reducedMotion]);

  useEffect(() => {
    if (!playing || reducedMotion) return;
    const timer = window.setInterval(() => {
      setActiveIndex((index) => (index + 1) % Math.max(1, scenesLengthRef.current));
    }, 2700);
    return () => window.clearInterval(timer);
  }, [playing, reducedMotion]);

  if (!activeFarm || !setup || !rotationSet) return null;

  const activePlan = findPlan(rotationSet, strategyActive);
  const futureEntries =
    sequences[strategyActive] ??
    defaultScenarioEntries(setup.planningSeason, planCrop(activePlan), now);
  scenesLengthRef.current = futureEntries.length + 1;
  const currentSeason = rotationSet.currentWindow?.season ?? setup.planningSeason;

  const scenes: StoryScene[] = [
    {
      key: "current",
      season: currentSeason,
      crop: setup.currentCrop,
      isCurrent: true,
      label: `${seasonName(currentSeason)} · ${t("story.currentSeason")}`,
    },
    ...futureEntries.map((entry) => ({
      key: `${entry.season}-${entry.year}`,
      season: entry.season,
      crop: entry.crop,
      isCurrent: false,
      label: seasonWithYear(entry.season, entry.year),
    })),
  ];
  const activeScene = scenes[Math.min(activeIndex, scenes.length - 1)] ?? scenes[0];
  if (!activeScene) return null;
  const activeCropText =
    activeScene.crop === "fallow"
      ? t("story.fallow")
      : activeScene.crop === "undecided"
        ? t("story.notDecided")
        : cropName(activeScene.crop);
  const farmName = farmDisplayName(activeFarm, t);
  const backTo =
    routeStrategy === "custom"
      ? `/rotation/custom${queryCrop ? `?crop=${queryCrop}` : ""}`
      : `/rotation/${routeStrategy}`;
  const sceneAria = t("story.sceneLabel", { farm: farmName });
  const show2D = view === "2d" || !webglAvailable;
  const strategyLabel = (key: StrategyKey) =>
    t(
      key === "baseline"
        ? "rotation.strategyBaseline"
        : key === "alt-1"
          ? "rotation.strategyAlt1"
          : key === "alt-2"
            ? "rotation.strategyAlt2"
            : "rotation.strategyCustom",
    );

  const timelineFallback = (
    <Timeline2D
      scenes={scenes}
      activeIndex={activeIndex}
      onSelect={setActiveIndex}
      title={!webglAvailable ? t("story.webglUnavailableTitle") : t("story.fallbackTitle")}
      body={!webglAvailable ? t("story.webglUnavailableBody") : t("story.fallbackBody")}
    />
  );

  return (
    <>
      <main id="main" className="page-shell story-page">
        <div className="container">
          <Link to={backTo} className="back-link">
            <ArrowLeft size={15} aria-hidden="true" />
            {t("story.back")}
          </Link>
          <header className="story-head">
            <div>
              <p className="eyebrow">
                <Box size={15} aria-hidden="true" />
                {t("story.title")}
              </p>
              <h1 className="display page-title">{farmName}</h1>
              <p className="lead">{t("story.subtitle")}</p>
            </div>
            <span className="pill pill--sun">{t("story.illustrativeBadge")}</span>
          </header>

          <div className="story-disclaimer" role="note">
            <Info size={16} aria-hidden="true" />
            <span>{t("story.disclaimer")}</span>
          </div>

          <div className="story-layout">
            <section
              className={`story-scene ${show2D ? "story-scene--2d" : ""}`}
              aria-label={sceneAria}
            >
              {show2D ? (
                timelineFallback
              ) : (
                <Suspense
                  fallback={
                    <div className="story-loading" role="status">
                      <span className="story-loading-dot" aria-hidden="true" />
                      {t("story.loading")}
                    </div>
                  }
                >
                  <SceneBoundary
                    fallback={timelineFallback}
                    onError={() => {
                      setSceneError(true);
                      setView("2d");
                    }}
                  >
                    <FieldScene
                      key={resetKey}
                      boundary={activeFarm.boundary}
                      scenes={scenes}
                      activeIndex={activeIndex}
                      reducedMotion={reducedMotion}
                      ariaLabel={sceneAria}
                      layer={dioramaLayer}
                    />
                  </SceneBoundary>
                </Suspense>
              )}

              {!show2D && (
                <>
                  <div className="scene-overlay-top">
                    <div className="scene-brand-chip">
                      <span className="scene-brand-dot" aria-hidden="true" />
                      {farmName}
                    </div>
                    <span className="scene-illustrative">{t("story.illustrativeBadge")}</span>
                  </div>
                  <div className="scene-overlay-bottom">
                    <div className="scene-active-label">
                      <span>
                        {activeScene.isCurrent ? t("story.currentSeason") : t("story.futureSeason")}
                      </span>
                      <strong>{activeScene.label}</strong>
                      <em>{activeCropText}</em>
                    </div>
                    <div className="scene-legend">
                      {activeScene.season === "monsoon" && !reducedMotion && (
                        <span>
                          <CloudRain size={13} aria-hidden="true" />
                          {t("story.rain")}
                        </span>
                      )}
                      <span>
                        <Layers size={13} aria-hidden="true" />
                        {t("story.soilLayers")}
                      </span>
                      <span>
                        <Sprout size={13} aria-hidden="true" />
                        {t("story.cropRows")}
                      </span>
                    </div>
                    <p className="scene-hint">{t("story.cameraHint")}</p>
                    <Button
                      variant="ghost"
                      type="button"
                      className="scene-reset"
                      onClick={() => setResetKey((key) => key + 1)}
                    >
                      <RotateCcw size={14} aria-hidden="true" />
                      {t("story.resetCamera")}
                    </Button>
                  </div>
                </>
              )}
            </section>

            <aside className="story-controls">
              <div className="story-control-block">
                <span className="control-label">{t("story.strategy")}</span>
                <div className="strategy-tabs">
                  {availableStrategies.map((key) => (
                    <Button
                      variant="ghost"
                      key={key}
                      type="button"
                      className={strategyActive === key ? "is-active" : ""}
                      onClick={() => setStrategyChoice(key)}
                      aria-pressed={strategyActive === key}
                    >
                      {strategyLabel(key)}
                    </Button>
                  ))}
                </div>
              </div>

              <div className="story-active-card">
                <div className="story-active-art">
                  <CropIllustration crop={activeScene.crop} size="md" />
                </div>
                <div>
                  <span className="control-label">
                    {activeScene.isCurrent ? t("story.legendCurrent") : t("story.legendProposed")}
                  </span>
                  <strong>{activeCropText}</strong>
                  <span>{activeScene.label}</span>
                </div>
                {activeScene.season === "monsoon" && (
                  <CloudRain size={19} className="story-active-rain" aria-hidden="true" />
                )}
              </div>

              <div className="story-control-block">
                <div className="slider-head">
                  <label htmlFor="story-season">{t("story.season")}</label>
                  <span>
                    {t("story.seasonCounter", {
                      current: number(activeIndex + 1, 0),
                      total: number(scenes.length, 0),
                    })}
                  </span>
                </div>
                <input
                  id="story-season"
                  className="story-slider"
                  type="range"
                  min={0}
                  max={scenes.length - 1}
                  step={1}
                  value={activeIndex}
                  onChange={(event) => setActiveIndex(Number(event.target.value))}
                />
                <div className="story-slider-labels" aria-hidden="true">
                  <span>{t("story.currentSeason")}</span>
                  <span>
                    {seasonName(
                      futureEntries[futureEntries.length - 1]?.season ?? setup.planningSeason,
                    )}
                  </span>
                </div>
                <div className="playback-controls">
                  <Button
                    variant="ghost"
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setPlaying((current) => !current)}
                    disabled={reducedMotion}
                  >
                    {playing && !reducedMotion ? (
                      <>
                        <Pause size={16} aria-hidden="true" />
                        {t("story.pause")}
                      </>
                    ) : (
                      <>
                        <Play size={16} aria-hidden="true" />
                        {t("story.play")}
                      </>
                    )}
                  </Button>
                  <Button
                    variant="ghost"
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => setView(show2D ? "3d" : "2d")}
                    disabled={!webglAvailable}
                  >
                    <Layers size={16} aria-hidden="true" />
                    {show2D ? t("story.use3d") : t("story.use2d")}
                  </Button>
                </div>
                {reducedMotion && (
                  <p className="fine-print story-motion-note">{t("story.playDisabledReduced")}</p>
                )}
              </div>

              {!show2D && (
                <div className="story-control-block">
                  <span className="control-label">
                    {bilingual(language, "Scene layer", "မြင်ကွင်း အလွှာ")}
                  </span>
                  <div
                    className="diorama-layer-toggle"
                    role="group"
                    aria-label={bilingual(language, "Scene layer", "မြင်ကွင်း အလွှာ")}
                  >
                    <button
                      type="button"
                      className={dioramaLayer === "field" ? "is-active" : ""}
                      aria-pressed={dioramaLayer === "field"}
                      onClick={() => setDioramaLayer("field")}
                    >
                      {copy.dioramaField}
                    </button>
                    <button
                      type="button"
                      className={dioramaLayer === "terrain" ? "is-active" : ""}
                      aria-pressed={dioramaLayer === "terrain"}
                      onClick={() => setDioramaLayer("terrain")}
                    >
                      {copy.dioramaTerrain}
                    </button>
                  </div>
                  {dioramaLayer === "terrain" && (
                    <p className="diorama-empty">{copy.terrainEmpty}</p>
                  )}
                </div>
              )}

              <div className="story-notes">
                <p>
                  <Info size={14} aria-hidden="true" />
                  {t("story.legend")}
                </p>
                <p>
                  <Droplets size={14} aria-hidden="true" />
                  {t("story.rainNote")}
                </p>
                <p>
                  <Sprout size={14} aria-hidden="true" />
                  {t("story.scenarioNote")}
                </p>
              </div>

              {sceneError && (
                <InlineNotice tone="warning" title={t("story.webglUnavailableTitle")}>
                  {t("story.webglError")}
                </InlineNotice>
              )}
              {!webglAvailable && (
                <InlineNotice title={t("story.webglUnavailableTitle")}>
                  {t("story.webglUnavailableBody")}
                </InlineNotice>
              )}

              <div className="story-controls-foot">
                <span className="story-draft-label">{t("story.disclaimer")}</span>
                <Link to={backTo} className="btn btn-secondary btn-block">
                  {t("story.viewDetails")}
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
              </div>
            </aside>
          </div>

          <p className="story-fineprint">
            {t("story.cropRows")} {t("story.legend")}
          </p>
        </div>
      </main>
      <PageFooter />
    </>
  );
}
