import { Button } from "@/features/farming/ui/button";
import {
  AlertTriangle,
  CalendarDays,
  CloudRain,
  Database,
  ArrowDownRight,
  ArrowUpRight,
  ExternalLink,
  Info,
  RefreshCw,
  Satellite,
  Thermometer,
} from "lucide-react";
import { formatIsoDate, formatMonthKey, monthName } from "../../lib/dates";
import { useI18n } from "../../lib/useI18n";
import type { NasaClimate, RainfallMonth } from "../../types";
import { SOURCES } from "../../data/sources";

function statusKey(status: NasaClimate["status"]): string {
  if (status === "live") return "results.statusLive";
  if (status === "cached") return "results.statusCached";
  if (status === "loading") return "results.statusLoadingShort";
  return "results.statusUnavailable";
}

function statusTone(status: NasaClimate["status"]): string {
  if (status === "live") return "live";
  if (status === "cached") return "cached";
  if (status === "loading") return "loading";
  return "unavailable";
}

function RainChart({ months }: { months: RainfallMonth[] }) {
  const { t, language, formatNumber: number, formatYear } = useI18n();
  const width = 560;
  const height = 250;
  const padding = { top: 22, right: 12, bottom: 42, left: 42 };
  const plotWidth = width - padding.left - padding.right;
  const plotHeight = height - padding.top - padding.bottom;
  const maxValue = Math.max(
    1,
    ...months.flatMap((month) => [month.rainfallMm, month.historicRainfallMm ?? 0]),
  );
  const groupWidth = plotWidth / Math.max(1, months.length);
  const barWidth = Math.min(28, groupWidth * 0.24);

  return (
    <div className="rain-chart">
      <div className="rain-chart-legend" aria-hidden="true">
        <span>
          <i className="legend-recent" />
          {t("results.chartLegendRecent")}
        </span>
        <span>
          <i className="legend-historic" />
          {t("results.chartLegendHistoric")}
        </span>
      </div>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="rain-chart-svg"
        role="img"
        aria-label={t("results.chartTitle")}
      >
        <defs>
          <pattern
            id="historic-hatch"
            width="6"
            height="6"
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <rect width="6" height="6" fill="var(--border)" />
            <line x1="0" y1="0" x2="0" y2="6" stroke="var(--border)" strokeWidth="2" />
          </pattern>
        </defs>
        <line
          x1={padding.left}
          y1={padding.top + plotHeight}
          x2={width - padding.right}
          y2={padding.top + plotHeight}
          stroke="var(--border)"
          strokeWidth="1"
        />
        {[0.5, 1].map((fraction) => (
          <line
            key={fraction}
            x1={padding.left}
            y1={padding.top + plotHeight * (1 - fraction)}
            x2={width - padding.right}
            y2={padding.top + plotHeight * (1 - fraction)}
            stroke="var(--border)"
            strokeWidth="1"
            strokeDasharray="3 4"
          />
        ))}
        <text
          x={padding.left - 7}
          y={padding.top + 4}
          textAnchor="end"
          className="chart-axis-label"
        >
          {number(maxValue, 0)}
        </text>
        <text
          x={padding.left - 7}
          y={padding.top + plotHeight + 4}
          textAnchor="end"
          className="chart-axis-label"
        >
          0
        </text>
        {months.map((month, index) => {
          const center = padding.left + groupWidth * index + groupWidth / 2;
          const recentHeight = (month.rainfallMm / maxValue) * plotHeight;
          const historic = month.historicRainfallMm;
          const historicHeight = historic === null ? 0 : (historic / maxValue) * plotHeight;
          return (
            <g key={`${month.year}-${month.month}`}>
              <title>
                {t("results.chartValue", {
                  month: `${monthName(month.month, language)} ${formatYear(month.year)}`,
                  recent: number(month.rainfallMm, 0),
                  historic: historic === null ? t("common.noData") : number(historic, 0),
                })}
              </title>
              <rect
                x={center - barWidth - 3}
                y={padding.top + plotHeight - recentHeight}
                width={barWidth}
                height={Math.max(1, recentHeight)}
                rx="3"
                fill="var(--primary)"
              />
              {historic !== null && (
                <rect
                  x={center + 3}
                  y={padding.top + plotHeight - historicHeight}
                  width={barWidth}
                  height={Math.max(1, historicHeight)}
                  rx="3"
                  fill="url(#historic-hatch)"
                  stroke="var(--border)"
                  strokeWidth="0.5"
                />
              )}
              <text
                x={center}
                y={padding.top + plotHeight + 17}
                textAnchor="middle"
                className="chart-month-label"
              >
                {monthName(month.month, language)}
              </text>
              <text
                x={center}
                y={padding.top + plotHeight + 29}
                textAnchor="middle"
                className="chart-axis-label"
              >
                {formatYear(month.year)}
              </text>
            </g>
          );
        })}
      </svg>
      <details className="chart-data">
        <summary>{t("results.chartTable")}</summary>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">{t("results.chartMonth")}</th>
                <th scope="col">{t("results.chartRecent")}</th>
                <th scope="col">{t("results.chartHistoric")}</th>
              </tr>
            </thead>
            <tbody>
              {months.map((month) => (
                <tr key={`${month.year}-${month.month}-row`}>
                  <th scope="row">
                    {monthName(month.month, language)} {formatYear(month.year)}
                  </th>
                  <td>{number(month.rainfallMm, 0)}</td>
                  <td>
                    {month.historicRainfallMm === null ? "—" : number(month.historicRainfallMm, 0)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}

export function ClimateCard({
  climate,
  refreshing,
  onRefresh,
}: {
  climate: NasaClimate;
  refreshing: boolean;
  onRefresh: () => void;
}) {
  const { t, language, formatNumber: number } = useI18n();
  const monthly = climate.monthly;
  const loading = climate.status === "loading" && !monthly;
  const unavailable = climate.status === "unavailable" || !monthly;
  const anomaly =
    monthly?.historicRainNormalMm && monthly.historicRainNormalMm > 0
      ? ((monthly.recentRainTotalMm - monthly.historicRainNormalMm) /
          monthly.historicRainNormalMm) *
        100
      : null;
  const tempDiff =
    monthly?.recentTempMeanC !== null &&
    monthly?.recentTempMeanC !== undefined &&
    monthly?.historicTempNormalC !== null &&
    monthly?.historicTempNormalC !== undefined
      ? monthly.recentTempMeanC - monthly.historicTempNormalC
      : null;
  const latestImerg = climate.imerg;
  const imergIncompleteLater = climate.imergMonths?.filter(
    (month) => !month.complete && (!latestImerg || month.month > latestImerg.month),
  );

  return (
    <section
      className={`climate-card card ${loading ? "is-loading" : ""}`}
      aria-labelledby="climate-title"
    >
      <div className="climate-head">
        <div className="climate-title-group">
          <span className="climate-icon">
            <Satellite size={20} aria-hidden="true" />
          </span>
          <div>
            <p className="eyebrow">{t("results.climateTitle")}</p>
            <h2 id="climate-title">{t("results.climateSubtitle")}</h2>
          </div>
        </div>
        <div className="climate-head-actions">
          <span className={`status-badge status-badge--${statusTone(climate.status)}`}>
            <span className="status-dot" aria-hidden="true" />
            {t(statusKey(climate.status))}
          </span>
          <Button
            variant="ghost"
            type="button"
            className="btn btn-ghost btn-sm climate-refresh"
            onClick={onRefresh}
            disabled={refreshing}
          >
            <RefreshCw size={15} className={refreshing ? "spin" : ""} aria-hidden="true" />
            {refreshing
              ? t("results.retrying")
              : climate.status === "unavailable"
                ? t("results.retry")
                : t("results.refresh")}
          </Button>
        </div>
      </div>

      {loading && (
        <div className="climate-loading" role="status">
          <div className="skeleton" style={{ height: 34, width: "42%" }} />
          <div className="skeleton" style={{ height: 90, width: "100%" }} />
          <span>{t("results.climateLoading")}</span>
        </div>
      )}

      {!loading && unavailable && (
        <div className="climate-unavailable">
          <div className="climate-unavailable-icon">
            <AlertTriangle size={26} aria-hidden="true" />
          </div>
          <div>
            <h3>{t("results.weatherUnavailableTitle")}</h3>
            <p>{t("results.unavailableBody")}</p>
            {climate.errorCode && (
              <p className="fine-print">{t(`nasa.error.${climate.errorCode}`)}</p>
            )}
          </div>
          <Button
            variant="ghost"
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={onRefresh}
            disabled={refreshing}
          >
            <RefreshCw size={15} className={refreshing ? "spin" : ""} aria-hidden="true" />
            {t("results.retry")}
          </Button>
        </div>
      )}

      {!loading && monthly && (
        <>
          <div className="climate-grid">
            <div className="climate-metrics">
              <div className="climate-metric climate-metric--rain">
                <div className="metric-topline">
                  <CloudRain size={17} aria-hidden="true" />
                  <span>
                    {t("results.rainRecent", { count: number(monthly.recentMonths.length, 0) })}
                  </span>
                </div>
                <strong className="metric-value">
                  {number(monthly.recentRainTotalMm, 0)}
                  <small>{t("common.mm")}</small>
                </strong>
                <span className="metric-sub">
                  {t("results.rainCompare")}:{" "}
                  {monthly.historicRainNormalMm === null
                    ? t("common.noData")
                    : `${number(monthly.historicRainNormalMm, 0)} ${t("common.mm")}`}
                </span>
                <p
                  className={`metric-anomaly ${anomaly !== null && anomaly >= 0 ? "is-above" : "is-below"}`}
                >
                  {anomaly !== null &&
                    (anomaly >= 0 ? (
                      <ArrowUpRight size={17} aria-hidden="true" />
                    ) : (
                      <ArrowDownRight size={17} aria-hidden="true" />
                    ))}
                  {anomaly === null
                    ? t("results.rainAnomalyNa")
                    : t("results.rainAnomaly", {
                        percent: number(Math.abs(anomaly), 0),
                        direction:
                          anomaly >= 0 ? t("results.directionAbove") : t("results.directionBelow"),
                      })}
                </p>
              </div>
              <div className="climate-metric climate-metric--temp">
                <div className="metric-topline">
                  <Thermometer size={17} aria-hidden="true" />
                  <span>{t("results.tempRecent")}</span>
                </div>
                <strong className="metric-value">
                  {monthly.recentTempMeanC === null ? "—" : number(monthly.recentTempMeanC, 1)}
                  <small>{t("common.celsius")}</small>
                </strong>
                <span className="metric-sub">
                  {t("results.tempNormal")}:{" "}
                  {monthly.historicTempNormalC === null
                    ? t("common.noData")
                    : `${number(monthly.historicTempNormalC, 1)} ${t("common.celsius")}`}
                </span>
                <p
                  className={`metric-anomaly ${tempDiff !== null && tempDiff >= 0 ? "is-above" : "is-below"}`}
                >
                  {tempDiff !== null &&
                    (tempDiff >= 0 ? (
                      <ArrowUpRight size={17} aria-hidden="true" />
                    ) : (
                      <ArrowDownRight size={17} aria-hidden="true" />
                    ))}
                  {tempDiff === null
                    ? t("results.tempDiffNa")
                    : t("results.tempDiff", {
                        diff: number(Math.abs(tempDiff), 1),
                        direction:
                          tempDiff >= 0 ? t("results.directionAbove") : t("results.directionBelow"),
                      })}
                </p>
              </div>
            </div>
            <div className="climate-chart-panel">
              <div className="chart-heading">
                <h3>{t("results.chartTitle")}</h3>
                <span className="fine-print">{t("results.liveNote")}</span>
              </div>
              {monthly.recentMonths.length > 0 ? (
                <RainChart months={monthly.recentMonths} />
              ) : (
                <p className="fine-print">{t("results.chartNoData")}</p>
              )}
            </div>
          </div>

          <div className="climate-source-row">
            <span className="source-chip">
              <Database size={14} aria-hidden="true" />
              {t("results.powerSource")}
            </span>
            <span className="source-chip">
              <CalendarDays size={14} aria-hidden="true" />
              {t("results.dataRange")}: {formatMonthKey(monthly.dataStart, language)} –{" "}
              {formatMonthKey(monthly.dataEnd, language)}
            </span>
            <span className="source-chip">
              {t("results.resolution")}: {t("results.resolutionPower")}
            </span>
            <span className="source-chip">
              {t("results.retrieved")}:{" "}
              {climate.retrievalDate
                ? formatIsoDate(climate.retrievalDate.slice(0, 10), language)
                : "—"}
            </span>
          </div>

          {(climate.status === "cached" ||
            climate.errorCode ||
            climate.source === "demo-snapshot") && (
            <div className="climate-notices">
              {climate.source === "demo-snapshot" ? (
                <p className="climate-cache-note">
                  <Info size={15} aria-hidden="true" />
                  {t("results.demoSnapshotNote")}
                </p>
              ) : climate.status === "cached" ? (
                <p className="climate-cache-note">
                  <Info size={15} aria-hidden="true" />
                  {t("results.cachedNote")}
                </p>
              ) : null}
              {climate.errorCode && climate.errorCode !== "imerg-unavailable" && (
                <p className="climate-cache-note climate-cache-note--warning">
                  <AlertTriangle size={15} aria-hidden="true" />
                  {t(`nasa.error.${climate.errorCode}`)}
                </p>
              )}
            </div>
          )}

          <div className="imerg-block">
            <div className="imerg-head">
              <div>
                <span className="imerg-icon">
                  <CloudRain size={16} aria-hidden="true" />
                </span>
                <h3>{t("results.imergTitle")}</h3>
              </div>
              <span className="fine-print">
                {t("results.resolution")}: {t("results.resolutionImerg")}
              </span>
            </div>
            {latestImerg ? (
              <div className="imerg-latest">
                <div>
                  <strong>{formatMonthKey(latestImerg.month, language)}</strong>
                  <span className="imerg-status">
                    {t("results.imergTotal", {
                      total:
                        latestImerg.totalMm === null
                          ? t("common.noData")
                          : number(latestImerg.totalMm, 1),
                      valid: number(latestImerg.validDays, 0),
                      days: number(latestImerg.daysInMonth, 0),
                    })}
                  </span>
                </div>
                <span className={`pill ${latestImerg.complete ? "" : "pill--sun"}`}>
                  {latestImerg.complete ? t("results.imergComplete") : t("results.imergIncomplete")}
                </span>
              </div>
            ) : (
              <p className="fine-print">{t("results.imergNone")}</p>
            )}
            {climate.imergMonths && climate.imergMonths.length > 1 && (
              <details className="imerg-details">
                <summary>{t("results.imergMonthsTitle")}</summary>
                <ul>
                  {climate.imergMonths.map((month) => (
                    <li key={month.month}>
                      <span>{formatMonthKey(month.month, language)}</span>
                      <span>
                        {month.totalMm === null
                          ? t("common.noData")
                          : `${number(month.totalMm, 1)} ${t("common.mm")}`}{" "}
                        · {number(month.validDays, 0)}/{number(month.daysInMonth, 0)}{" "}
                        {t("common.days")}
                      </span>
                      <span
                        className={`imerg-mini-status ${month.complete ? "is-complete" : "is-incomplete"}`}
                      >
                        {month.complete ? t("results.imergComplete") : t("results.imergIncomplete")}
                      </span>
                    </li>
                  ))}
                </ul>
              </details>
            )}
            {imergIncompleteLater && imergIncompleteLater.length > 0 && (
              <p className="fine-print imerg-note">
                {t("results.imergIncomplete")}:{" "}
                {imergIncompleteLater
                  .map(
                    (month) =>
                      `${formatMonthKey(month.month, language)} (${number(month.validDays, 0)}/${number(month.daysInMonth, 0)})`,
                  )
                  .join(" · ")}
              </p>
            )}
            <p className="fine-print imerg-note">{t("results.imergNote")}</p>
            {climate.errorCode === "imerg-unavailable" && (
              <p className="fine-print climate-cache-note--warning">
                {t("results.weatherPartial")}
              </p>
            )}
          </div>

          <details className="disclosure climate-details">
            <summary>{t("results.climateDetails")}</summary>
            <div className="disclosure-body">
              <p>{t("results.dataDetailsNote")}</p>
              <dl className="source-dl">
                <div>
                  <dt>{t("common.source")}</dt>
                  <dd>
                    <a href={SOURCES.power.docsUrl} target="_blank" rel="noreferrer noopener">
                      {SOURCES.power.title}
                      <ExternalLink size={12} aria-hidden="true" />
                    </a>
                  </dd>
                </div>
                <div>
                  <dt>{t("results.dataRange")}</dt>
                  <dd>
                    {formatMonthKey(monthly.dataStart, language)} –{" "}
                    {formatMonthKey(monthly.dataEnd, language)}
                  </dd>
                </div>
                <div>
                  <dt>{t("results.retrieved")}</dt>
                  <dd>
                    {climate.retrievalDate
                      ? formatIsoDate(climate.retrievalDate.slice(0, 10), language)
                      : "—"}
                  </dd>
                </div>
                <div>
                  <dt>{t("results.imergTitle")}</dt>
                  <dd>
                    <a href={SOURCES.imerg.gpmUrl} target="_blank" rel="noreferrer noopener">
                      {SOURCES.imerg.title}
                      <ExternalLink size={12} aria-hidden="true" />
                    </a>
                  </dd>
                </div>
                <div>
                  <dt>{t("results.resolution")}</dt>
                  <dd>
                    {t("results.resolutionPower")} · {t("results.resolutionImerg")}
                  </dd>
                </div>
                {climate.monthlyRequestedRange && (
                  <div>
                    <dt>{t("rotation.evidenceRequested")}</dt>
                    <dd>
                      {climate.monthlyRequestedRange.start} – {climate.monthlyRequestedRange.end}
                      {climate.imergRequestedRange
                        ? ` · IMERG ${formatIsoDate(
                            `${climate.imergRequestedRange.start.slice(0, 4)}-${climate.imergRequestedRange.start.slice(4, 6)}-${climate.imergRequestedRange.start.slice(6, 8)}`,
                            language,
                          )} – ${formatIsoDate(
                            `${climate.imergRequestedRange.end.slice(0, 4)}-${climate.imergRequestedRange.end.slice(4, 6)}-${climate.imergRequestedRange.end.slice(6, 8)}`,
                            language,
                          )}`
                        : ""}
                    </dd>
                  </div>
                )}
                {climate.gridCell && (
                  <div>
                    <dt>{t("results.gridCell")}</dt>
                    <dd>{climate.gridCell}°</dd>
                  </div>
                )}
                <div>
                  <dt>{t("results.imergNote")}</dt>
                  <dd>{t("results.unitNote")}</dd>
                </div>
              </dl>
            </div>
          </details>
        </>
      )}
    </section>
  );
}
