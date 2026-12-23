import {
  AlertTriangle,
  CalendarDays,
  ExternalLink,
  Info,
  ShoppingBasket,
  Store,
} from "lucide-react";
import { MARKET_SOURCE_LINKS, getMarketReference, isMarketFresh } from "../../data/market";
import { formatIsoDate, formatPriceRange } from "../../lib/dates";
import { useI18n } from "../../lib/useI18n";
import type { CropId, LocalMarketNote } from "../../types";

export function MarketReferenceCard({
  cropId,
  localMarket,
  now,
}: {
  cropId?: CropId | undefined;
  localMarket?: LocalMarketNote | undefined;
  now: Date;
}) {
  const { t, language, cropName } = useI18n();
  const reference = cropId ? getMarketReference(cropId) : undefined;
  const fresh = reference ? isMarketFresh(reference, now) : false;
  const typeLabel = reference
    ? reference.type === "wholesale"
      ? t("rotation.marketWholesale")
      : reference.type === "fob"
        ? t("rotation.marketFob")
        : t("rotation.marketGuaranteed")
    : "";

  return (
    <section className="market-card card" aria-labelledby="market-title">
      <div className="market-card-head">
        <span className="market-head-icon">
          <ShoppingBasket size={19} aria-hidden="true" />
        </span>
        <div>
          <p className="eyebrow">{t("rotation.marketAndCost")}</p>
          <h2 id="market-title">{t("results.marketSnapshot")}</h2>
        </div>
      </div>

      {reference ? (
        <div className="market-reference">
          <div className="market-reference-top">
            <div>
              <span className="market-crop">{cropId ? cropName(cropId) : ""}</span>
              <strong className="market-price">
                {formatPriceRange(reference.priceMin, reference.priceMax, language, 0)}{" "}
                <small>{t("common.kyat")}</small>
              </strong>
              <span className="market-unit">/ {t(`units.${reference.unit}`)}</span>
            </div>
            <span
              className={`pill ${
                reference.vintage ? "pill--terracotta" : fresh ? "" : "pill--outline"
              }`}
            >
              {reference.vintage
                ? t("market.oldShort")
                : fresh
                  ? t("market.freshShort")
                  : t("market.staleShort")}
            </span>
          </div>
          <dl className="market-facts">
            <div>
              <dt>{t("market.market")}</dt>
              <dd>
                {reference.market} · {reference.location}
              </dd>
            </div>
            <div>
              <dt>{t("market.type")}</dt>
              <dd>{typeLabel}</dd>
            </div>
            <div>
              <dt>{t("market.date")}</dt>
              <dd>{formatIsoDate(reference.priceDate, language)}</dd>
            </div>
            {reference.quality && (
              <div>
                <dt>{t("market.quality")}</dt>
                <dd>{reference.quality}</dd>
              </div>
            )}
            {reference.vintage && (
              <div>
                <dt>{t("market.vintage")}</dt>
                <dd>{reference.vintage}</dd>
              </div>
            )}
          </dl>
          <p className="market-note">
            <Info size={14} aria-hidden="true" />
            {t("market.referenceNote")}
          </p>
          {reference.vintage && (
            <p className="market-warning">
              <AlertTriangle size={14} aria-hidden="true" />
              {t("caution.oldCropMarket", { crop: cropId ? cropName(cropId) : "" })}
            </p>
          )}
          {!fresh && !reference.vintage && (
            <p className="market-warning">
              <AlertTriangle size={14} aria-hidden="true" />
              {t("caution.marketStale", { crop: cropId ? cropName(cropId) : "" })}
            </p>
          )}
          <a
            className="market-source-link"
            href={reference.sourceUrl}
            target="_blank"
            rel="noreferrer noopener"
          >
            <Store size={14} aria-hidden="true" />
            {reference.sourceName}
            <ExternalLink size={12} aria-hidden="true" />
          </a>
          <p className="fine-print">{t("market.noConversion")}</p>
        </div>
      ) : (
        <div className="market-empty">
          <p className="market-empty-title">{t("market.none")}</p>
          <p>{t("market.unavailableBody")}</p>
        </div>
      )}

      <div className="market-local">
        <div className="market-local-head">
          <h3>{t("rotation.yourLocalPrice")}</h3>
          <span className="pill pill--outline">{t("market.localNote")}</span>
        </div>
        {localMarket ? (
          <div className="local-price-display">
            <strong>
              {formatPriceRange(localMarket.amount, localMarket.amount, language, 0)}{" "}
              {t("common.kyat")} /{" "}
              {localMarket.unit === "other" && localMarket.otherUnit
                ? localMarket.otherUnit
                : t(`units.${localMarket.unit}`)}
            </strong>
            <span>
              <CalendarDays size={12} aria-hidden="true" />
              {formatIsoDate(localMarket.recordedAt.slice(0, 10), language)}
              {localMarket.buyer ? ` · ${localMarket.buyer}` : ""}
            </span>
            <span>{cropName(localMarket.cropId)}</span>
          </div>
        ) : (
          <p className="fine-print">{t("rotation.noLocalPrice")}</p>
        )}
        <p className="fine-print">{t("setup.localPriceHelp")}</p>
      </div>

      <div className="cost-checklist">
        <h3>{t("rotation.costChecklistTitle")}</h3>
        <ul>
          <li>{t("rotation.costSeed")}</li>
          <li>{t("rotation.costLabor")}</li>
          <li>{t("rotation.costWater")}</li>
          <li>{t("rotation.costEquipment")}</li>
          <li>{t("rotation.costOther")}</li>
        </ul>
        <p className="fine-print">{t("rotation.costNote")}</p>
      </div>

      <details className="market-sources">
        <summary>{t("market.sources")}</summary>
        <ul>
          {MARKET_SOURCE_LINKS.map((link) => (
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
  );
}
