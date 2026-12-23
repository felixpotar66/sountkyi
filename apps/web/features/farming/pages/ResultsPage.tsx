"use client";

import { Link } from "@/features/farming/navigation";
import {
  ArrowRight,
  CloudRain,
  Info,
  MapPinned,
  MessageSquare,
  Pencil,
  Printer,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Sprout,
} from "lucide-react";
import { useFieldDistrict } from "@/features/national/useFieldDistrict";
import { useLocalWeather } from "@/features/national/useLocalWeather";
import { LEVEL_COLORS } from "@/features/national/NationalWidgets";
import type { FieldFarm } from "../types";
import { CropIllustration } from "../components/CropIllustration";
import { PageFooter } from "../components/PageFooter";
import { BuildOwnCard, RotationCard } from "../components/results/RotationCard";
import { ClimateCard } from "../components/results/ClimateCard";
import { PlanningSummary } from "../components/results/PlanningSummary";
import { DistrictOutlook } from "../components/results/DistrictOutlook";
import { SmartCropRecommendations } from "../components/results/SmartCropRecommendations";
import { FieldEvidenceSection } from "../components/results/FieldEvidenceSection";
import { SoilMoistureCard } from "../components/results/SoilMoistureCard";
import { InlineNotice } from "../components/ui";
import { ATLAS_COPY } from "../data/atlas-copy";
import { getCrop } from "../data/crops";
import { useApp } from "../lib/AppContext";
import { needsBuildOwn } from "../lib/rotation";
import { farmDisplayName, useFarmPlan } from "../lib/use-farm-plan";
import { useI18n } from "../lib/useI18n";
import { useNasaClimate } from "../lib/useNasaClimate";
import { useSoilMoisture } from "../lib/useSoilMoisture";
import { Button } from "@/features/farming/ui/button";

function AiFieldActionStrip({ farm, language }: { farm: FieldFarm; language: "en" | "my" }) {
  const my = language === "my";
  const { district, predictions } = useFieldDistrict(farm);
  const weather = useLocalWeather(district?.id);
  if (!district || !predictions) return null;

  const topId = district.composite.top;
  const topHazard = predictions.hazards.find((h) => h.id === topId);
  const topScore = Math.round(district.composite.score);
  const topTone = LEVEL_COLORS[district.composite.level];
  const rain16 = weather?.total;
  const advisorMode = topId === "drought" || topId === "flood" || topId === "cyclone" ? "disaster" : "pest";
  const topLabel = topHazard ? (my ? topHazard.label_my : topHazard.label) : topId;

  return (
    <section
      aria-label={my ? "AI စိုက်ခင်း လုပ်ဆောင်ချက် အကျဉ်း" : "AI Field Action Summary"}
      className="my-5 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-accent-line bg-accent-soft px-4 py-3.5 sm:px-5"
    >
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-accent-strong">
          <Sparkles size={13} aria-hidden="true" />
          {my ? "AI စိုက်ခင်း အကျဉ်းချုပ်" : "AI field brief"} · {district.name}
        </p>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink">
          <span className="inline-flex items-center gap-1.5 font-semibold">
            <ShieldAlert size={14} style={{ color: topTone }} aria-hidden="true" />
            <span style={{ color: topTone }}>
              {topLabel} {topScore}/100
            </span>
          </span>
          <span className="inline-flex items-center gap-1.5 font-medium">
            <Sprout size={14} className="text-agri-strong" aria-hidden="true" />
            CCI {district.crop.cci}/100
          </span>
          {rain16 !== undefined && (
            <span className="inline-flex items-center gap-1.5 font-medium">
              <CloudRain size={14} className="text-water" aria-hidden="true" />
              {my ? "၁၆ ရက်မိုး" : "16-day rain"} {Math.round(rain16)} mm
            </span>
          )}
        </div>
      </div>
      <Link
        to={`/advisor?mode=${advisorMode}`}
        className="btn btn-primary btn-sm shrink-0"
      >
        <MessageSquare size={15} aria-hidden="true" />
        {my ? "AI အကြံပေးကို မေးမည်" : "Ask AI Advisor"}
        <ArrowRight size={14} aria-hidden="true" />
      </Link>
    </section>
  );
}

export default function ResultsPage() {
  const { t, language, cropName, seasonName, formatNumber: number } = useI18n();
  const { activeFarm } = useApp();
  const { now, setup, rotationSet } = useFarmPlan();
  const { climate, refreshing, refresh } = useNasaClimate(activeFarm);
  // One shared soil fetch feeds both the standalone card and the evidence
  // section, so their numbers can never disagree after a refresh.
  const soil = useSoilMoisture(activeFarm?.centroid);

  if (!activeFarm) return null;

  if (!setup || !rotationSet) {
    const details = activeFarm.referenceSetup;
    if (!details) return null;
    return (
      <>
        <main id="main" className="page-shell page-shell--analysis results-page">
          <div className="container">
            <header className="results-hero">
              <div className="results-hero-main">
                <p className="eyebrow">{t("results.weatherEyebrow")}</p>
                <h1 className="display results-title">
                  {activeFarm.name || t("results.farmFallback")}
                </h1>
                <div className="results-meta">
                  <span className="pill">
                    <MapPinned size={13} />
                    {t("results.area", { area: number(activeFarm.areaAcres, 2) })}
                  </span>
                  <span className="pill">{activeFarm.cropReference?.name}</span>
                  <span className="pill pill--outline">{seasonName(details.planningSeason)}</span>
                  <span className="pill pill--outline">{t(`setup.water.${details.water}`)}</span>
                </div>
              </div>
              <Button asChild variant="outline">
                <Link to="/setup">
                  <SlidersHorizontal size={16} />
                  {t("results.editAnswers")}
                </Link>
              </Button>
            </header>
            <section className="results-rotations" aria-labelledby="reference-advice-title">
              <h2 id="reference-advice-title">{t("results.recommendationsTitle")}</h2>
              <InlineNotice title={t("results.unsupportedCropTitle")}>
                {t("results.unsupportedCropBody")}
              </InlineNotice>
              <Button asChild variant="outline" className="mt-4">
                <Link to="/setup">
                  <Sprout size={16} />
                  {t("results.editAnswers")}
                </Link>
              </Button>
            </section>
            <AiFieldActionStrip farm={activeFarm} language={language} />
            <SmartCropRecommendations
              farm={activeFarm}
              setup={{ ...details, currentCrop: activeFarm.cropReference?.name }}
              language={language}
            />
            <DistrictOutlook farm={activeFarm} />
            <ClimateCard climate={climate} refreshing={refreshing} onRefresh={refresh} />
            <SoilMoistureCard soil={soil.state} onRefresh={soil.refresh} />
            <FieldEvidenceSection
              farm={activeFarm}
              copy={ATLAS_COPY[language]}
              language={language}
              climate={climate}
            />
          </div>
        </main>
        <PageFooter />
      </>
    );
  }

  const farmName = farmDisplayName(activeFarm, t);
  const baselineCrop =
    setup.usualNext.kind === "same"
      ? setup.currentCrop
      : setup.usualNext.kind === "crop"
        ? setup.usualNext.cropId
        : undefined;
  const alternativeCrops = new Set(rotationSet.alternatives.map((plan) => plan.cropId));
  const extraEligible = rotationSet.eligible.filter(
    (candidate) =>
      candidate.cropId !== setup.currentCrop &&
      candidate.cropId !== baselineCrop &&
      !alternativeCrops.has(candidate.cropId),
  );
  const currentCrop = getCrop(setup.currentCrop);
  const waterLabel = t(`setup.water.${setup.water}`);

  const planLabels: Record<string, string> = {
    baseline: t("results.currentPlan"),
    "alt-1": t("results.altDiversity"),
    "alt-2": t("results.altPriority"),
  };

  return (
    <>
      <main id="main" className="page-shell page-shell--analysis results-page">
        <div className="container">
          <header className="results-hero">
            <div className="results-hero-main">
              <div className="results-eyebrow-row">
                <p className="eyebrow">
                  <Sparkles size={15} aria-hidden="true" />
                  {t("results.title")}
                </p>
                {activeFarm.isDemo && <span className="pill pill--sun">{t("farms.demo")}</span>}
              </div>
              <h1 className="display results-title">{farmName}</h1>
              <div className="results-meta">
                <span className="pill">
                  <MapPinned size={13} aria-hidden="true" />
                  {t("results.area", { area: number(activeFarm.areaAcres, 2) })}
                </span>
                <span className="pill">
                  {t("results.season", { season: seasonName(setup.planningSeason) })}
                </span>
                <span className="pill pill--outline">{waterLabel}</span>
                <span className="pill pill--outline">
                  {rotationSet.currentWindow
                    ? `${cropName(setup.currentCrop)} (${seasonName(rotationSet.currentWindow.season)})`
                    : cropName(setup.currentCrop)}{" "}
                  · {t("results.cropCurrent")}
                </span>
              </div>
              <div className="results-priorities">
                <span>{t("results.prioritiesLabel")}:</span>
                {setup.priorities.map((priority) => (
                  <span key={priority} className="priority-tag">
                    {t(`setup.priority.${priority}`)}
                  </span>
                ))}
              </div>
              {rotationSet.currentWindow && (
                <p className="results-cycle-note">
                  <Info size={14} aria-hidden="true" />
                  {t("results.currentWindowNote", {
                    season: seasonName(rotationSet.currentWindow.season),
                  })}
                </p>
              )}
            </div>
            <div className="results-hero-actions">
              <Link to="/setup" className="btn btn-secondary btn-sm">
                <SlidersHorizontal size={16} aria-hidden="true" />
                {t("results.editAnswers")}
              </Link>
              <Link to="/draw?edit=1" className="btn btn-ghost btn-sm">
                <Pencil size={16} aria-hidden="true" />
                {t("results.editMap")}
              </Link>
              <Link to="/plan" className="btn btn-ghost btn-sm" data-testid="plan-link">
                <Printer size={16} aria-hidden="true" />
                {t("plan.cta")}
              </Link>
            </div>
          </header>

          {activeFarm.isDemo && (
            <div className="demo-banner">
              <Sparkles size={17} aria-hidden="true" />
              <span>{t("results.demoFictional")}</span>
            </div>
          )}



          <PlanningSummary farm={activeFarm} setup={setup} plans={rotationSet} now={now} />
          <AiFieldActionStrip farm={activeFarm} language={language} />
          <SmartCropRecommendations farm={activeFarm} setup={setup} language={language} />
          <DistrictOutlook farm={activeFarm} />
          <section className="results-rotations" aria-labelledby="rotations-title">
            <div className="section-heading">
              <div>
                <h2 id="rotations-title">{t("results.recommendationsTitle")}</h2>
                <p className="section-subtitle">{t("results.recommendationsSubtitle")}</p>
              </div>
            </div>

            {rotationSet.rainfedSummerBlocked && (
              <div className="rainfed-banner">
                <InlineNotice tone="warning" title={t("results.rainfedSummerTitle")}>
                  {t("results.rainfedSummerBody")}
                </InlineNotice>
              </div>
            )}

            <div
              className={`rotation-grid ${rotationSet.alternatives.length < 2 ? "rotation-grid--with-build" : ""}`}
            >
              <RotationCard
                plan={rotationSet.baseline}
                setup={setup}
                label={planLabels["baseline"] ?? t("results.currentPlan")}
                now={now}
              />
              {rotationSet.alternatives.map((plan) => (
                <RotationCard
                  key={plan.key}
                  plan={plan}
                  setup={setup}
                  label={planLabels[plan.key] ?? t("results.altDiversity")}
                  now={now}
                />
              ))}
              {needsBuildOwn(rotationSet) && (
                <BuildOwnCard
                  rainfedSummerBlocked={rotationSet.rainfedSummerBlocked}
                  hasOneAlternative={rotationSet.alternatives.length === 1}
                />
              )}
            </div>

            {extraEligible.length > 0 && (
              <div className="eligible-block">
                <div className="eligible-heading">
                  <div>
                    <h3>{t("results.eligibleMore")}</h3>
                    <p>{t("results.eligibleNote")}</p>
                  </div>
                  <Link to="/rotation/custom" className="text-link">
                    {t("results.openOptions")}
                    <ArrowRight size={15} aria-hidden="true" />
                  </Link>
                </div>
                <div className="eligible-chips">
                  {extraEligible.map((candidate) => (
                    <Link
                      key={candidate.cropId}
                      to={`/rotation/custom?crop=${candidate.cropId}`}
                      className="eligible-chip"
                    >
                      <CropIllustration crop={candidate.cropId} size="xs" />
                      <span>{cropName(candidate.cropId)}</span>
                      <ArrowRight size={13} aria-hidden="true" />
                    </Link>
                  ))}
                </div>
              </div>
            )}

            <div className="results-notes">
              <div className="results-note-card">
                <span className="results-note-icon">
                  <Sprout size={18} aria-hidden="true" />
                </span>
                <div>
                  <strong>{t("results.referenceCycle")}</strong>
                  <p>
                    {currentCrop.legume ? t("crop.legume") : t("crop.oilseed")} ·{" "}
                    {t("results.currentCrop")}: {cropName(setup.currentCrop)}
                  </p>
                </div>
              </div>
              <div className="results-note-card">
                <span className="results-note-icon">
                  <Info size={18} aria-hidden="true" />
                </span>
                <div>
                  <strong>{t("results.footerNote")}</strong>
                  <p>{t("rotation.evidenceLocal")}</p>
                </div>
              </div>
            </div>
          </section>
          <ClimateCard climate={climate} refreshing={refreshing} onRefresh={refresh} />
          <SoilMoistureCard soil={soil.state} onRefresh={soil.refresh} />
          <FieldEvidenceSection
            farm={activeFarm}
            copy={ATLAS_COPY[language]}
            language={language}
            climate={climate}
          />
        </div>
      </main>
      <PageFooter />
    </>
  );
}
