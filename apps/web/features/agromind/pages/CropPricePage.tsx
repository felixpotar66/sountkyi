"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import { useEffect, useMemo, useState } from "react";
import { Button } from "@/features/farming/ui/button";
import { useApp } from "@/features/farming/lib/AppContext";
import { useSearchParams } from "@/features/farming/navigation";
import { atlasIds } from "@/lib/data/places";
import {
  Bean,
  Droplet,
  Flame,
  Sprout as RiceIcon,
  Sun,
} from "lucide-react";
const greenGramPicture = "/data/farmer/img/green-gram.jpg";
import { ChartCard } from "../components/charts/ChartCard";
import { StatCard } from "../components/StatCard";
import {
  ArrowRight,
  Check,
  ChevronDown,
  CircleDollarSign,
  Info,
  MapPin,
  Sparkles,
  Sprout,
  TrendingUp,
} from "../components/icons";
import { CROPS, REGIONS, formatMmk, formatMonthLabel } from "../data/cropPriceDemo";
import type { CropId, RegionId } from "../data/cropPriceDemo";
import { buildPriceForecast } from "../lib/priceForecast";
import {
  WEIGHT_UNIT_OPTIONS,
  VISS_IN_KG,
  formatPriceInUnit,
  weightUnitLabel,
  weightUnitName,
  weightUnitShort,
} from "../lib/priceUnits";
import type { WeightUnit } from "../lib/priceUnits";
import { usePriceI18n } from "../lib/price-locales";

const PriceTrendChart = dynamic(
  () => import("../components/prices/PriceTrendChart").then((module) => module.PriceTrendChart),
  {
    ssr: false,
    loading: () => (
      <div className="chart-loading" role="status">
        Loading price chart…
      </div>
    ),
  },
);

const QUICK_CROPS = [
  { id: "rice", name: "Rice", icon: RiceIcon, color: "var(--agri-strong)", bg: "var(--agri-soft)" },
  { id: "pulses", name: "Pulses", picture: greenGramPicture },
  { id: "onion", name: "Onion", icon: Sun, color: "var(--hazard-strong)", bg: "var(--hazard-soft)" },
  { id: "tomato", name: "Tomato", icon: Flame, color: "var(--critical-strong)", bg: "var(--critical-soft)" },
  { id: "palmOil", name: "Palm oil", icon: Droplet, color: "var(--water)", bg: "var(--water-soft)" },
] satisfies Array<
  | { id: CropId; name: string; picture: string; icon?: undefined; color?: undefined; bg?: undefined }
  | { id: CropId; name: string; icon: typeof Bean; color: string; bg: string; picture?: undefined }
>;

const FARM_CROP_TO_PRICE_CROP: Record<string, CropId> = {
  sesame: "sesame",
  groundnut: "groundnut",
  "green-gram": "greenGram",
  "black-gram": "blackGram",
  chickpea: "chickpea",
  "pigeon-pea": "pulses",
};

const VALID_CROP_IDS = new Set<CropId>(CROPS.map((c) => c.id));
const VALID_REGION_IDS = new Set<RegionId>(REGIONS.map((r) => r.id));

const REAL_LIMITATIONS = [
  "Source observations are WFP monthly retail prices (not farm-gate or wholesale benchmarks).",
  "Historical values are observed WFP series; forward months are modeled projections with 80% uncertainty bands.",
  "Validation uses a 12-month time-ordered holdout selecting the lower-MAPE model (seasonal trend vs seasonal naive).",
  "Prices are calculated on a canonical MMK/kg basis, converted to Viss or kg, and rounded only for display.",
  "Transport, exchange rates, policy changes, quality grades, and buyer negotiations are outside the price model.",
];

const ESTIMATE_LIMITATIONS = [
  "Forward prices are computed by the SountKyi regional seasonal baseline model calibrated to harvest cycles.",
  "Used for crops or regions outside the 36-month live WFP monthly retail series.",
  "The data-source panel lists the available historical coverage and model basis for this crop and region.",
  "Prices are calculated on a canonical MMK/kg basis, converted to Viss or kg, and rounded only for display.",
  "Transport, exchange rates, policy changes, quality grades, and buyer negotiations are outside the price model.",
];

function formatChange(value: number): string {
  return `${value >= 0 ? "+" : ""}${value.toFixed(1)}%`;
}

function DataStatusBadge({
  kind,
  forecastLabel,
  estimateLabel,
}: {
  kind: "real" | "mock";
  forecastLabel: string;
  estimateLabel: string;
}) {
  const real = kind === "real";

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-normal ${
        real
          ? "border-agri/35 bg-agri-soft text-agri-strong"
          : "border-hazard/35 bg-hazard-soft text-hazard-strong"
      }`}
    >
      <span className={`size-1.5 rounded-full ${real ? "bg-agri-strong" : "bg-hazard-strong"}`} />
      {real ? forecastLabel : estimateLabel}
    </span>
  );
}

export function CropPricePage() {
  const {
    t,
    isMy,
    cropLabel,
    regionLabel,
    unitOptionLabel,
    unitName,
    realLimitations,
    estimateLimitations,
  } = usePriceI18n();
  const { activeFarm } = useApp();
  const [searchParams] = useSearchParams();
  const paramCropRaw = searchParams.get("crop");
  const paramRegionRaw = searchParams.get("region");

  const farmRegionId = (() => {
    const code = activeFarm?.regionCode;
    if (!code) return null;
    const mapped = code === "MM-18" ? "mandalay" : atlasIds[code];
    return mapped && VALID_REGION_IDS.has(mapped as RegionId) ? (mapped as RegionId) : null;
  })();
  const farmCropId = activeFarm?.setup?.currentCrop
    ? FARM_CROP_TO_PRICE_CROP[activeFarm.setup.currentCrop] ?? null
    : null;

  const initialCrop: CropId =
    paramCropRaw && VALID_CROP_IDS.has(paramCropRaw as CropId)
      ? (paramCropRaw as CropId)
      : farmCropId ?? "rice";
  const initialRegion: RegionId =
    paramRegionRaw && VALID_REGION_IDS.has(paramRegionRaw as RegionId)
      ? (paramRegionRaw as RegionId)
      : farmRegionId ?? "yangon";

  const [cropId, setCropId] = useState<CropId>(initialCrop);
  const [regionId, setRegionId] = useState<RegionId>(initialRegion);
  const [weightUnit, setWeightUnit] = useState<WeightUnit>("viss");
  const [touchedFilters, setTouchedFilters] = useState(
    Boolean(paramCropRaw || paramRegionRaw),
  );

  // Sync defaults once activeFarm hydrates if the user has not chosen filters yet.
  useEffect(() => {
    if (touchedFilters) return;
    if (farmRegionId) setRegionId(farmRegionId);
    if (farmCropId) setCropId(farmCropId);
  }, [farmRegionId, farmCropId, touchedFilters]);

  const forecast = useMemo(() => buildPriceForecast(cropId, regionId), [cropId, regionId]);

  const isRealData = forecast.dataSource.kind === "real";
  const expectedChangeTone = forecast.expectedChangePercent >= 0 ? "good" : "negative";
  const annualAverageTone = forecast.annualAverageChangePercent >= 0 ? "good" : "negative";
  const limitations = isMy
    ? isRealData
      ? (realLimitations ?? REAL_LIMITATIONS)
      : (estimateLimitations ?? ESTIMATE_LIMITATIONS)
    : isRealData
      ? REAL_LIMITATIONS
      : ESTIMATE_LIMITATIONS;
  const validation = forecast.method.validation;
  const availableRealCoverage = forecast.dataSource.availableRealCoverage;
  const displayCropLabel = cropLabel(forecast.crop.id, forecast.crop.label);
  const displayRegionLabel = regionLabel(forecast.region.id, forecast.region.label);
  const displaySourceName = isRealData ? forecast.dataSource.sourceName : t("estimateSourceName");
  const displaySourceCommodity = isRealData
    ? forecast.dataSource.sourceCommodity
    : t("seasonalProfile");
  const displayPriceType = isRealData ? forecast.dataSource.priceType : t("estimatePriceType");
  const displayRegionNote = isRealData
    ? isMy
      ? `${displayRegionLabel} · ${t("regionNoteWfpMy")}`
      : forecast.dataSource.regionNote
    : isMy
      ? `${displayRegionLabel}${t("seasonalProfileFor")}။`
      : `${t("seasonalProfileFor")} ${displayRegionLabel}.`;
  const displayMethodName = isRealData
    ? forecast.method.name.replace(" (real WFP data)", "")
    : t("estimateMethodName");
  const displayMethodDescription = isRealData
    ? isMy
      ? t("validationSummaryMy")
      : forecast.method.description
    : t("estimateMethodDesc");
  const displayDataStatus = isRealData ? t("sourceHistoryForecast") : t("priceEstimateWord");
  const statusBadge = (
    <DataStatusBadge
      kind={forecast.dataSource.kind}
      forecastLabel={t("forecast")}
      estimateLabel={t("priceEstimate")}
    />
  );

  return (
    <main
      id="main"
      className="crop-market relative z-10 mx-auto w-full max-w-6xl px-5 py-8 sm:px-8 sm:pb-20"
    >
      <section className="market-heading">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-secondary bg-card/70 px-3 py-1 text-[10px] font-bold uppercase tracking-normal text-primary backdrop-blur">
              <span className="size-1.5 rounded-full bg-primary" />
              {t("myanmarMarkets")}
            </div>

            <h1 className="mt-3 text-balance font-sans text-3xl font-bold leading-tight text-foreground">
              {t("cropPrices")}
            </h1>
            <p className="mt-3 max-w-xl text-[15px] leading-7 text-muted-foreground">
              {t("heroSubtitle")}
            </p>
          </div>

          <div className="flex flex-col items-start gap-2.5 sm:items-end">
            {statusBadge}
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card/70 px-3 py-1.5 text-xs font-medium text-muted-foreground backdrop-blur">
              <Check className="size-3.5 text-primary" />
              {t("reference")} · {forecast.referenceMonthLabel}
            </span>
          </div>
        </div>
      </section>

      <section
        aria-labelledby="price-filters-heading"
        className="market-filters mt-6 border-y border-border py-5 sm:py-6"
      >
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-normal text-primary">
              {t("marketSelection")}
            </p>
            <h2
              id="price-filters-heading"
              className="mt-1 font-display text-2xl font-medium tracking-normal text-foreground"
            >
              {t("yourCropMarket")}
            </h2>
          </div>
          <p className="text-[11px] text-muted-foreground">
            {t("referenceMonth")} · {forecast.referenceMonthLabel}
          </p>
        </div>

        <div className="market-crop-shortcuts" aria-label={t("popularCrops")}>
          {QUICK_CROPS.map((crop) => {
            const Icon = crop.icon;
            return (
              <Button
                key={crop.id}
                variant="outline"
                className="market-crop-choice"
                aria-pressed={cropId === crop.id}
                onClick={() => {
                  setTouchedFilters(true);
                  setCropId(crop.id);
                }}
              >
                {crop.picture ? (
                  <Image src={crop.picture} alt="" width={56} height={56} sizes="56px" />
                ) : Icon ? (
                  <span
                    className="grid size-12 shrink-0 place-items-center rounded-md border border-line"
                    style={{ background: crop.bg, color: crop.color }}
                    aria-hidden="true"
                  >
                    <Icon className="size-6" />
                  </span>
                ) : null}
                <span className="min-w-0">
                  <span className="block font-semibold leading-tight">
                    {cropLabel(crop.id, crop.name)}
                  </span>
                  <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-agri-soft px-1.5 py-0.5 text-[10px] font-semibold text-agri-strong">
                    <span className="size-1.5 rounded-full bg-agri-strong" aria-hidden="true" />
                    {t("wfpLiveBadge")}
                  </span>
                </span>
                {cropId === crop.id ? <Check className="market-crop-check" /> : null}
              </Button>
            );
          })}
        </div>

        <div className="mt-4 grid gap-4 sm:grid-cols-3">
          <label className="block min-w-0">
            <span className="text-[10px] font-semibold uppercase tracking-normal text-muted-foreground">
              {t("crop")}
            </span>
            <div className="relative mt-1.5">
              <select
                aria-label={t("crop")}
                value={cropId}
                onChange={(event) => {
                  setTouchedFilters(true);
                  setCropId(event.target.value as CropId);
                }}
                className="w-full truncate whitespace-nowrap rounded-md border border-border bg-card/60 px-3.5 py-2.5 pr-3 text-sm font-medium text-foreground outline-none transition duration-150 hover:border-primary focus:border-primary focus:ring-4 focus:ring-primary/15"
              >
                {CROPS.map((crop) => (
                  <option key={crop.id} value={crop.id}>
                    {cropLabel(crop.id, crop.label)}
                  </option>
                ))}
              </select>
            </div>
          </label>

          <label className="block min-w-0">
            <span className="text-[10px] font-semibold uppercase tracking-normal text-muted-foreground">
              {t("regionOrState")}
            </span>
            <div className="relative mt-1.5">
              <select
                aria-label={t("regionOrState")}
                value={regionId}
                onChange={(event) => {
                  setTouchedFilters(true);
                  setRegionId(event.target.value as RegionId);
                }}
                className="w-full truncate whitespace-nowrap rounded-md border border-border bg-card/60 px-3.5 py-2.5 pr-3 text-sm font-medium text-foreground outline-none transition duration-150 hover:border-primary focus:border-primary focus:ring-4 focus:ring-primary/15"
              >
                {REGIONS.map((region) => (
                  <option key={region.id} value={region.id}>
                    {regionLabel(region.id, region.label)}
                  </option>
                ))}
              </select>
            </div>
          </label>

          <label className="block min-w-0">
            <span className="text-[10px] font-semibold uppercase tracking-normal text-muted-foreground">
              {t("weightUnit")}
            </span>
            <div className="relative mt-1.5">
              <select
                aria-label={t("weightUnit")}
                value={weightUnit}
                onChange={(event) => setWeightUnit(event.target.value as WeightUnit)}
                className="w-full truncate whitespace-nowrap rounded-md border border-border bg-card/60 px-3.5 py-2.5 pr-3 text-sm font-medium text-foreground outline-none transition duration-150 hover:border-primary focus:border-primary focus:ring-4 focus:ring-primary/15"
              >
                {WEIGHT_UNIT_OPTIONS.map((option) => (
                  <option key={option.id} value={option.id}>
                    {unitOptionLabel(option.id)}
                  </option>
                ))}
              </select>
            </div>
            <span className="mt-1 block text-[10px] text-muted-foreground">
              1 Viss = {VISS_IN_KG} kg
            </span>
          </label>

          <div className="sm:col-span-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-border pt-3">
            <p className="flex shrink-0 items-center gap-1.5 whitespace-nowrap text-[10px] font-semibold uppercase tracking-normal text-muted-foreground">
              <MapPin className="size-3.5 text-primary" />
              {t("selectedMarket")}
            </p>
            <p className="whitespace-nowrap text-sm font-semibold text-foreground">
              {displayRegionLabel}
            </p>
            <p className="min-w-0 text-[11px] leading-4 text-muted-foreground">
              {displayCropLabel} · {displaySourceCommodity}
            </p>
          </div>
        </div>
      </section>

      <section aria-labelledby="price-summary-heading" className="market-summary mt-7">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-normal text-primary">
              {displayCropLabel} · {displayRegionLabel}
            </p>
            <h2
              id="price-summary-heading"
              className="mt-1 font-display text-2xl font-medium tracking-normal text-foreground sm:text-3xl"
            >
              {t("priceOutlook")}
            </h2>
          </div>
          <p className="text-[11px] text-muted-foreground">
            {displayCropLabel} · {displayRegionLabel} · {t("next12Months")}
          </p>
        </div>

        <p className="market-price-notice mt-3 flex items-start gap-2 text-sm leading-6 text-muted-foreground">
          <Info className="mt-1 size-4 shrink-0" />
          {isRealData
            ? isMy
              ? `${t("noticeReal")} (${forecast.referenceMonthLabel})`
              : `Reference prices are historical retail observations (${forecast.referenceMonthLabel}), not today’s farm-gate prices. Forecasts are estimates.`
            : t("noticeEstimate")}
        </p>
        <div className="market-stats mt-4 grid gap-4 sm:grid-cols-2 2xl:grid-cols-4">
          <StatCard
            icon={CircleDollarSign}
            label={t("historicalReferencePrice")}
            value={formatPriceInUnit(forecast.referencePrice, weightUnit)}
            unit={weightUnitShort(weightUnit)}
            detail={
              isRealData
                ? `${t("sourceObservation")} · ${forecast.referenceMonthLabel}`
                : `${t("priceEstimateWord")} · ${forecast.referenceMonthLabel}`
            }
          />
          <StatCard
            icon={TrendingUp}
            label={t("nextExpectedPrice")}
            value={formatPriceInUnit(forecast.nextMonth.price, weightUnit)}
            unit={weightUnitShort(weightUnit)}
            detail={`${forecast.nextMonth.label} · ${t("range")} ${formatPriceInUnit(forecast.nextMonth.lower, weightUnit)}–${formatPriceInUnit(forecast.nextMonth.upper, weightUnit)}`}
          />
          <StatCard
            icon={ArrowRight}
            label={t("expectedChange")}
            value={formatChange(forecast.expectedChangePercent)}
            detail={`${forecast.nextMonth.label} ${t("vsReference")} ${forecast.referenceMonthShortLabel}`}
            badge={forecast.expectedChangePercent >= 0 ? t("rising") : t("falling")}
            badgeTone={expectedChangeTone}
          />
          <StatCard
            icon={Sparkles}
            label={t("annualAverageForecast")}
            value={formatPriceInUnit(forecast.annualAverage, weightUnit)}
            unit={weightUnitShort(weightUnit)}
            detail={`${t("meanOf12")} · ${formatChange(forecast.annualAverageChangePercent)} ${t("vsReference")}`}
            badge={forecast.annualAverageChangePercent >= 0 ? t("aboveRef") : t("belowRef")}
            badgeTone={annualAverageTone}
          />
        </div>
      </section>

      <section className="market-chart mt-6">
        <ChartCard
          title={t("chartTitle")}
          description={
            isMy
              ? `${isRealData ? t("chartDescReal") : t("chartDescEstimate")} — ${displayCropLabel}၊ ${displayRegionLabel}၊ ${weightUnitLabel(weightUnit)}။`
              : isRealData
                ? `Source monthly prices and a 12-month forecast for ${forecast.crop.label.toLowerCase()} in ${forecast.region.label}, in ${weightUnitLabel(weightUnit)}.`
                : `Forecast trend and estimated prices for ${forecast.crop.label.toLowerCase()} in ${forecast.region.label}, in ${weightUnitLabel(weightUnit)}.`
          }
          footer={isRealData ? t("chartFooterReal") : t("chartFooterEstimate")}
          badge={statusBadge}
        >
          <PriceTrendChart forecast={forecast} weightUnit={weightUnit} />
        </ChartCard>
      </section>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1.35fr_0.65fr] lg:items-start">
        <article className="min-w-0 rounded-md border border-border bg-card p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-normal text-primary">
                {t("twelveMonthOutlook")}
              </p>
              <h2 className="mt-1 font-display text-2xl font-medium tracking-normal text-foreground">
                {t("monthlyForecast")}
              </h2>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">
                {isRealData ? t("monthlyDescReal") : t("monthlyDescEstimate")}
              </p>
            </div>
            <span className="rounded-full border border-secondary bg-secondary px-2.5 py-1 text-[10px] font-semibold uppercase tracking-normal text-primary">
              {weightUnitLabel(weightUnit)}
            </span>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[560px] border-collapse text-left">
              <caption className="sr-only">
                {t("monthlyForecast")} — {displayCropLabel} · {displayRegionLabel}
              </caption>
              <thead>
                <tr className="border-b border-border text-[10px] uppercase tracking-normal text-muted-foreground">
                  <th scope="col" className="py-2 pr-3 font-semibold">
                    {t("month")}
                  </th>
                  <th scope="col" className="py-2 pr-3 text-right font-semibold">
                    {t("predicted")}
                  </th>
                  <th scope="col" className="py-2 pr-3 text-right font-semibold">
                    {t("lower")}
                  </th>
                  <th scope="col" className="py-2 pr-3 text-right font-semibold">
                    {t("upper")}
                  </th>
                  <th scope="col" className="py-2 text-right font-semibold">
                    {t("change")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {forecast.forecast.map((point) => {
                  const isHarvest = forecast.crop.harvestMonths.includes(point.monthNumber);
                  const isPositive = point.changePercent >= 0;

                  return (
                    <tr
                      key={point.month}
                      className={`border-b border-border/60 transition duration-150 last:border-0 hover:bg-card/60 ${
                        isHarvest ? "bg-secondary/45" : ""
                      }`}
                    >
                      <th scope="row" className="py-2.5 pr-3 text-xs font-semibold text-foreground">
                        <span className="flex flex-wrap items-center gap-1.5">
                          {point.label}
                          {isHarvest ? (
                            <span className="rounded-full bg-secondary px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-normal text-primary">
                              {t("harvest")}
                            </span>
                          ) : null}
                        </span>
                      </th>
                      <td className="py-2.5 pr-3 text-right text-xs font-semibold text-foreground">
                        {formatPriceInUnit(point.price, weightUnit)}
                      </td>
                      <td className="py-2.5 pr-3 text-right text-xs text-muted-foreground">
                        {formatPriceInUnit(point.lower, weightUnit)}
                      </td>
                      <td className="py-2.5 pr-3 text-right text-xs text-muted-foreground">
                        {formatPriceInUnit(point.upper, weightUnit)}
                      </td>
                      <td
                        className={`py-2.5 text-right text-xs font-semibold ${
                          isPositive ? "text-agri-strong" : "text-critical-strong"
                        }`}
                      >
                        {formatChange(point.changePercent)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <p className="mt-3 border-t border-border/70 pt-3 text-[11px] leading-5 text-muted-foreground">
            {isRealData ? t("tableFootReal") : t("tableFootEstimate")}{" "}
            {isMy
              ? `${t("tableFootCalc")} (${unitName(weightUnit)} · ${forecast.referenceMonthLabel})`
              : `Calculations use canonical MMK/kg values. Displayed prices are converted to ${weightUnitName(weightUnit)} and rounded to the nearest kyat only for display. Change is measured against the ${forecast.referenceMonthLabel} reference price and is identical across units.`}
          </p>
        </article>

        <aside className="space-y-5">
          <article className="rounded-md border border-secondary bg-secondary/60 p-5 sm:p-6">
            <div className="flex items-center gap-2.5">
              <span className="grid size-9 place-items-center rounded-md bg-card/80 text-primary">
                <Sprout className="size-4.5" />
              </span>
              <div>
                <p className="text-[10px] font-bold uppercase tracking-normal text-primary">
                  {t("harvestPeriod")}
                </p>
                <h2 className="mt-0.5 text-sm font-semibold text-foreground">
                  {forecast.harvest.label}
                </h2>
              </div>
            </div>

            <div className="mt-4 rounded-md border border-secondary/70 bg-card/75 p-4">
              <p className="text-[10px] font-semibold uppercase tracking-normal text-muted-foreground">
                {t("expectedHarvestPrice")}
              </p>
              <p className="mt-1 flex items-baseline gap-1">
                <span className="font-display text-3xl font-medium tracking-normal text-foreground">
                  {formatPriceInUnit(forecast.harvest.averagePrice, weightUnit)}
                </span>
                <span className="text-sm font-medium text-muted-foreground">
                  {weightUnitShort(weightUnit)}
                </span>
              </p>
              <p className="mt-1 text-[11px] leading-5 text-muted-foreground">
                {formatChange(forecast.harvest.changeVsReferencePercent)} {t("vsReference")} ·{" "}
                {formatChange(forecast.harvest.changeVsAnnualAveragePercent)} {t("vsAnnualAverage")}
              </p>
            </div>

            <ul className="mt-3 space-y-2">
              {forecast.harvest.points.map((point) => (
                <li
                  key={point.month}
                  className="flex items-center justify-between gap-2 rounded-md bg-card/55 px-3 py-2 text-xs"
                >
                  <span className="font-medium text-foreground">{point.label}</span>
                  <span className="text-muted-foreground">
                    {formatPriceInUnit(point.price, weightUnit)} {weightUnitShort(weightUnit)}
                  </span>
                </li>
              ))}
            </ul>

            <p className="mt-4 border-t border-secondary/60 pt-3 text-[11px] leading-5 text-muted-foreground">
              {t("harvestNote")}
            </p>
          </article>

          <details className="market-source rounded-md border border-border bg-card p-5 shadow-sm">
            <summary className="market-details-summary">
              {t("dataSourceCoverage")} <ChevronDown className="size-4" />
            </summary>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="grid size-8 place-items-center rounded-md bg-secondary text-primary">
                  <Info className="size-4" />
                </span>
                <h2 className="text-sm font-semibold text-foreground">{t("dataSourceCoverage")}</h2>
              </div>
              {statusBadge}
            </div>

            <dl className="mt-4 space-y-3">
              <div className="flex items-start justify-between gap-3 border-b border-border/60 pb-2.5">
                <dt className="shrink-0 text-[11px] text-muted-foreground">{t("source")}</dt>
                <dd className="text-right text-xs font-semibold text-foreground">
                  {forecast.dataSource.sourceUrl ? (
                    <a
                      href={forecast.dataSource.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary underline decoration-primary underline-offset-2 transition hover:text-primary"
                    >
                      {displaySourceName}
                    </a>
                  ) : (
                    displaySourceName
                  )}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3 border-b border-border/60 pb-2.5">
                <dt className="shrink-0 text-[11px] text-muted-foreground">{t("sourceItem")}</dt>
                <dd className="text-right text-xs font-semibold text-foreground">
                  {displaySourceCommodity}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3 border-b border-border/60 pb-2.5">
                <dt className="shrink-0 text-[11px] text-muted-foreground">{t("referenceDate")}</dt>
                <dd className="text-right text-xs font-semibold text-foreground">
                  {formatMonthLabel(forecast.dataSource.latestObservation)}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3 border-b border-border/60 pb-2.5">
                <dt className="shrink-0 text-[11px] text-muted-foreground">{t("coverage")}</dt>
                <dd className="text-right text-xs font-semibold text-foreground">
                  {formatMonthLabel(forecast.dataSource.coverageStart)}–
                  {formatMonthLabel(forecast.dataSource.coverageEnd)}
                  <span className="block text-[10px] font-normal text-muted-foreground">
                    {forecast.dataSource.observationCount} {t("monthlyPoints")}
                  </span>
                </dd>
              </div>
              {isRealData ? (
                <div className="flex items-start justify-between gap-3 border-b border-border/60 pb-2.5">
                  <dt className="shrink-0 text-[11px] text-muted-foreground">
                    {t("marketObservations")}
                  </dt>
                  <dd className="text-right text-xs font-semibold text-foreground">
                    {formatMmk(forecast.dataSource.marketObservationCount)}
                  </dd>
                </div>
              ) : null}
              <div className="flex items-start justify-between gap-3 border-b border-border/60 pb-2.5">
                <dt className="shrink-0 text-[11px] text-muted-foreground">{t("priceType")}</dt>
                <dd className="text-right text-xs font-semibold text-foreground">
                  {displayPriceType}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3 border-b border-border/60 pb-2.5">
                <dt className="shrink-0 text-[11px] text-muted-foreground">{t("originalUnit")}</dt>
                <dd className="text-right text-xs font-semibold text-foreground">
                  {forecast.dataSource.originalUnit}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3 border-b border-border/60 pb-2.5">
                <dt className="shrink-0 text-[11px] text-muted-foreground">
                  {t("sourceNormalizedUnit")}
                </dt>
                <dd className="text-right text-xs font-semibold text-foreground">
                  {forecast.dataSource.normalizedUnit}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3 border-b border-border/60 pb-2.5">
                <dt className="shrink-0 text-[11px] text-muted-foreground">
                  {t("calculationBasis")}
                </dt>
                <dd className="text-right text-xs font-semibold text-foreground">
                  {forecast.dataSource.canonicalUnit}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3 border-b border-border/60 pb-2.5">
                <dt className="shrink-0 text-[11px] text-muted-foreground">{t("displayUnit")}</dt>
                <dd className="text-right text-xs font-semibold text-foreground">
                  {weightUnitLabel(weightUnit)}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3 border-b border-border/60 pb-2.5">
                <dt className="shrink-0 text-[11px] text-muted-foreground">{t("dataStatus")}</dt>
                <dd className="text-right text-xs font-semibold text-foreground">
                  {displayDataStatus}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3 border-b border-border/60 pb-2.5">
                <dt className="shrink-0 text-[11px] text-muted-foreground">{t("recentTrend")}</dt>
                <dd className="text-right text-xs font-semibold text-foreground">
                  {formatChange(forecast.trendPerMonthPercent)} {t("perMonth")}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="shrink-0 text-[11px] text-muted-foreground">
                  {t("forecastHorizon")}
                </dt>
                <dd className="text-right text-xs font-semibold text-foreground">
                  {t("twelveMonths")}
                </dd>
              </div>
            </dl>

            <p className="mt-4 border-t border-border/70 pt-3 text-[11px] leading-5 text-muted-foreground">
              {displayRegionNote}
            </p>

            {forecast.dataSource.fallbackReason ? (
              <div className="mt-3 rounded-md border border-hazard/35 bg-hazard-soft p-3">
                <p className="text-[10px] font-bold uppercase tracking-normal text-hazard-strong">
                  {t("estimateBasis")}
                </p>
                <p className="mt-1 text-[11px] leading-5 text-ink">
                  {isMy ? t("fallbackBasisMy") : forecast.dataSource.fallbackReason}
                </p>
              </div>
            ) : null}

            {availableRealCoverage ? (
              <p className="mt-3 rounded-md bg-card px-3 py-2 text-[11px] leading-5 text-muted-foreground">
                {t("historicalCoverageAvailable")}
                {availableRealCoverage.scope === "region"
                  ? t("coverageForRegion")
                  : t("coverageOtherRegions")}
                : {availableRealCoverage.sourceCommodity},{" "}
                {formatMonthLabel(availableRealCoverage.firstMonth)}–
                {formatMonthLabel(availableRealCoverage.lastMonth)} (
                {availableRealCoverage.observationMonths} {t("monthlyPoints")}).
              </p>
            ) : null}
          </details>
        </aside>
      </div>

      <details className="market-methods mt-6">
        <summary className="market-details-summary">
          {t("methodTitle")} <ChevronDown className="size-4" />
        </summary>
        <section
          aria-labelledby="price-methodology-heading"
          className="mt-5 grid gap-5 lg:grid-cols-[1.1fr_0.9fr]"
        >
          <article className="rounded-md border border-border bg-card p-5 shadow-sm sm:p-6">
            <div className="flex items-center gap-2.5">
              <span className="grid size-8 place-items-center rounded-md bg-secondary text-primary">
                <Info className="size-4" />
              </span>
              <h2 id="price-methodology-heading" className="text-sm font-semibold text-foreground">
                {t("forecastMethod")}
              </h2>
            </div>

            <div className="mt-4 rounded-md border border-border bg-card/60 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-semibold text-foreground">{displayMethodName}</p>
                {statusBadge}
              </div>
              <p className="mt-1.5 text-xs leading-5 text-muted-foreground">
                {displayMethodDescription}
              </p>
            </div>

            {validation ? (
              <div className="mt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[10px] font-bold uppercase tracking-normal text-primary">
                    {t("timeOrderedValidation")}
                  </p>
                  <span className="rounded-full bg-secondary px-2 py-0.5 text-[10px] font-semibold text-primary">
                    {validation.selected === "model"
                      ? t("seasonalTrendSelected")
                      : t("seasonalNaiveSelected")}
                  </span>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  <div className="rounded-md border border-border bg-card/60 px-3 py-2">
                    <p className="text-[9px] font-semibold uppercase tracking-normal text-muted-foreground">
                      {t("trendModelMape")}
                    </p>
                    <p className="mt-1 text-sm font-semibold text-foreground">
                      {validation.modelMape}%
                    </p>
                  </div>
                  <div className="rounded-md border border-border bg-card/60 px-3 py-2">
                    <p className="text-[9px] font-semibold uppercase tracking-normal text-muted-foreground">
                      {t("baselineMape")}
                    </p>
                    <p className="mt-1 text-sm font-semibold text-foreground">
                      {validation.baselineMape}%
                    </p>
                  </div>
                  <div className="rounded-md border border-border bg-card/60 px-3 py-2">
                    <p className="text-[9px] font-semibold uppercase tracking-normal text-muted-foreground">
                      {t("trendModelMae")}
                    </p>
                    <p className="mt-1 text-sm font-semibold text-foreground">
                      {formatPriceInUnit(validation.modelMae, weightUnit)}{" "}
                      <span className="text-[10px] font-normal text-muted-foreground">
                        {weightUnitShort(weightUnit)}
                      </span>
                    </p>
                  </div>
                  <div className="rounded-md border border-border bg-card/60 px-3 py-2">
                    <p className="text-[9px] font-semibold uppercase tracking-normal text-muted-foreground">
                      {t("baselineMae")}
                    </p>
                    <p className="mt-1 text-sm font-semibold text-foreground">
                      {formatPriceInUnit(validation.baselineMae, weightUnit)}{" "}
                      <span className="text-[10px] font-normal text-muted-foreground">
                        {weightUnitShort(weightUnit)}
                      </span>
                    </p>
                  </div>
                </div>
                <p className="mt-2 text-[11px] leading-5 text-muted-foreground">
                  {isMy ? t("validationSummaryMy") : validation.note}
                </p>
                {validation.selectedMape > 30 ? (
                  <p className="mt-2 rounded-md border border-hazard/35 bg-hazard-soft px-3 py-2 text-[11px] leading-5 text-hazard-strong">
                    {t("highValidationError")}
                  </p>
                ) : null}
              </div>
            ) : (
              <div className="mt-4 rounded-md border border-hazard/35 bg-hazard-soft p-4">
                <p className="text-sm font-semibold text-hazard-strong">{t("estimateBasis")}</p>
                <p className="mt-1 text-xs leading-5 text-ink">{t("noValidation")}</p>
              </div>
            )}

            <p className="mt-4 border-t border-border/70 pt-3 text-[11px] leading-5 text-muted-foreground">
              {t("annualAverageNote")}
            </p>
          </article>

          <article className="rounded-md border border-hazard/35 bg-hazard-soft p-5 sm:p-6">
            <div className="flex items-center gap-2.5">
              <span className="grid size-8 place-items-center rounded-md bg-card/70 text-hazard-strong">
                <Info className="size-4" />
              </span>
              <h2 className="text-sm font-semibold text-hazard-strong">{t("assumptionsLimitations")}</h2>
            </div>
            <ul className="mt-4 space-y-2.5">
              {limitations.map((limitation) => (
                <li
                  key={limitation}
                  className="flex items-start gap-2.5 text-[13px] leading-5 text-ink"
                >
                  <span className="mt-1.5 size-1 shrink-0 rounded-full bg-hazard-strong" />
                  {limitation}
                </li>
              ))}
            </ul>
          </article>
        </section>
      </details>
    </main>
  );
}
