"use client";

import { Button } from "@/features/farming/ui/button";
import { useEffect, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "@/features/farming/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Box,
  Check,
  CircleHelp,
  ExternalLink,
  FileText,
  Info,
  Leaf,
  MapPin,
  Printer,
  Satellite,
  Store,
} from "lucide-react";
import { CropIllustration } from "../components/CropIllustration";
import { PageFooter } from "../components/PageFooter";
import { InlineNotice, NoteList, Tags, TimingBadge } from "../components/ui";
import { ScenarioEditor } from "../components/comparison/ScenarioEditor";
import { MarketReferenceCard } from "../components/comparison/MarketReferenceCard";
import { getCrop } from "../data/crops";
import {
  MARKET_SOURCE_LINKS,
  getMarketReference,
  hasFreshOrderingSignal,
  isMarketFresh,
} from "../data/market";
import { SOURCES } from "../data/sources";
import { useApp } from "../lib/AppContext";
import { useFieldDistrict } from "@/features/national/useFieldDistrict";
import { atlasCode } from "@/lib/data/places";
import { regionLabel } from "../lib/atlas";
import { farmDisplayName, useFarmPlan } from "../lib/use-farm-plan";
import {
  formatIsoDate,
  formatIsoDateTime,
  formatMonthKey,
  formatPriceRange,
  formatWindow,
} from "../lib/dates";
import { findPlan } from "../lib/rotation";
import { isCropIdValue } from "../lib/scenario";
import { useI18n } from "../lib/useI18n";
import { useNasaClimate } from "../lib/useNasaClimate";
import { useScenario } from "../lib/useScenario";
import type {
  CropId,
  FarmSetup,
  NoteRef,
  RotationPlan,
  RotationSet,
  ScenarioCrop,
  StrategyKey,
} from "../types";

type TabKey = "next" | "scenario" | "evidence";

const VALID_STRATEGIES: StrategyKey[] = ["baseline", "alt-1", "alt-2", "custom"];

function planToScenarioCrop(plan: RotationPlan | undefined): ScenarioCrop {
  if (!plan || plan.kind === "undecided") return "undecided";
  if (plan.kind === "fallow") return "fallow";
  return plan.cropId ?? "undecided";
}

function strategyLabelKey(strategy: StrategyKey): string {
  if (strategy === "baseline") return "rotation.strategyBaseline";
  if (strategy === "alt-1") return "rotation.strategyAlt1";
  if (strategy === "alt-2") return "rotation.strategyAlt2";
  return "rotation.strategyCustom";
}

export default function RotationPage() {
  const { strategy = "baseline" } = useParams();
  const [searchParams] = useSearchParams();
  const routeStrategy = (
    VALID_STRATEGIES.includes(strategy as StrategyKey) ? strategy : "baseline"
  ) as StrategyKey;
  const queryCropRaw = searchParams.get("crop");
  const queryCrop: CropId | undefined =
    queryCropRaw && isCropIdValue(queryCropRaw) ? queryCropRaw : undefined;
  const {
    t,
    language,
    cropName,
    seasonName,
    familyName,
    windowLabel,
    noteText,
    formatNumber: number,
  } = useI18n();
  const { activeFarm } = useApp();
  const { district } = useFieldDistrict(activeFarm);
  const { now, setup, rotationSet } = useFarmPlan();
  const { climate } = useNasaClimate(activeFarm);
  const [tab, setTab] = useState<TabKey>(routeStrategy === "custom" ? "scenario" : "next");
  const tabsRef = useRef<(HTMLButtonElement | null)[]>([]);
  const isCustom = routeStrategy === "custom";
  const primaryPlan = rotationSet && !isCustom ? findPlan(rotationSet, routeStrategy) : undefined;
  const selectedDefault: ScenarioCrop = isCustom
    ? (queryCrop ?? "undecided")
    : rotationSet
      ? planToScenarioCrop(
          routeStrategy === "baseline"
            ? (rotationSet.alternatives[0] ?? {
                ...rotationSet.baseline,
                kind: "undecided",
                cropId: undefined,
              })
            : primaryPlan,
        )
      : "undecided";
  const baselineDefault: ScenarioCrop = rotationSet
    ? planToScenarioCrop(rotationSet.baseline)
    : "undecided";
  const storageKey = isCustom ? `custom${queryCrop ? `:${queryCrop}` : ""}` : routeStrategy;
  const { scenario, updateEntry, reset } = useScenario(
    activeFarm,
    storageKey,
    setup?.planningSeason ?? "post-monsoon",
    baselineDefault,
    selectedDefault,
    now,
  );

  useEffect(() => {
    setTab(routeStrategy === "custom" ? "scenario" : "next");
  }, [routeStrategy]);

  if (!activeFarm || !setup || !rotationSet) return null;

  const strategyValid = VALID_STRATEGIES.includes(strategy as StrategyKey);
  const notAvailable = !strategyValid || (!isCustom && !primaryPlan);
  if (notAvailable) {
    return (
      <>
        <main id="main" className="page-shell">
          <div className="container narrow">
            <div className="empty-state">
              <div className="empty-icon">
                <CircleHelp size={28} aria-hidden="true" />
              </div>
              <h1 className="display page-title">{t("rotation.notAvailable")}</h1>
              <p>{t("results.buildOwnBody")}</p>
              <div className="empty-action">
                <Link to="/results" className="btn btn-primary">
                  {t("rotation.backToResults")}
                  <ArrowRight size={17} aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </main>
        <PageFooter compact />
      </>
    );
  }

  const currentCrop = getCrop(setup.currentCrop);
  const proposedCropId = primaryPlan?.cropId;
  const proposedCrop = proposedCropId ? getCrop(proposedCropId) : undefined;
  const proposedLabel = primaryPlan
    ? primaryPlan.kind === "crop" && primaryPlan.cropId
      ? cropName(primaryPlan.cropId)
      : primaryPlan.kind === "fallow"
        ? t("results.fallow")
        : t("results.undecided")
    : t("rotation.manualTitle");
  const farmName = farmDisplayName(activeFarm, t);
  const storyHref = isCustom
    ? `/story/custom${queryCrop ? `?crop=${queryCrop}` : ""}`
    : `/story/${routeStrategy}`;
  const pageTitle = isCustom
    ? t("rotation.manualTitle")
    : `${cropName(setup.currentCrop)} → ${proposedLabel}`;
  const benefits: NoteRef[] = [];
  if (primaryPlan?.kind === "crop" && proposedCrop) {
    if (!currentCrop.legume && proposedCrop.legume) benefits.push({ key: "benefit.legume" });
    if (proposedCrop.family !== currentCrop.family) benefits.push({ key: "benefit.family" });
    if (proposedCropId && hasFreshOrderingSignal(proposedCropId, now))
      benefits.push({ key: "benefit.market" });
    if (primaryPlan.windows.length > 0) benefits.push({ key: "benefit.calendar" });
    if (proposedCropId !== setup.currentCrop) benefits.push({ key: "benefit.diversify" });
  }

  const tabs: { key: TabKey; label: string }[] = [
    { key: "next", label: t("rotation.tabNext") },
    { key: "scenario", label: t("rotation.tabScenario") },
    { key: "evidence", label: t("rotation.tabEvidence") },
  ];

  const onTabKeyDown = (event: React.KeyboardEvent, index: number) => {
    let nextIndex = index;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % tabs.length;
    else if (event.key === "ArrowLeft") nextIndex = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = tabs.length - 1;
    else return;
    event.preventDefault();
    const nextTab = tabs[nextIndex];
    if (!nextTab) return;
    setTab(nextTab.key);
    tabsRef.current[nextIndex]?.focus();
  };

  return (
    <>
      <main id="main" className="page-shell rotation-page">
        <div className="container">
          <Link to="/results" className="back-link">
            <ArrowLeft size={15} aria-hidden="true" />
            {t("rotation.backToResults")}
          </Link>

          <header className="rotation-hero">
            <div className="rotation-hero-main">
              <div className="rotation-hero-eyebrow">
                <p className="eyebrow">
                  <Leaf size={15} aria-hidden="true" />
                  {t("rotation.title")}
                </p>
                <span className="pill">{t(strategyLabelKey(routeStrategy))}</span>
                {activeFarm.isDemo && <span className="pill pill--sun">{t("farms.demo")}</span>}
              </div>
              <h1 className="display rotation-title">{pageTitle}</h1>
              <div className="rotation-meta">
                <span>
                  <MapPin size={13} aria-hidden="true" /> {farmName} ·{" "}
                  {t("results.area", { area: number(activeFarm.areaAcres, 2) })}
                </span>
                <span className="meta-sep" aria-hidden="true" />
                <span>{seasonName(setup.planningSeason)}</span>
                {rotationSet.currentWindow && (
                  <>
                    <span className="meta-sep" aria-hidden="true" />
                    <span>
                      {t("rotation.currentReferenceCycle")}:{" "}
                      {seasonName(rotationSet.currentWindow.season)}
                    </span>
                  </>
                )}
              </div>
            </div>
            <div className="rotation-hero-actions">
              <Link to={storyHref} className="btn btn-primary btn-sm">
                <Box size={16} aria-hidden="true" />
                {t("rotation.storyCta")}
              </Link>
              <Link to="/results" className="btn btn-secondary btn-sm">
                {t("rotation.backToResults")}
              </Link>
              <Link to="/plan" className="btn btn-ghost btn-sm" data-testid="plan-link">
                <Printer size={16} aria-hidden="true" />
                {t("plan.cta")}
              </Link>
            </div>
          </header>

          <div className="detail-tabs" role="tablist" aria-label={t("rotation.title")}>
            {tabs.map((item, index) => (
              <Button
                variant="ghost"
                key={item.key}
                ref={(element) => {
                  tabsRef.current[index] = element;
                }}
                type="button"
                role="tab"
                id={`tab-${item.key}`}
                aria-selected={tab === item.key}
                aria-controls={`panel-${item.key}`}
                tabIndex={tab === item.key ? 0 : -1}
                className={tab === item.key ? "is-active" : ""}
                onClick={() => setTab(item.key)}
                onKeyDown={(event) => onTabKeyDown(event, index)}
              >
                {item.label}
              </Button>
            ))}
          </div>

          {tab === "next" && (
            <div
              id="panel-next"
              role="tabpanel"
              aria-labelledby="tab-next"
              className="detail-panel"
            >
              {isCustom || !primaryPlan ? (
                <div className="manual-next card">
                  <div className="manual-next-icon">
                    <CircleHelp size={26} aria-hidden="true" />
                  </div>
                  <h2>{t("rotation.manualTitle")}</h2>
                  <p>{t("rotation.manualBody")}</p>
                  <p>{t("rotation.customFirst")}</p>
                  <Button
                    variant="ghost"
                    type="button"
                    className="btn btn-primary"
                    onClick={() => setTab("scenario")}
                  >
                    {t("rotation.openScenario")}
                    <ArrowRight size={17} aria-hidden="true" />
                  </Button>
                </div>
              ) : (
                <>
                  <div className="detail-grid">
                    <div className="detail-main">
                      <section className="plan-overview card">
                        <div className="plan-overview-head">
                          <div>
                            <p className="eyebrow">{t("rotation.nextSeason")}</p>
                            <h2>
                              {cropName(setup.currentCrop)}{" "}
                              <ArrowRight size={20} aria-hidden="true" /> {proposedLabel}
                            </h2>
                          </div>
                          {primaryPlan.kind === "crop" && (
                            <TimingBadge status={primaryPlan.timing.status} />
                          )}
                        </div>
                        <div className="plan-flow">
                          <div className="plan-crop-card">
                            <CropIllustration crop={setup.currentCrop} size="md" />
                            <div>
                              <span>{t("rotation.currentCrop")}</span>
                              <strong>{cropName(setup.currentCrop)}</strong>
                              <small>{familyName(currentCrop.family)}</small>
                            </div>
                          </div>
                          <span className="plan-flow-arrow" aria-hidden="true">
                            <ArrowRight size={22} />
                          </span>
                          <div className="plan-crop-card plan-crop-card--next">
                            <CropIllustration
                              crop={
                                proposedCrop
                                  ? proposedCrop.id
                                  : primaryPlan.kind === "fallow"
                                    ? "fallow"
                                    : "undecided"
                              }
                              size="md"
                            />
                            <div>
                              <span>{t("rotation.proposedCrop")}</span>
                              <strong>{proposedLabel}</strong>
                              {proposedCrop && <small>{familyName(proposedCrop.family)}</small>}
                            </div>
                          </div>
                        </div>
                        <Tags tags={primaryPlan.tags} />
                        <p className="rule-summary">{ruleSummary(t, primaryPlan, routeStrategy)}</p>
                        {primaryPlan.kind === "fallow" && (
                          <div className="empty-plan-note">
                            <Info size={16} aria-hidden="true" />
                            <div>
                              <strong>{t("rotation.fallowTitle")}</strong>
                              <p>{t("rotation.fallowBody")}</p>
                            </div>
                          </div>
                        )}
                      </section>

                      <section className="calendar-card card" aria-labelledby="calendar-title">
                        <div className="detail-card-head">
                          <div>
                            <p className="eyebrow">{t("rotation.calendarShort")}</p>
                            <h2 id="calendar-title">{t("rotation.referenceCalendar")}</h2>
                          </div>
                          <div className="calendar-head-pills">
                            <span className="pill pill--outline">
                              {district
                                ? `${regionLabel(atlasCode(district), language)} · ${district.name}`
                                : regionLabel(activeFarm.regionCode ?? "", language)}
                            </span>
                            {proposedCrop?.faoCropId && (
                              <span className="pill pill--outline">
                                {t("rotation.faoCropId", { id: proposedCrop.faoCropId })}
                              </span>
                            )}
                          </div>
                        </div>
                        {primaryPlan.kind === "crop" && primaryPlan.windows.length > 0 ? (
                          <div className="calendar-windows">
                            {primaryPlan.windows.map((window) => (
                              <div key={window.id} className="calendar-window">
                                <div className="calendar-window-head">
                                  <span className="calendar-window-label">
                                    {windowLabel(window)}
                                  </span>
                                  {window.broadHarvest && (
                                    <span className="pill pill--sun">
                                      {t("rotation.broadHarvestTag")}
                                    </span>
                                  )}
                                </div>
                                <div className="calendar-window-grid">
                                  <div>
                                    <span>{t("rotation.sowingWindow")}</span>
                                    <strong>{formatWindow(window.sow, language)}</strong>
                                  </div>
                                  <div>
                                    <span>{t("rotation.harvestWindow")}</span>
                                    <strong>{formatWindow(window.harvest, language)}</strong>
                                  </div>
                                </div>
                                {window.broadHarvest && (
                                  <p className="calendar-broad-note">
                                    <Info size={14} aria-hidden="true" />
                                    {t("caution.broadHarvest", { crop: proposedLabel })}
                                  </p>
                                )}
                              </div>
                            ))}
                          </div>
                        ) : primaryPlan.kind === "crop" ? (
                          <InlineNotice tone="warning">{t("rotation.noWindow")}</InlineNotice>
                        ) : (
                          <p className="muted">{t("rotation.fallowBody")}</p>
                        )}
                        <p className="calendar-source">
                          <FileText size={14} aria-hidden="true" />
                          {t("rotation.evidenceFaoBody")}
                        </p>
                      </section>

                      <section className="timing-card card" aria-labelledby="timing-title">
                        <div className="detail-card-head">
                          <div>
                            <p className="eyebrow">{t("rotation.timingTitle")}</p>
                            <h2 id="timing-title">
                              {primaryPlan.kind === "crop"
                                ? t(`timing.${primaryPlan.timing.status}`)
                                : t("rotation.fallowTitle")}
                            </h2>
                          </div>
                          {primaryPlan.kind === "crop" && (
                            <TimingBadge status={primaryPlan.timing.status} />
                          )}
                        </div>
                        {primaryPlan.kind === "crop" ? (
                          <>
                            <p className="timing-description">
                              {t(`timing.${primaryPlan.timing.status}.desc`)}
                            </p>
                            {rotationSet.currentWindow && (
                              <div className="timing-reference">
                                <div>
                                  <span>{t("rotation.currentReferenceCycle")}</span>
                                  <strong>
                                    {seasonName(rotationSet.currentWindow.season)} ·{" "}
                                    {cropName(setup.currentCrop)}
                                  </strong>
                                </div>
                                <div>
                                  <span>{t("rotation.currentWindow")}</span>
                                  <strong>
                                    {formatWindow(rotationSet.currentWindow.sow, language)} ·{" "}
                                    {formatWindow(rotationSet.currentWindow.harvest, language)}
                                  </strong>
                                </div>
                              </div>
                            )}
                            {!rotationSet.currentWindow && (
                              <p className="fine-print">{t("rotation.currentFallback")}</p>
                            )}
                            <p className="fine-print timing-caveat">
                              {t("caution.referenceWindows")}
                            </p>
                          </>
                        ) : (
                          <p className="muted">{t("rotation.fallowBody")}</p>
                        )}
                      </section>

                      {primaryPlan.kind === "crop" && benefits.length > 0 && (
                        <section className="detail-notes card" aria-labelledby="benefits-title">
                          <div className="detail-card-head">
                            <div>
                              <p className="eyebrow">{t("rotation.benefitsTitle")}</p>
                              <h2 id="benefits-title">{t("rotation.benefitsTitle")}</h2>
                            </div>
                          </div>
                          <p className="detail-section-intro">{t("rotation.benefitsBody")}</p>
                          <ul className="benefit-list">
                            {benefits.map((benefit) => (
                              <li key={benefit.key}>
                                <Check size={16} aria-hidden="true" />
                                <span>{noteText(benefit)}</span>
                              </li>
                            ))}
                          </ul>
                        </section>
                      )}

                      <div className="notes-grid">
                        <section className="detail-notes card">
                          <div className="detail-card-head">
                            <div>
                              <p className="eyebrow">{t("results.reasonLabel")}</p>
                              <h2>{t("rotation.reasonsTitle")}</h2>
                            </div>
                          </div>
                          <NoteList notes={primaryPlan.reasons} tone="reason" />
                        </section>
                        <section className="detail-notes card">
                          <div className="detail-card-head">
                            <div>
                              <p className="eyebrow">{t("results.cautionLabel")}</p>
                              <h2>{t("rotation.risksTitle")}</h2>
                            </div>
                          </div>
                          <NoteList notes={primaryPlan.cautions} tone="caution" />
                        </section>
                      </div>

                      <section className="detail-notes card">
                        <div className="detail-card-head">
                          <div>
                            <p className="eyebrow">{t("rotation.gapsTitle")}</p>
                            <h2>{t("rotation.gapsTitle")}</h2>
                          </div>
                        </div>
                        {primaryPlan.gaps.length > 0 ? (
                          <NoteList notes={primaryPlan.gaps} tone="gap" />
                        ) : (
                          <p className="muted">{t("rotation.noGaps")}</p>
                        )}
                      </section>

                      <details className="disclosure why-disclosure">
                        <summary>{t("rotation.evidenceWhy")}</summary>
                        <div className="disclosure-body">
                          <RuleTrace
                            plan={primaryPlan}
                            rotationSet={rotationSet}
                            strategy={routeStrategy}
                            t={t}
                          />
                        </div>
                      </details>
                    </div>

                    <aside className="detail-aside">
                      {primaryPlan.cropId && (
                        <MarketReferenceCard
                          cropId={primaryPlan.cropId}
                          localMarket={setup.localMarket}
                          now={now}
                        />
                      )}
                      <div className="story-cta card">
                        <div className="story-cta-icon">
                          <Box size={24} aria-hidden="true" />
                        </div>
                        <p className="eyebrow">{t("rotation.storyHint")}</p>
                        <h2>{t("rotation.storyCta")}</h2>
                        <p>{t("rotation.benefitsBody")}</p>
                        <Link to={storyHref} className="btn btn-primary btn-block">
                          {t("story.title")}
                          <ArrowRight size={17} aria-hidden="true" />
                        </Link>
                      </div>
                      <div className="aside-mini card">
                        <h3>{t("rotation.evidenceSources")}</h3>
                        <div className="aside-source-links">
                          <a href={SOURCES.fao.url} target="_blank" rel="noreferrer noopener">
                            {SOURCES.fao.title}
                            <ExternalLink size={12} aria-hidden="true" />
                          </a>
                          <a href={SOURCES.power.docsUrl} target="_blank" rel="noreferrer noopener">
                            {SOURCES.power.title}
                            <ExternalLink size={12} aria-hidden="true" />
                          </a>
                          <Button
                            variant="ghost"
                            type="button"
                            className="text-link"
                            onClick={() => setTab("evidence")}
                          >
                            {t("rotation.tabEvidence")}
                            <ArrowRight size={14} aria-hidden="true" />
                          </Button>
                        </div>
                      </div>
                    </aside>
                  </div>
                </>
              )}
            </div>
          )}

          {tab === "scenario" && (
            <div
              id="panel-scenario"
              role="tabpanel"
              aria-labelledby="tab-scenario"
              className="detail-panel"
            >
              {rotationSet.rainfedSummerBlocked && (
                <div className="rainfed-banner">
                  <InlineNotice tone="warning" title={t("results.rainfedSummerTitle")}>
                    {t("results.rainfedSummerBody")}
                  </InlineNotice>
                </div>
              )}
              <ScenarioEditor
                scenario={scenario}
                setup={setup}
                currentWindow={rotationSet.currentWindow}
                suggestedCrop={isCustom ? undefined : selectedDefault}
                now={now}
                onUpdate={updateEntry}
                onReset={reset}
              />
            </div>
          )}

          {tab === "evidence" && (
            <div
              id="panel-evidence"
              role="tabpanel"
              aria-labelledby="tab-evidence"
              className="detail-panel"
            >
              <EvidenceTab
                plan={primaryPlan}
                rotationSet={rotationSet}
                strategy={routeStrategy}
                setup={setup}
                climate={climate}
              />
            </div>
          )}
        </div>
      </main>
      <PageFooter />
    </>
  );
}

function ruleSummary(
  t: (key: string, params?: Record<string, string | number>) => string,
  plan: RotationPlan,
  strategy: StrategyKey,
): string {
  if (plan.source === "baseline") return t("rotation.ruleBaseline");
  if (strategy === "alt-1") return t("rotation.ruleAlt1");
  if (strategy === "alt-2") return t("rotation.ruleAlt2");
  return t("rotation.ruleCustom");
}

function RuleTrace({
  plan,
  rotationSet,
  strategy,
  t,
}: {
  plan: RotationPlan;
  rotationSet: RotationSet;
  strategy: StrategyKey;
  t: (key: string, params?: Record<string, string | number>) => string;
}) {
  const blocked = rotationSet.rainfedSummerBlocked;
  return (
    <div className="rule-trace">
      <h3>{t("rotation.evidenceRules")}</h3>
      <ul>
        <li>
          <Check size={15} aria-hidden="true" />
          <span>
            {strategy === "baseline"
              ? t("rotation.ruleBaseline")
              : strategy === "alt-1"
                ? t("rotation.ruleAlt1")
                : strategy === "alt-2"
                  ? t("rotation.ruleAlt2")
                  : t("rotation.ruleCustom")}
          </span>
        </li>
        <li>
          {plan.kind === "crop" && plan.windows.length > 0 ? (
            <Check size={15} aria-hidden="true" />
          ) : (
            <CircleHelp size={15} aria-hidden="true" />
          )}
          <span>
            {plan.kind === "crop" && plan.windows.length > 0
              ? t("rotation.evidenceCalendarBody")
              : t("rotation.noWindow")}
          </span>
        </li>
        <li>
          {blocked ? <Info size={15} aria-hidden="true" /> : <Check size={15} aria-hidden="true" />}
          <span>{blocked ? t("rotation.ruleWaterBlocked") : t("rotation.ruleWaterPass")}</span>
        </li>
        <li>
          <Check size={15} aria-hidden="true" />
          <span>
            {strategy === "alt-2"
              ? t("rotation.evidencePriorityBody")
              : t("rotation.evidenceDiversityBody")}
          </span>
        </li>
        <li>
          {plan.cropId && hasFreshOrderingSignal(plan.cropId) ? (
            <Store size={15} aria-hidden="true" />
          ) : (
            <Info size={15} aria-hidden="true" />
          )}
          <span>
            {plan.cropId && hasFreshOrderingSignal(plan.cropId)
              ? t("rotation.ruleMarketFresh")
              : t("rotation.ruleMarketNone")}
          </span>
        </li>
        <li>
          <Info size={15} aria-hidden="true" />
          <span>{t("rotation.evidenceGapBody")}</span>
        </li>
      </ul>
      <p className="fine-print">{t("rotation.evidenceNasa")}</p>
      <p className="fine-print">{t("rotation.evidenceLocal")}</p>
    </div>
  );
}

function EvidenceTab({
  plan,
  rotationSet,
  strategy,
  setup,
  climate,
}: {
  plan: RotationPlan | undefined;
  rotationSet: RotationSet;
  strategy: StrategyKey;
  setup: FarmSetup;
  climate: ReturnType<typeof useNasaClimate>["climate"];
}) {
  const { t, language, cropName, formatNumber } = useI18n();
  const fao = SOURCES.fao;
  const market = plan?.cropId ? getMarketReference(plan.cropId) : undefined;
  const fresh = market ? isMarketFresh(market, new Date()) : false;
  const statusLabel =
    climate.status === "live"
      ? t("results.statusLive")
      : climate.status === "cached"
        ? t("results.statusCached")
        : climate.status === "loading"
          ? t("results.statusLoadingShort")
          : t("results.statusUnavailable");

  return (
    <div className="evidence-layout">
      <section className="evidence-card card">
        <div className="detail-card-head">
          <div>
            <p className="eyebrow">{t("rotation.evidenceWhy")}</p>
            <h2>{t("rotation.ruleSummary")}</h2>
          </div>
        </div>
        {plan ? (
          <RuleTrace plan={plan} rotationSet={rotationSet} strategy={strategy} t={t} />
        ) : (
          <p>{t("rotation.ruleCustom")}</p>
        )}
      </section>

      <div className="source-grid">
        <section className="source-card card">
          <span className="source-card-icon">
            <FileText size={20} aria-hidden="true" />
          </span>
          <p className="eyebrow">{t("rotation.sourceRecord")}</p>
          <h2>{t("rotation.evidenceFao")}</h2>
          <p>{t("rotation.evidenceFaoBody")}</p>
          <dl className="source-facts">
            <div>
              <dt>{t("rotation.recordDate")}</dt>
              <dd>{formatIsoDate("2021-02-26", language)}</dd>
            </div>
            <div>
              <dt>{t("rotation.license")}</dt>
              <dd>{fao.license}</dd>
            </div>
          </dl>
          <a href={fao.url} target="_blank" rel="noreferrer noopener" className="source-link">
            {fao.title}
            <ExternalLink size={13} aria-hidden="true" />
          </a>
        </section>

        <section className="source-card card">
          <span className="source-card-icon">
            <Satellite size={20} aria-hidden="true" />
          </span>
          <p className="eyebrow">{t("rotation.sourceRecord")}</p>
          <h2>{t("rotation.evidencePower")}</h2>
          <p>{t("rotation.evidencePowerBody")}</p>
          <dl className="source-facts">
            <div>
              <dt>{t("rotation.evidenceStatus")}</dt>
              <dd>{statusLabel}</dd>
            </div>
            <div>
              <dt>{t("rotation.evidenceRequested")}</dt>
              <dd>
                {climate.monthlyRequestedRange
                  ? `${climate.monthlyRequestedRange.start} – ${climate.monthlyRequestedRange.end}`
                  : "—"}
              </dd>
            </div>
            <div>
              <dt>{t("rotation.evidenceDataRange")}</dt>
              <dd>
                {climate.monthly
                  ? `${formatMonthKey(climate.monthly.dataStart, language)} – ${formatMonthKey(climate.monthly.dataEnd, language)}`
                  : t("rotation.evidenceNoNasa")}
              </dd>
            </div>
            <div>
              <dt>{t("results.retrieved")}</dt>
              <dd>
                {climate.retrievalDate ? formatIsoDateTime(climate.retrievalDate, language) : "—"}
              </dd>
            </div>
          </dl>
          <a
            href={SOURCES.power.docsUrl}
            target="_blank"
            rel="noreferrer noopener"
            className="source-link"
          >
            {SOURCES.power.title}
            <ExternalLink size={13} aria-hidden="true" />
          </a>
        </section>

        <section className="source-card card">
          <span className="source-card-icon">
            <Satellite size={20} aria-hidden="true" />
          </span>
          <p className="eyebrow">{t("rotation.sourceRecord")}</p>
          <h2>{t("rotation.evidenceImerg")}</h2>
          <p>{t("rotation.evidenceImergBody")}</p>
          <dl className="source-facts">
            <div>
              <dt>{t("rotation.evidenceDataRange")}</dt>
              <dd>
                {climate.imerg
                  ? `${formatMonthKey(climate.imerg.month, language)} · ${t("results.imergTotal", {
                      total:
                        climate.imerg.totalMm === null
                          ? "—"
                          : formatNumber(climate.imerg.totalMm, 1),
                      valid: formatNumber(climate.imerg.validDays, 0),
                      days: formatNumber(climate.imerg.daysInMonth, 0),
                    })}`
                  : t("results.imergNone")}
              </dd>
            </div>
            {climate.imerg?.complete !== undefined && (
              <div>
                <dt>{t("rotation.evidenceStatus")}</dt>
                <dd>
                  {climate.imerg.complete
                    ? t("results.imergComplete")
                    : t("results.imergIncomplete")}
                </dd>
              </div>
            )}
          </dl>
          <a
            href={SOURCES.imerg.gpmUrl}
            target="_blank"
            rel="noreferrer noopener"
            className="source-link"
          >
            {SOURCES.imerg.title}
            <ExternalLink size={13} aria-hidden="true" />
          </a>
        </section>

        <section className="source-card card">
          <span className="source-card-icon">
            <Store size={20} aria-hidden="true" />
          </span>
          <p className="eyebrow">{t("rotation.sourceRecord")}</p>
          <h2>{t("results.marketSnapshot")}</h2>
          <p>{t("rotation.evidenceMarket")}</p>
          {plan?.cropId && market ? (
            <div className="evidence-market">
              <strong>
                {cropName(plan.cropId)} ·{" "}
                {formatPriceRange(market.priceMin, market.priceMax, language, 0)} {t("common.kyat")}{" "}
                / {t(`units.${market.unit}`)}
              </strong>
              <span>
                {formatIsoDate(market.priceDate, language)} ·{" "}
                {market.vintage
                  ? t("market.oldShort")
                  : fresh
                    ? t("market.freshShort")
                    : t("market.staleShort")}
              </span>
              <a
                href={market.sourceUrl}
                target="_blank"
                rel="noreferrer noopener"
                className="source-link"
              >
                {market.sourceName}
                <ExternalLink size={13} aria-hidden="true" />
              </a>
            </div>
          ) : (
            <p className="fine-print">{t("rotation.evidenceMarketUnavailable")}</p>
          )}
          {setup.localMarket && (
            <p className="fine-print local-note">
              {t("rotation.yourLocalPrice")}:{" "}
              {formatPriceRange(setup.localMarket.amount, setup.localMarket.amount, language, 0)}{" "}
              {t("common.kyat")} /{" "}
              {setup.localMarket.unit === "other" && setup.localMarket.otherUnit
                ? setup.localMarket.otherUnit
                : t(`units.${setup.localMarket.unit}`)}{" "}
              · {formatIsoDate(setup.localMarket.recordedAt.slice(0, 10), language)}
            </p>
          )}
          <details className="market-sources">
            <summary>{t("market.sources")}</summary>
            <ul>
              {MARKET_SOURCE_LINKS.slice(0, 3).map((link) => (
                <li key={link.url}>
                  <a href={link.url} target="_blank" rel="noreferrer noopener">
                    {link.label}
                    <ExternalLink size={12} aria-hidden="true" />
                  </a>
                </li>
              ))}
            </ul>
          </details>
        </section>

        <section className="source-card card">
          <span className="source-card-icon">
            <MapPin size={20} aria-hidden="true" />
          </span>
          <p className="eyebrow">{t("rotation.sourceRecord")}</p>
          <h2>{t("rotation.evidenceGeo")}</h2>
          <p>{t("rotation.evidenceGeoBody")}</p>
          <p className="fine-print">{t("privacy.boundary")}</p>
        </section>
      </div>

      <div className="evidence-notes">
        <InlineNotice title={t("rotation.evidenceUncertainty")}>
          {t("rotation.evidenceUncertaintyBody")}
        </InlineNotice>
        <InlineNotice title={t("rotation.evidenceGeo")}>
          {t("rotation.evidenceGeoBody")}
        </InlineNotice>
      </div>
    </div>
  );
}
