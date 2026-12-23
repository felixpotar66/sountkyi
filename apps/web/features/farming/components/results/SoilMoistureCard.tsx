import { Button } from "@/features/farming/ui/button";
import {
  CalendarDays,
  CheckCircle2,
  Droplets,
  ExternalLink,
  RefreshCw,
  Sprout,
  TrendingUp,
  Trees,
  Waves,
} from "lucide-react";
import { soilAdvice } from "../../lib/soil-moisture";
import type { SoilState } from "../../lib/useSoilMoisture";
import { useI18n } from "../../lib/useI18n";

const pct = (v: number | null) => (v === null ? "—" : `${Math.round(v * 100)}%`);

function stableWetness(latestVal: number | null, avg7: number | null): { value: number | null; smoothed: boolean } {
  // Guard against single-day saturated cell artifacts (e.g. 1.0 fill/water spike) during drier weeks.
  if (latestVal !== null && latestVal >= 0.99 && avg7 !== null && avg7 < 0.85) {
    return { value: avg7, smoothed: true };
  }
  return { value: latestVal ?? avg7, smoothed: false };
}

export function SoilMoistureCard({ soil, onRefresh }: { soil: SoilState; onRefresh: () => void }) {
  const { t, language } = useI18n();
  const state = soil;

  return (
    <section className="soil-card" aria-labelledby="soil-title">
      <div className="soil-card__head">
        <div className="soil-card__title">
          <span className="soil-card__icon">
            <Droplets size={21} aria-hidden="true" />
          </span>
          <div>
            <h2 id="soil-title">{t("soil.title")}</h2>
            <p>
              {t("soil.subtitle")}
              {state.status === "ok" && state.source === "regional-cache"
                ? language === "my"
                  ? " · သိမ်းထားသော ဒေသ ERA5/POWER ပျမ်းမျှ"
                  : " · Cached · Regional ERA5"
                : ""}
            </p>
          </div>
        </div>
        <Button
          variant="outline"
          type="button"
          className="soil-card__refresh"
          onClick={onRefresh}
          disabled={state.status === "loading"}
        >
          <RefreshCw
            size={14}
            className={state.status === "loading" ? "spin" : ""}
            aria-hidden="true"
          />{" "}
          {t("soil.refresh")}
        </Button>
      </div>
      <p className="soil-card__note">{t("soil.note")}</p>
      {state.status === "loading" && (
        <p className="soil-card__message" role="status">
          {t("soil.loading")}
        </p>
      )}
      {state.status === "error" && (
        <p className="soil-card__message soil-card__message--error" role="status">
          {t("soil.error")}
        </p>
      )}
      {state.status === "ok" && (() => {
        const surface = stableWetness(state.a.latest?.top ?? null, state.a.avg7Top);
        const root = stableWetness(state.a.latest?.root ?? null, state.a.avg7Root);
        const isRegionalCache = state.source === "regional-cache";
        return (
        <>
          <div className="soil-card__grid">
            <div className="soil-stat soil-stat--surface">
              <span>
                <Sprout size={18} aria-hidden="true" />
                {t("soil.surface")}
              </span>
              <strong>{pct(surface.value)}</strong>
            </div>
            <div className="soil-stat soil-stat--root">
              <span>
                <Trees size={18} aria-hidden="true" />
                {t("soil.root")}
              </span>
              <strong>{pct(root.value)}</strong>
            </div>
            <div className="soil-stat soil-stat--trend">
              <span>
                <TrendingUp size={18} aria-hidden="true" />
                {t("soil.trend")}
              </span>
              <strong>{t(`soil.trend.${state.a.trend}`)}</strong>
            </div>
            <div className={`soil-stat soil-stat--risk soil-stat--${state.a.stress}`}>
              <span>
                <Waves size={18} aria-hidden="true" />
                {t("soil.stress")}
              </span>
              <strong>{t(`soil.stress.${state.a.stress}`)}</strong>
            </div>
          </div>
          <p className="soil-card__muted">
            <CalendarDays size={15} aria-hidden="true" />
            <span>
              {isRegionalCache
                ? `${language === "my" ? "သိမ်းထားသော ဒေသ ပျမ်းမျှ" : "Cached · Regional ERA5"}${state.regionName ? ` (${state.regionName})` : ""}`
                : `${t("soil.date")}: ${state.a.latest?.date ?? "—"}`}{" "}
              · {t("soil.readings7", { count: state.a.validDays7 })} · {t("soil.scaleNote")}
              {surface.smoothed || root.smoothed
                ? language === "my"
                  ? " (၇ ရက်ပျမ်းမျှ)"
                  : " (7-day mean)"
                : ""}
            </span>
          </p>
          <div className="soil-card__advice">
            <h3>
              <Sprout size={18} aria-hidden="true" />
              {t("soil.adviceTitle")}
            </h3>
            <ul>
              {soilAdvice(state.a, language).map((s) => (
                <li key={s}>
                  <CheckCircle2 size={16} aria-hidden="true" />
                  <span>{s}</span>
                </li>
              ))}
            </ul>
          </div>
        </>
        );
      })()}
      <p className="soil-card__source">
        {t("common.source")}: NASA POWER daily GWETTOP / GWETROOT (GEOS-IT) ·{" "}
        <a href="https://power.larc.nasa.gov/docs/" target="_blank" rel="noreferrer">
          NASA POWER <ExternalLink size={11} />
        </a>{" "}
        · {t("soil.smapNote")}
      </p>
    </section>
  );
}
