"use client";

import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  ExternalLink,
  FileText,
  MapPinned,
  Printer,
  Sparkles,
} from "lucide-react";
import { Link } from "@/features/farming/navigation";
import { CropIllustration, type CropArt } from "../components/CropIllustration";
import { PageFooter } from "../components/PageFooter";
import { NoteList, Tags, TimingBadge } from "../components/ui";
import { getCrop } from "../data/crops";
import { MARKET_SOURCE_LINKS, getMarketReference, isMarketFresh } from "../data/market";
import { FOOTER_SOURCE_LINKS, SOURCES } from "../data/sources";
import { useApp } from "../lib/AppContext";
import { useFieldDistrict } from "@/features/national/useFieldDistrict";
import { atlasCode } from "@/lib/data/places";
import { formatIsoDate, formatMonthKey, formatPriceRange, formatWindow } from "../lib/dates";
import { farmDisplayName, useFarmPlan } from "../lib/use-farm-plan";
import { regionLabel } from "../lib/atlas";
import { useI18n } from "../lib/useI18n";
import { useNasaClimate } from "../lib/useNasaClimate";
import type { RotationPlan } from "../types";

interface PlanEntry {
  plan: RotationPlan;
  label: string;
}

function planArt(plan: RotationPlan): CropArt {
  if (plan.kind === "crop" && plan.cropId) return plan.cropId;
  return plan.kind === "fallow" ? "fallow" : "undecided";
}

export default function PlanPage() {
  const {
    t,
    language,
    cropName,
    seasonName,
    familyName,
    windowLabel,
    formatNumber: number,
  } = useI18n();
  const { activeFarm } = useApp();
  const { district } = useFieldDistrict(activeFarm);
  const { now, setup, rotationSet } = useFarmPlan();
  const { climate } = useNasaClimate(activeFarm);

  if (!activeFarm || !setup || !rotationSet) return null;

  const districtBadge = district
    ? `${regionLabel(atlasCode(district), language)} · ${district.name}`
    : regionLabel(activeFarm.regionCode ?? "", language);

  const farmName = farmDisplayName(activeFarm, t);
  const planEntries: PlanEntry[] = [
    { plan: rotationSet.baseline, label: t("plan.baseline") },
    ...rotationSet.alternatives.map((plan, index) => ({
      plan,
      label: index === 0 ? t("plan.alt1") : t("plan.alt2"),
    })),
  ];
  const generatedDate = formatIsoDate(new Date().toISOString().slice(0, 10), language);
  const climateLabel =
    climate.status === "live"
      ? t("plan.climateLive")
      : climate.status === "cached" || climate.source === "cache"
        ? t("plan.climateCached")
        : climate.status === "loading"
          ? t("nav.loading")
          : t("plan.climateUnavailable");
  const retrievalDate = climate.retrievalDate ?? climate.monthly?.retrievalDate;
  const climateDate = retrievalDate ? formatIsoDate(retrievalDate.slice(0, 10), language) : null;
  const monthly = climate.monthly;
  const imerg = climate.imerg;
  const gapNotes = [
    ...new Map(
      planEntries
        .flatMap(({ plan }) => plan.gaps)
        .map((note) => [`${note.key}:${JSON.stringify(note.params ?? {})}`, note] as const),
    ).values(),
  ];

  const planCropLabel = (plan: RotationPlan) => {
    if (plan.kind === "crop" && plan.cropId) return cropName(plan.cropId);
    if (plan.kind === "fallow") return t("results.fallow");
    return t("results.undecided");
  };

  const localMarket = setup.localMarket;
  const localUnitLabel = localMarket
    ? localMarket.unit === "other" && localMarket.otherUnit
      ? localMarket.otherUnit
      : t(`units.${localMarket.unit}`)
    : null;

  return (
    <>
      <main id="main" className="page-shell plan-page" data-testid="plan-page">
        <div className="container plan-toolbar no-print">
          <Link to="/results" className="btn btn-ghost btn-sm">
            <ArrowLeft size={16} aria-hidden="true" />
            {t("plan.back")}
          </Link>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => window.print()}
            data-testid="print-plan"
          >
            <Printer size={16} aria-hidden="true" />
            {t("plan.print")}
          </button>
        </div>

        <div className="container">
          <article className="plan-sheet">
            <header className="plan-header">
              <div>
                <p className="eyebrow">
                  <FileText size={15} aria-hidden="true" />
                  {t("plan.title")}
                </p>
                <h1 className="display plan-title">{farmName}</h1>
                <p className="plan-subtitle">{t("plan.subtitle")}</p>
              </div>
              <div className="plan-header-meta">
                <span className="pill">
                  <CalendarDays size={13} aria-hidden="true" />
                  {t("plan.generated", { date: generatedDate })}
                </span>
                {activeFarm.isDemo && (
                  <span className="pill pill--sun">
                    <Sparkles size={13} aria-hidden="true" />
                    {t("farms.demo")}
                  </span>
                )}
              </div>
            </header>

            {activeFarm.isDemo && <p className="plan-demo-note">{t("plan.demoNote")}</p>}

            <section className="plan-section" aria-labelledby="plan-summary-title">
              <h2 id="plan-summary-title">{t("plan.farmSummary")}</h2>
              <dl className="plan-summary-grid">
                <div>
                  <dt>{t("plan.area")}</dt>
                  <dd>{t("results.area", { area: number(activeFarm.areaAcres, 2) })}</dd>
                </div>
                <div>
                  <dt>{t("plan.region")}</dt>
                  <dd>{regionLabel(activeFarm.regionCode ?? "", language)}</dd>
                </div>
                <div>
                  <dt>{t("plan.season")}</dt>
                  <dd>{seasonName(setup.planningSeason)}</dd>
                </div>
                <div>
                  <dt>{t("plan.water")}</dt>
                  <dd>{t(`setup.water.${setup.water}`)}</dd>
                </div>
                <div>
                  <dt>{t("plan.currentCrop")}</dt>
                  <dd>
                    {cropName(setup.currentCrop)}
                    {rotationSet.currentWindow
                      ? ` · ${seasonName(rotationSet.currentWindow.season)}`
                      : ""}
                  </dd>
                </div>
                <div>
                  <dt>{t("plan.priorities")}</dt>
                  <dd>
                    {setup.priorities
                      .map((priority) => t(`setup.priority.${priority}`))
                      .join(" · ")}
                  </dd>
                </div>
              </dl>
            </section>

            <section className="plan-section" aria-labelledby="plan-options-title">
              <div className="plan-section-head">
                <div>
                  <h2 id="plan-options-title">{t("plan.options")}</h2>
                  <p>{t("plan.optionsBody")}</p>
                </div>
                <span className="pill pill--outline">
                  <MapPinned size={13} aria-hidden="true" />
                  {districtBadge}
                </span>
              </div>

              <div className="plan-options">
                {planEntries.map(({ plan, label }) => {
                  const crop = plan.cropId ? getCrop(plan.cropId) : undefined;
                  const market = plan.cropId ? getMarketReference(plan.cropId) : undefined;
                  const fresh = market ? isMarketFresh(market, now) : false;
                  return (
                    <article
                      key={plan.key}
                      className="plan-option"
                      data-testid={`plan-option-${plan.key}`}
                    >
                      <header className="plan-option-head">
                        <div>
                          <p className="plan-option-label">{label}</p>
                          <h3>{planCropLabel(plan)}</h3>
                          {crop && <p className="plan-option-family">{familyName(crop.family)}</p>}
                        </div>
                        <div className="plan-option-badges">
                          <CropIllustration crop={planArt(plan)} size="sm" />
                          {plan.kind === "crop" && (
                            <TimingBadge status={plan.timing.status} short />
                          )}
                        </div>
                      </header>

                      <Tags tags={plan.tags} />

                      {plan.kind === "crop" && plan.windows.length > 0 && (
                        <div className="plan-window-block">
                          <h4>{t("plan.referenceWindows")}</h4>
                          {plan.windows.map((window) => (
                            <div className="plan-window-row" key={window.id}>
                              <span>{windowLabel(window)}</span>
                              <strong>
                                {t("plan.sowing")}: {formatWindow(window.sow, language)}
                              </strong>
                              <strong>
                                {t("plan.harvest")}: {formatWindow(window.harvest, language)}
                              </strong>
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="plan-option-notes">
                        <div>
                          <h4>{t("plan.reasons")}</h4>
                          <NoteList notes={plan.reasons.slice(0, 2)} tone="reason" compact />
                        </div>
                        <div>
                          <h4>{t("plan.cautions")}</h4>
                          <NoteList notes={plan.cautions.slice(0, 3)} tone="caution" compact />
                        </div>
                      </div>

                      <div className="plan-market">
                        <h4>{t("plan.market")}</h4>
                        {market ? (
                          <p>
                            <strong>
                              {formatPriceRange(market.priceMin, market.priceMax, language, 0)}{" "}
                              {t("common.kyat")} / {t(`units.${market.unit}`)}
                            </strong>
                            <span>
                              {" · "}
                              {formatIsoDate(market.priceDate, language)} ·{" "}
                              {market.vintage
                                ? t("market.oldShort")
                                : fresh
                                  ? t("market.freshShort")
                                  : t("market.staleShort")}
                            </span>
                          </p>
                        ) : (
                          <p className="plan-muted">{t("plan.noMarket")}</p>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>

              {rotationSet.alternatives.length < 2 && (
                <p className="plan-muted plan-alternatives-note">{t("plan.noAlternatives")}</p>
              )}
            </section>

            <section className="plan-section" aria-labelledby="plan-local-title">
              <div className="plan-section-head">
                <div>
                  <h2 id="plan-local-title">{t("plan.localNoteTitle")}</h2>
                  <p>{t("plan.localNoteBody")}</p>
                </div>
              </div>
              {localMarket ? (
                <div className="plan-local-note">
                  <span className="pill pill--outline">{t("market.localNote")}</span>
                  <dl className="plan-local-grid">
                    <div>
                      <dt>{t("setup.localPriceCrop")}</dt>
                      <dd>{cropName(localMarket.cropId)}</dd>
                    </div>
                    <div>
                      <dt>{t("setup.localPriceAmount")}</dt>
                      <dd>
                        {formatPriceRange(localMarket.amount, localMarket.amount, language, 0)}{" "}
                        {t("common.kyat")} / {localUnitLabel}
                      </dd>
                    </div>
                    <div>
                      <dt>{t("market.date")}</dt>
                      <dd>{formatIsoDate(localMarket.recordedAt.slice(0, 10), language)}</dd>
                    </div>
                    {localMarket.buyer && (
                      <div>
                        <dt>{t("setup.localPriceBuyer")}</dt>
                        <dd>{localMarket.buyer}</dd>
                      </div>
                    )}
                  </dl>
                  <p className="plan-fine">
                    {t("setup.localPriceHelp")} {t("market.notForProfit")}
                  </p>
                </div>
              ) : (
                <div className="plan-budget-empty">
                  <p className="plan-muted">{t("plan.localNoteMissing")}</p>
                  <Link to="/setup" className="text-link no-print">
                    {t("results.editAnswers")}
                    <ArrowRight size={14} aria-hidden="true" />
                  </Link>
                </div>
              )}
            </section>

            <section className="plan-section" aria-labelledby="plan-climate-title">
              <div className="plan-section-head">
                <div>
                  <h2 id="plan-climate-title">{t("plan.climate")}</h2>
                  <p>{climateLabel}</p>
                </div>
                {climateDate && (
                  <span className="pill pill--outline">
                    <CalendarDays size={13} aria-hidden="true" />
                    {climateDate}
                  </span>
                )}
              </div>

              {monthly ? (
                <dl className="plan-climate-grid">
                  <div>
                    <dt>{t("plan.recentRain")}</dt>
                    <dd>
                      {number(monthly.recentRainTotalMm, 1)} {t("common.mm")}
                    </dd>
                  </div>
                  <div>
                    <dt>{t("plan.normalRain")}</dt>
                    <dd>
                      {monthly.historicRainNormalMm === null
                        ? t("common.noData")
                        : `${number(monthly.historicRainNormalMm, 1)} ${t("common.mm")}`}
                    </dd>
                  </div>
                  <div>
                    <dt>{t("plan.recentTemp")}</dt>
                    <dd>
                      {monthly.recentTempMeanC === null
                        ? t("common.noData")
                        : `${number(monthly.recentTempMeanC, 1)} ${t("common.celsius")}`}
                    </dd>
                  </div>
                  <div>
                    <dt>{t("plan.normalTemp")}</dt>
                    <dd>
                      {monthly.historicTempNormalC === null
                        ? t("common.noData")
                        : `${number(monthly.historicTempNormalC, 1)} ${t("common.celsius")}`}
                    </dd>
                  </div>
                  {imerg && (
                    <div className="plan-climate-wide">
                      <dt>{t("plan.imerg")}</dt>
                      <dd>
                        {imerg.totalMm === null
                          ? t("common.noData")
                          : `${number(imerg.totalMm, 1)} ${t("common.mm")}`}{" "}
                        · {formatMonthKey(imerg.month, language)} ·{" "}
                        {imerg.complete ? t("results.imergComplete") : t("results.imergIncomplete")}
                      </dd>
                    </div>
                  )}
                </dl>
              ) : (
                <p className="plan-muted">{t("plan.climateUnavailable")}</p>
              )}
              <p className="plan-fine">
                {t("results.powerSource")}{" "}
                {monthly?.recentMonths.length
                  ? `${t("plan.recentRain")}: ${monthly.recentMonths
                      .map(
                        (month) =>
                          `${formatMonthKey(`${month.year}${String(month.month).padStart(2, "0")}`, language)} ${number(month.rainfallMm, 1)} ${t("common.mm")}`,
                      )
                      .join(" · ")}.`
                  : ""}
              </p>
            </section>

            <section className="plan-section" aria-labelledby="plan-checks-title">
              <h2 id="plan-checks-title">{t("plan.checkLocally")}</h2>
              <p className="plan-section-intro">{t("plan.checkLocallyBody")}</p>
              {gapNotes.length > 0 ? (
                <NoteList notes={gapNotes} tone="gap" compact />
              ) : (
                <p className="plan-muted">{t("rotation.noGaps")}</p>
              )}
            </section>

            <section className="plan-section" aria-labelledby="plan-sources-title">
              <h2 id="plan-sources-title">{t("plan.sources")}</h2>
              <div className="plan-sources">
                <div>
                  <h4>FAO · NASA</h4>
                  <ul>
                    <li>
                      {SOURCES.fao.title} · {SOURCES.fao.recordDate}
                    </li>
                    <li>
                      {SOURCES.power.title} · {SOURCES.power.parameters}
                    </li>
                    <li>
                      {SOURCES.imerg.title} · {SOURCES.imerg.parameter}
                    </li>
                    <li>{SOURCES.geoBoundaries.title}</li>
                  </ul>
                </div>
                <div>
                  <h4>{t("rotation.evidenceSources")}</h4>
                  <ul className="plan-source-links">
                    {FOOTER_SOURCE_LINKS.map((link) => (
                      <li key={link.url}>
                        <a href={link.url} target="_blank" rel="noreferrer noopener">
                          {link.label}
                          <ExternalLink size={11} aria-hidden="true" />
                        </a>
                      </li>
                    ))}
                    {MARKET_SOURCE_LINKS.slice(0, 3).map((link) => (
                      <li key={link.url}>
                        <a href={link.url} target="_blank" rel="noreferrer noopener">
                          {link.label}
                          <ExternalLink size={11} aria-hidden="true" />
                        </a>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </section>

            <footer className="plan-footer">
              <p className="plan-fine">{t("footer.privacy")}</p>
            </footer>
          </article>
        </div>
      </main>
      <PageFooter compact />
    </>
  );
}
