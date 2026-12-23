import {
  AlertTriangle,
  ArrowRight,
  CalendarDays,
  Compass,
  Lightbulb,
  ShoppingBasket,
} from "lucide-react";
import { Link } from "@/features/farming/navigation";
import { getMarketReference, isMarketFresh } from "../../data/market";
import { formatIsoDate, formatPriceRange, formatWindow } from "../../lib/dates";
import {
  isComparableUnit,
  normalizePriceRangeToTonne,
  type NormalizedTonneRange,
} from "../../lib/market-units";
import { useI18n } from "../../lib/useI18n";
import type { FarmSetup, NoteRef, RotationPlan } from "../../types";
import { CropIllustration } from "../CropIllustration";
import { Tags, TimingBadge } from "../ui";

const CAUTION_PRIORITY = [
  "caution.timingConflict",
  "caution.timingCheck",
  "caution.timingUnavailable",
  "caution.rainfedSummer",
  "caution.noReferenceWindow",
  "caution.broadHarvest",
  "caution.repeatCrop",
  "caution.sameFamily",
  "caution.oldCropMarket",
  "caution.marketStale",
  "caution.noMarket",
];

function primaryCaution(plan: RotationPlan): NoteRef | undefined {
  for (const key of CAUTION_PRIORITY) {
    const match = plan.cautions.find((caution) => caution.key === key);
    if (match) return match;
  }
  return plan.cautions[0];
}

export function RotationCard({
  plan,
  setup,
  label,
  now,
}: {
  plan: RotationPlan;
  setup: FarmSetup;
  label: string;
  now: Date;
}) {
  const { t, language, noteText, cropName, windowLabel } = useI18n();
  const currentCrop = setup.currentCrop;
  const artCrop =
    plan.kind === "crop" && plan.cropId
      ? plan.cropId
      : plan.kind === "fallow"
        ? "fallow"
        : "undecided";
  const market = plan.cropId ? getMarketReference(plan.cropId) : undefined;
  // Cross-crop comparability: viss/ton normalize to MMK/tonne; baskets never do.
  const tonne: NormalizedTonneRange | null = market ? normalizePriceRangeToTonne(market) : null;
  const comparable = market ? isComparableUnit(market.unit) : false;
  const fresh = market ? isMarketFresh(market, now) : false;
  const caution = primaryCaution(plan);
  const reason = plan.reasons[0];
  const proposedLabel =
    plan.kind === "crop" && plan.cropId
      ? cropName(plan.cropId)
      : plan.kind === "fallow"
        ? t("results.fallow")
        : t("results.undecided");
  const variantClass =
    plan.key === "baseline"
      ? "rotation-card--baseline"
      : plan.key === "alt-1"
        ? "rotation-card--alt1"
        : plan.key === "alt-2"
          ? "rotation-card--alt2"
          : "rotation-card--custom";

  return (
    <article className={`rotation-card ${variantClass}`}>
      <div className="rotation-card-head">
        <div>
          <p className="rotation-label">{label}</p>
          <h3>{proposedLabel}</h3>
        </div>
        {plan.kind === "crop" && <TimingBadge status={plan.timing.status} short />}
      </div>

      <div className="rotation-flow">
        <div className="rotation-crop">
          <CropIllustration crop={currentCrop} size="md" />
          <strong>{cropName(currentCrop)}</strong>
        </div>
        <span className="rotation-arrow" aria-hidden="true">
          <ArrowRight size={20} />
        </span>
        <div className="rotation-crop rotation-crop--next">
          <CropIllustration crop={artCrop} size="md" />
          <strong>{proposedLabel}</strong>
        </div>
      </div>

      <details className="rotation-more">
        <summary>{t("rotation.seeMore")}</summary>
        <Tags tags={plan.tags} />

        {plan.kind === "crop" && plan.windows.length > 0 && (
          <div className="rotation-windows">
            <span className="mini-heading">{t("results.referenceWindows")}</span>
            <div className="window-list">
              {plan.windows.map((window) => (
                <div key={window.id} className="window-row">
                  <span className="window-variant">{windowLabel(window)}</span>
                  <span className="window-dates">
                    {t("results.sowing")}: {formatWindow(window.sow, language)}
                    <br />
                    {t("results.harvest")}: {formatWindow(window.harvest, language)}
                  </span>
                </div>
              ))}
            </div>
            {plan.windows.some((window) => window.broadHarvest) && (
              <p className="broad-note">
                <AlertTriangle size={13} aria-hidden="true" />
                {t("caution.broadHarvest", { crop: cropName(plan.cropId ?? currentCrop) })}
              </p>
            )}
          </div>
        )}

        {plan.kind === "crop" && plan.windows.length === 0 && (
          <p className="rotation-no-window">{t("rotation.noWindow")}</p>
        )}

        <div className="card-notes">
          {reason && (
            <div className="card-note card-note--reason">
              <Lightbulb size={17} aria-hidden="true" />
              <div>
                <span className="mini-heading">{t("results.reasonLabel")}</span>
                <p>{noteText(reason)}</p>
              </div>
            </div>
          )}
          {caution && (
            <div className="card-note card-note--caution">
              <AlertTriangle size={17} aria-hidden="true" />
              <div>
                <span className="mini-heading">{t("results.cautionLabel")}</span>
                <p>{noteText(caution)}</p>
              </div>
            </div>
          )}
        </div>
      </details>

      <div className="rotation-market">
        {market ? (
          <>
            <span className="market-mini-icon">
              <ShoppingBasket size={15} aria-hidden="true" />
            </span>
            <div>
              <strong>
                {formatPriceRange(market.priceMin, market.priceMax, language, 0)} {t("common.kyat")}{" "}
                / {t(`units.${market.unit}`)}
              </strong>
              {tonne && (
                <span className="market-normalized">
                  {t("market.approxTonne", {
                    amount: formatPriceRange(tonne.min, tonne.max, language, 0),
                  })}
                </span>
              )}
              {market && !comparable && (
                <span className="market-normalized">{t("market.unitNotComparable")}</span>
              )}
              <span>
                <CalendarDays size={12} aria-hidden="true" />{" "}
                {formatIsoDate(market.priceDate, language)}
                {" · "}
                {market.vintage
                  ? t("market.oldShort")
                  : fresh
                    ? t("market.freshShort")
                    : t("market.staleShort")}
              </span>
            </div>
          </>
        ) : (
          <span className="market-none">
            <ShoppingBasket size={15} aria-hidden="true" />
            {plan.cropId ? t("results.noMarket") : t("results.marketNone")}
          </span>
        )}
      </div>

      <Link to={`/rotation/${plan.key}`} className="btn btn-secondary rotation-cta">
        {t("results.viewRotation")}
        <ArrowRight size={17} aria-hidden="true" />
      </Link>
    </article>
  );
}

export function BuildOwnCard({
  rainfedSummerBlocked,
  hasOneAlternative,
}: {
  rainfedSummerBlocked: boolean;
  hasOneAlternative: boolean;
}) {
  const { t } = useI18n();
  return (
    <article className="rotation-card rotation-card--build">
      <div className="build-own-icon">
        <Compass size={26} aria-hidden="true" />
      </div>
      <p className="rotation-label">{t("results.altUnavailable")}</p>
      <h3>{t("results.buildOwn")}</h3>
      <p className="build-own-body">{t("results.buildOwnBody")}</p>
      {rainfedSummerBlocked && (
        <div className="build-own-warning">
          <AlertTriangle size={16} aria-hidden="true" />
          <span>{t("results.buildOwnSummer")}</span>
        </div>
      )}
      {hasOneAlternative && <p className="fine-print">{t("results.altUnavailableBody")}</p>}
      <Link to="/rotation/custom" className="btn btn-primary rotation-cta">
        {t("results.buildOwn")}
        <ArrowRight size={17} aria-hidden="true" />
      </Link>
    </article>
  );
}
