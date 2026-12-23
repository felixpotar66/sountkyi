import { AlertTriangle, Info } from "lucide-react";
import { getCrop } from "../../data/crops";
import { getMarketReference, isMarketFresh } from "../../data/market";
import { formatIsoDate, formatPriceRange } from "../../lib/dates";
import { useI18n } from "../../lib/useI18n";
import { analyzeSequence, isCropIdValue, scenarioCropLabelKey } from "../../lib/scenario";
import { evaluateTiming } from "../../lib/rotation";
import type {
  CropId,
  CropWindow,
  FarmSetup,
  NoteRef,
  ScenarioCrop,
  ScenarioEntry,
  ScenarioState,
} from "../../types";
import { TimingBadge } from "../ui";

function firstCrop(entries: ScenarioEntry[]): ScenarioCrop {
  return entries[0]?.crop ?? "undecided";
}

function cropWindows(crop: ScenarioCrop, entries: ScenarioEntry[]): CropWindow[] {
  if (!isCropIdValue(crop)) return [];
  const season = entries[0]?.season;
  if (!season) return [];
  return getCrop(crop).windows.filter((window) => window.season === season);
}

function cropId(crop: ScenarioCrop): CropId | undefined {
  return isCropIdValue(crop) ? crop : undefined;
}

export function ComparisonTable({
  scenario,
  setup,
  currentWindow,
  now,
}: {
  scenario: ScenarioState;
  setup: FarmSetup;
  currentWindow: CropWindow | undefined;
  now: Date;
}) {
  const { t, language, cropName, noteText, seasonWithYear } = useI18n();
  const currentCrop = getCrop(setup.currentCrop);
  const aFirst = firstCrop(scenario.a);
  const bFirst = firstCrop(scenario.b);
  const aCrop = cropId(aFirst);
  const bCrop = cropId(bFirst);
  const aData = aCrop ? getCrop(aCrop) : undefined;
  const bData = bCrop ? getCrop(bCrop) : undefined;
  const aWindows = cropWindows(aFirst, scenario.a);
  const bWindows = cropWindows(bFirst, scenario.b);
  const aTiming = evaluateTiming(
    currentWindow,
    scenario.a[0]?.season ?? setup.planningSeason,
    aWindows,
  );
  const bTiming = evaluateTiming(
    currentWindow,
    scenario.b[0]?.season ?? setup.planningSeason,
    bWindows,
  );
  const aMarket = aCrop ? getMarketReference(aCrop) : undefined;
  const bMarket = bCrop ? getMarketReference(bCrop) : undefined;
  const aAnalysis = analyzeSequence(scenario.a);
  const bAnalysis = analyzeSequence(scenario.b);
  const waterLabel = t(`setup.water.${setup.water}`);

  const renderCropName = (crop: ScenarioCrop) =>
    isCropIdValue(crop) ? cropName(crop) : t(scenarioCropLabelKey(crop));

  const renderSequence = (entries: ScenarioEntry[]) => (
    <ul className="compare-sequence">
      {entries.map((entry, index) => (
        <li key={`${entry.season}-${entry.year}-${index}`}>
          <span>{seasonWithYear(entry.season, entry.year)}</span>
          <strong>{renderCropName(entry.crop)}</strong>
        </li>
      ))}
    </ul>
  );

  const renderFamily = (data: typeof aData) => {
    if (!data) return <span className="compare-muted">{t("rotation.valueNoCrop")}</span>;
    const different = data.family !== currentCrop.family;
    return (
      <span className="compare-value-stack">
        <span className={`pill ${different ? "" : "pill--outline"}`}>
          {t(different ? "rotation.valueDifferentFamily" : "rotation.valueSameFamily")}
        </span>
        <span className="compare-muted">{t(`cropFamily.${data.family}`)}</span>
      </span>
    );
  };

  const renderLegume = (data: typeof aData) => {
    if (!data) return <span className="compare-muted">{t("rotation.valueNoCrop")}</span>;
    if (!data.legume) return <span className="compare-muted">{t("rotation.valueLegumeNo")}</span>;
    if (currentCrop.legume) {
      return (
        <span className="compare-value-stack">
          <span className="pill pill--outline">{t("rotation.valueLegumeNo")}</span>
          <span className="compare-muted">{t("crop.legume")}</span>
        </span>
      );
    }
    return (
      <span className="compare-value-stack">
        <span className="pill">{t("rotation.valueLegumeYes")}</span>
        <span className="compare-muted">{t("benefit.legume")}</span>
      </span>
    );
  };

  const renderCalendar = (
    entries: ScenarioEntry[],
    windows: CropWindow[],
    timing: ReturnType<typeof evaluateTiming>,
  ) => {
    if (!isCropIdValue(firstCrop(entries))) {
      return <span className="compare-muted">{t("rotation.valueNoCrop")}</span>;
    }
    if (windows.length === 0) {
      return <span className="compare-muted">{t("rotation.noWindow")}</span>;
    }
    return (
      <span className="compare-value-stack">
        <TimingBadge status={timing.status} short />
        <span className="compare-muted">{t(`timing.${timing.status}.desc`)}</span>
      </span>
    );
  };

  const renderMarket = (market: typeof aMarket) => {
    if (!market) return <span className="compare-muted">{t("compare.noMarket")}</span>;
    const fresh = isMarketFresh(market, now);
    return (
      <span className="compare-value-stack">
        <strong className="compare-price">
          {formatPriceRange(market.priceMin, market.priceMax, language, 0)} {t("common.kyat")} /{" "}
          {t(`units.${market.unit}`)}
        </strong>
        <span className="compare-muted">
          {formatIsoDate(market.priceDate, language)} ·{" "}
          {market.vintage
            ? t("market.oldShort")
            : fresh
              ? t("market.freshShort")
              : t("market.staleShort")}
        </span>
      </span>
    );
  };

  const renderChecks = (
    analysis: ReturnType<typeof analyzeSequence>,
    timing: ReturnType<typeof evaluateTiming>,
    hasCrop: boolean,
  ) => {
    if (!hasCrop) return <span className="compare-muted">{t("rotation.valueNoCrop")}</span>;
    const notes: NoteRef[] = [];
    if (timing.status === "conflict") notes.push({ key: "scenario.timingConflict" });
    else if (timing.status === "check" || timing.status === "unavailable") {
      notes.push({ key: "scenario.timingCheck" });
    }
    analysis.warnings.forEach((warning) => {
      if (!notes.some((note) => note.key === warning.note.key)) notes.push(warning.note);
    });
    if (notes.length === 0) notes.push({ key: "caution.referenceWindows" });
    return (
      <ul className="compare-checks">
        {notes.slice(0, 3).map((note, index) => (
          <li key={`${note.key}-${index}`}>
            <AlertTriangle size={13} aria-hidden="true" />
            <span>{noteText(note)}</span>
          </li>
        ))}
      </ul>
    );
  };

  return (
    <div className="comparison-wrap">
      <div className="comparison-heading-row">
        <div>
          <h3>{t("rotation.compareTitle")}</h3>
          <p>{t("rotation.noOverallWinner")}</p>
        </div>
        <span className="pill pill--outline">{t("compare.noWinner")}</span>
      </div>
      <div className="table-scroll">
        <table className="comparison-table">
          <caption className="sr-only">{t("rotation.compareTitle")}</caption>
          <thead>
            <tr>
              <th scope="col">{t("rotation.compareLabel")}</th>
              <th scope="col">{t("rotation.compareBaseline")}</th>
              <th scope="col">{t("rotation.compareSelected")}</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">{t("rotation.fieldCropSequence")}</th>
              <td>{renderSequence(scenario.a)}</td>
              <td>{renderSequence(scenario.b)}</td>
            </tr>
            <tr>
              <th scope="row">{t("rotation.fieldFamily")}</th>
              <td>{renderFamily(aData)}</td>
              <td>{renderFamily(bData)}</td>
            </tr>
            <tr>
              <th scope="row">{t("rotation.fieldLegume")}</th>
              <td>{renderLegume(aData)}</td>
              <td>{renderLegume(bData)}</td>
            </tr>
            <tr>
              <th scope="row">{t("rotation.fieldCalendar")}</th>
              <td>{renderCalendar(scenario.a, aWindows, aTiming)}</td>
              <td>{renderCalendar(scenario.b, bWindows, bTiming)}</td>
            </tr>
            <tr>
              <th scope="row">{t("rotation.fieldWater")}</th>
              <td>
                <span className="compare-value-stack">
                  <strong>
                    {waterLabel} · {t(`season.${setup.planningSeason}`)}
                  </strong>
                  <span className="compare-muted">{t("compare.waterNote")}</span>
                </span>
              </td>
              <td>
                <span className="compare-value-stack">
                  <strong>
                    {waterLabel} · {t(`season.${setup.planningSeason}`)}
                  </strong>
                  <span className="compare-muted">{t("compare.waterNote")}</span>
                </span>
              </td>
            </tr>
            <tr>
              <th scope="row">{t("rotation.fieldMarket")}</th>
              <td>{renderMarket(aMarket)}</td>
              <td>{renderMarket(bMarket)}</td>
            </tr>
            <tr>
              <th scope="row">{t("rotation.fieldChecks")}</th>
              <td>{renderChecks(aAnalysis, aTiming, Boolean(aCrop))}</td>
              <td>{renderChecks(bAnalysis, bTiming, Boolean(bCrop))}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="comparison-footnote">
        <Info size={14} aria-hidden="true" />
        {t("rotation.evidenceMarket")}
      </p>
    </div>
  );
}
