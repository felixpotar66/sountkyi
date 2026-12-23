import { Button } from "@/features/farming/ui/button";
import { AlertTriangle, ArrowLeftRight, Check, Info, RotateCcw } from "lucide-react";
import { CROP_ORDER, hasSeasonWindow } from "../../data/crops";
import { useI18n } from "../../lib/useI18n";
import { analyzeSequence } from "../../lib/scenario";
import type {
  CropWindow,
  FarmSetup,
  ScenarioCrop,
  ScenarioEntry,
  ScenarioState,
} from "../../types";
import { ComparisonTable } from "./ComparisonTable";

function warningNote(
  note: { key: string; params?: Record<string, string | number> | undefined },
  text: (note: { key: string; params?: Record<string, string | number> | undefined }) => string,
) {
  return text(note);
}

export function ScenarioEditor({
  scenario,
  setup,
  currentWindow,
  suggestedCrop,
  now,
  onUpdate,
  onReset,
}: {
  scenario: ScenarioState;
  setup: FarmSetup;
  currentWindow: CropWindow | undefined;
  suggestedCrop?: ScenarioCrop | undefined;
  now: Date;
  onUpdate: (side: "a" | "b", index: number, crop: ScenarioCrop) => void;
  onReset: () => void;
}) {
  const { t, cropName, seasonWithYear, noteText, formatNumber } = useI18n();
  const analysisA = analyzeSequence(scenario.a);
  const analysisB = analyzeSequence(scenario.b);

  const renderTimeline = (side: "a" | "b", entries: ScenarioEntry[]) => {
    const analysis = side === "a" ? analysisA : analysisB;
    const title = side === "a" ? t("rotation.baselineTimeline") : t("rotation.selectedTimeline");
    return (
      <div className={`scenario-column scenario-column--${side}`}>
        <div className="scenario-column-head">
          <div>
            <span className="scenario-letter" aria-hidden="true">
              {side === "a" ? "A" : "B"}
            </span>
            <h3>{title}</h3>
          </div>
          {analysis.warnings.length > 0 && (
            <span
              className="warning-count"
              aria-label={t("scenario.cautionsCount", {
                count: formatNumber(analysis.warnings.length, 0),
              })}
            >
              <AlertTriangle size={13} aria-hidden="true" />
              {formatNumber(analysis.warnings.length, 0)}
            </span>
          )}
        </div>
        <div className="scenario-rows">
          {entries.map((entry, index) => {
            const entryWarnings = analysis.warnings.filter(
              (warning) => warning.entryIndex === index,
            );
            const label = seasonWithYear(entry.season, entry.year);
            const isSuggested = side === "b" && index === 0 && entry.crop === suggestedCrop;
            return (
              <div className="scenario-row" key={`${side}-${entry.season}-${entry.year}-${index}`}>
                <div className="scenario-row-top">
                  <label htmlFor={`${side}-season-${index}`} className="scenario-season">
                    {label}
                    {isSuggested && (
                      <span className="suggested-pill">{t("scenario.suggested")}</span>
                    )}
                  </label>
                  <select
                    id={`${side}-season-${index}`}
                    className="select-input scenario-select"
                    value={entry.crop}
                    onChange={(event) => onUpdate(side, index, event.target.value as ScenarioCrop)}
                  >
                    <option value="undecided">{t("scenario.undecided")}</option>
                    <option value="fallow">{t("scenario.fallow")}</option>
                    {CROP_ORDER.map((cropOption) => {
                      const hasWindow = hasSeasonWindow(cropOption, entry.season);
                      return (
                        <option key={cropOption} value={cropOption}>
                          {cropName(cropOption)}
                          {hasWindow ? "" : ` — ${t("scenario.noReferenceHint")}`}
                        </option>
                      );
                    })}
                  </select>
                </div>
                {entryWarnings.length > 0 && (
                  <ul className="scenario-row-warnings">
                    {entryWarnings.map((warning, warningIndex) => (
                      <li
                        key={`${warning.note.key}-${warningIndex}`}
                        className={`scenario-warning scenario-warning--${warning.severity}`}
                      >
                        {warning.severity === "info" ? (
                          <Info size={13} aria-hidden="true" />
                        ) : (
                          <AlertTriangle size={13} aria-hidden="true" />
                        )}
                        <span>{warningNote(warning.note, noteText)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
        {analysis.warnings.length === 0 && (
          <p className="scenario-clear-note">
            <Check size={14} aria-hidden="true" />
            {t("rotation.noWarnings")}
          </p>
        )}
      </div>
    );
  };

  return (
    <section className="scenario-editor" aria-labelledby="scenario-title">
      <div className="scenario-head">
        <div>
          <p className="eyebrow">
            <ArrowLeftRight size={15} aria-hidden="true" />
            {t("rotation.scenarioLabel")}
          </p>
          <h2 id="scenario-title">{t("rotation.compareTitle")}</h2>
          <p>{t("rotation.scenarioHint")}</p>
        </div>
        <Button variant="ghost" type="button" className="btn btn-ghost btn-sm" onClick={onReset}>
          <RotateCcw size={15} aria-hidden="true" />
          {t("scenario.reset")}
        </Button>
      </div>

      <div className="scenario-grid">
        {renderTimeline("a", scenario.a)}
        {renderTimeline("b", scenario.b)}
      </div>

      <div className="scenario-assurances">
        <p>
          <Info size={15} aria-hidden="true" />
          {t("rotation.onlyNext")}
        </p>
        <p>
          <Check size={15} aria-hidden="true" />
          {t("scenario.saved")} · {t("rotation.savedNote")}
        </p>
        <p className="fine-print">{t("rotation.editWarning")}</p>
        <p className="fine-print">{t("scenario.manualWarning")}</p>
      </div>

      <ComparisonTable scenario={scenario} setup={setup} currentWindow={currentWindow} now={now} />
    </section>
  );
}
