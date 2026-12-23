"use client";
import { OfficialPanel } from "./OfficialPanel";
import { placeId } from "@/lib/data/places";

import { CloudRain, Droplets, MapPin, Sprout, Waves, Wind, Flame, Mountain, Activity } from "lucide-react";
import { LEVEL_COLORS, ScoreBar, Sparkline } from "@/features/national/NationalWidgets";
import { usePublicJson } from "@/lib/data/hooks";
import { CropComparison, type FieldInputs } from "./CropComparison";
import { useLocalWeather } from "./useLocalWeather";
import { myanmarDay, regionalOutlook } from "@/lib/data/weather";
import { capitalDistricts } from "@/lib/data/places";
import { marketRows, type MarketData } from "@/lib/data/markets";
import calendars from "@/lib/data/calendars.json";
import { dictionaries, type MessageKey } from "@/lib/i18n/dictionary";
import type { DistrictPrediction, NationalPredictions } from "@/lib/data/types";
const cropNameMy: Record<string, string> = {
  monsoon_paddy: "မိုးစပါး",
  summer_paddy: "နွေစပါး",
  upland_maize: "တောင်ယာပြောင်း",
  upland_paddy: "တောင်ယာစပါး",
  maize: "ပြောင်း",
  pulses_sesame: "ပဲနှင့် နှမ်း",
};
type Level = "low" | "moderate" | "elevated" | "high";
type RiskKey = "flood" | "drought" | "cyclone" | "pest";

const RISK_TITLE: Record<RiskKey, MessageKey> = {
  flood: "farmer.risk.flood",
  drought: "farmer.risk.drought",
  cyclone: "farmer.risk.cyclone",
  pest: "farmer.risk.pest",
};

const RISK_ADVICE: Record<RiskKey, Record<Level, MessageKey>> = {
  flood: {
    low: "farmer.advice.flood.low",
    moderate: "farmer.advice.flood.moderate",
    elevated: "farmer.advice.flood.elevated",
    high: "farmer.advice.flood.high",
  },
  drought: {
    low: "farmer.advice.drought.low",
    moderate: "farmer.advice.drought.moderate",
    elevated: "farmer.advice.drought.elevated",
    high: "farmer.advice.drought.high",
  },
  cyclone: {
    low: "farmer.advice.cyclone.low",
    moderate: "farmer.advice.cyclone.moderate",
    elevated: "farmer.advice.cyclone.elevated",
    high: "farmer.advice.cyclone.high",
  },
  pest: {
    low: "farmer.advice.pest.low",
    moderate: "farmer.advice.pest.moderate",
    elevated: "farmer.advice.pest.elevated",
    high: "farmer.advice.pest.high",
  },
};

/** SountKyi national-layer copy for the district outlook section. */
const COPY = {
  en: {
    eyebrow: "National outlook",
    title: "District outlook",
    subtitle: "Local risks, rainfall and growing periods",
    levels: { low: "Low", moderate: "Moderate", elevated: "Elevated", high: "High" } as Record<
      Level,
      string
    >,
  },
  my: {
    eyebrow: "အမျိုးသားခန့်မှန်းချက်",
    title: "သင့်ခရိုင်အတွက် အမျိုးသားခန့်မှန်းချက်",
    subtitle: "ဒေသဆိုင်ရာ ဘေးအန္တရာယ်၊ မိုးရေချိန်နှင့် စိုက်ပျိုးကာလ",
    levels: { low: "နည်း", moderate: "အလယ်အလတ်", elevated: "မြင့်", high: "အလွန်မြင့်" } as Record<
      Level,
      string
    >,
  },
} as const;

function levelOf(score: number): Level {
  if (score >= 75) return "high";
  if (score >= 55) return "elevated";
  if (score >= 35) return "moderate";
  return "low";
}

function formatNumber(value: number, digits: number): string {
  return value.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: digits });
}

export function DistrictBrief({
  district,
  predictions,
  language,
  field,
}: {
  field?: FieldInputs;
  district: DistrictPrediction;
  predictions: NationalPredictions;
  language: "my" | "en";
}) {
  const my = language === "my";
  const copy = COPY[language];
  const tr = (key: MessageKey) => dictionaries[language][key] ?? dictionaries.en[key];
  const region = predictions.regions.find((r) => r.id === district.region_id);
  const forecast16 = useLocalWeather(district.id);
  const regional = useLocalWeather(district.region_id);
  const prices = usePublicJson<MarketData>("/data/farmer/prices.json");
  const markets = marketRows(prices.data, district.region_id);
  const calendar = calendars[district.region_id as keyof typeof calendars];
  const riskCards =
    district && region
      ? [...predictions.hazards.map((h) => h.id), "pest" as const]
          .map((key) => {
            const score = key === "pest" ? district.pest : district.hazard[key];
            const level = key === "pest" ? levelOf(district.pest) : district.hazard_levels[key];
            return {
              key,
              title:
                key === "pest"
                  ? tr(RISK_TITLE.pest)
                  : predictions.hazards.find((h) => h.id === key)?.[my ? "label_my" : "label"],
              score,
              level,
              icon:
                key === "wildfire" ? (
                  <Flame size={18} />
                ) : key === "landslide" ? (
                  <Mountain size={18} />
                ) : key === "earthquake" ? (
                  <Activity size={18} />
                ) : key === "flood" ? (
                  <Waves size={18} />
                ) : key === "drought" ? (
                  <Droplets size={18} />
                ) : key === "cyclone" ? (
                  <Wind size={18} />
                ) : (
                  <Sprout size={18} />
                ),
              advice:
                key in RISK_ADVICE
                  ? tr(RISK_ADVICE[key as RiskKey][level])
                  : key === "wildfire"
                    ? my
                      ? "မိုးမရွာသောရက်၊ အပူချိန်နှင့် မီးလောင်လွယ်သော အပင်ဖုံးလွှမ်းမှု"
                      : "Based on dry days, heat and fire-prone land cover."
                    : key === "earthquake"
                      ? my
                        ? "ပြတ်ရွေ့အကွာအဝေးနှင့် ယခင်ငလျင်မှတ်တမ်းများ"
                        : "Exposure based on nearby faults and earthquake history."
                      : my
                        ? "မြေစောင်းနှင့် ရက် ၃၀ မိုးရေချိန်"
                        : "Based on terrain slope and 30-day rainfall.",
            };
          })
          .sort((a, b) => b.score - a.score)
      : [];
  const rain16 = forecast16?.rain_mm.slice(-16) ?? [];
  const rainTotal = forecast16?.total ?? 0;
  const rainMax = Math.max(...rain16, 1);
  const regionName = region ? (language === "my" ? (region.name_my ?? region.name) : region.name) : null;

  return (
    <section
      aria-labelledby="district-outlook-title"
      className="mt-5 rounded-2xl border border-line bg-panel p-5 shadow-sm sm:p-7"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl">
          <p className="text-[10px] font-bold uppercase tracking-normal text-accent-strong">
            {copy.eyebrow}
          </p>
          <h2
            id="district-outlook-title"
            className="mt-1 scroll-mt-24 font-sans text-2xl font-medium tracking-normal text-ink sm:text-3xl"
          >
            {copy.title}
          </h2>
          <p className="mt-2 text-sm leading-6 text-muted">{copy.subtitle}</p>
        </div>
        {district && regionName ? (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-panel-2 px-3 py-1.5 font-semibold text-accent-strong">
              <MapPin className="size-3.5" />
              {district.name}
              {capitalDistricts.has(district.id) ? (my ? " · နေပြည်တော်" : " · Nay Pyi Taw") : ""}
            </span>
            <span className="rounded-full border border-line bg-canvas/70 px-3 py-1.5 font-medium text-muted">
              {predictions.model.name} · {regionName}
            </span>
          </div>
        ) : null}
      </div>

      {region && (
        <>
          <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm">
            <span>{predictions.anchor_date}</span>
            <span>
              {my ? "သီးနှံအခြေအနေ" : "Crop condition"} <b>{district.crop.cci}/100</b>
            </span>
            <span>
              {my ? "ခရိုင်အထွက်နှုန်း" : "District yield"} <b>{district.yield.t_per_ha} t/ha</b>
            </span>
          </div>
          <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
            {riskCards.map((card) => {
              const tone = LEVEL_COLORS[card.level];
              return (
                <article
                  key={card.key}
                  className="rounded-2xl border border-line bg-panel-2 p-4"
                  style={
                    card.level === "high" || card.level === "elevated"
                      ? { boxShadow: `inset 0 0 0 1px ${tone}55` }
                      : undefined
                  }
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2.5 text-sm font-semibold text-ink">
                      <span
                        className="flex size-9 items-center justify-center rounded-xl"
                        style={{ background: `${tone}1f`, color: tone }}
                      >
                        {card.icon}
                      </span>
                      {card.title}
                    </span>
                    <span className="text-right">
                      <span className="block text-xl font-semibold leading-none" style={{ color: tone }}>
                        {formatNumber(card.score, 1)}
                      </span>
                      <span className="mt-1 block text-[10px] font-semibold uppercase tracking-normal text-muted">
                        {copy.levels[card.level]}
                      </span>
                    </span>
                  </div>
                  <div className="mt-3">
                    <ScoreBar score={card.score} height={6} />
                  </div>
                  {card.advice && <p className="mt-3 text-[13px] leading-6 text-muted">{card.advice}</p>}
                </article>
              );
            })}
          </div>

          <div className="mt-4 grid gap-4 lg:grid-cols-[1.15fr_0.85fr] lg:items-start">
            {forecast16 && rain16.length > 0 ? (
              <article className="rounded-2xl border border-line bg-panel-2 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="flex items-center gap-2 text-sm font-semibold text-ink">
                    <CloudRain className="size-4 text-accent-strong" />
                    {forecast16.time[15] < myanmarDay()
                      ? my
                        ? "ယခင်ခန့်မှန်းချက်"
                        : "Past outlook"
                      : tr("farmer.rain16.title")}{" "}
                    · Open-Meteo
                  </p>
                  <p className="text-xs text-muted">
                    {tr("farmer.rain16.total")}:{" "}
                    <span className="font-semibold text-ink">{formatNumber(rainTotal, 1)} mm</span>
                    {forecast16.time?.[forecast16.time.length - 1]
                      ? ` · ${forecast16.time[forecast16.time.length - 1]}`
                      : ""}
                  </p>
                </div>
                <div className="mt-4 flex items-end justify-between gap-1" style={{ height: 64 }}>
                  {rain16.map((value, index) => {
                    const height = Math.max(3, (value / rainMax) * 52);
                    const day = forecast16.time?.[forecast16.time.length - rain16.length + index] ?? "";
                    return (
                      <div
                        key={`${day}-${index}`}
                        className="flex flex-1 items-end justify-center"
                        title={`${day}: ${value} mm`}
                      >
                        <div
                          className="w-full rounded-t-sm"
                          style={{
                            height,
                            background:
                              value >= 10
                                ? "var(--water)"
                                : "color-mix(in srgb, var(--water) 40%, transparent)",
                          }}
                        />
                      </div>
                    );
                  })}
                </div>
                <div className="mt-2 flex items-center justify-between text-[10px] text-muted">
                  <span>{forecast16.time?.[forecast16.time.length - rain16.length] ?? ""}</span>
                  <Sparkline values={rain16} mode="hazard" width={140} height={22} />
                  <span>{forecast16.time?.[forecast16.time.length - 1] ?? ""}</span>
                </div>
              </article>
            ) : null}

            {region ? (
              <article className="rounded-2xl border border-line bg-panel-2 p-4">
                <p className="text-sm font-semibold text-ink">
                  {regionName} · {tr("farmer.outlook.title")}
                </p>
                <div className="mt-3 grid gap-2.5 sm:grid-cols-3 lg:grid-cols-1">
                  {regionalOutlook(region.outlook, regional)
                    .slice(0, 3)
                    .map((month) => (
                      <div key={month.month} className="rounded-xl border border-line bg-panel px-3 py-2.5">
                        <div className="flex items-baseline justify-between gap-2">
                          <p className="text-xs font-semibold text-ink">{month.label}</p>
                          <p className="text-[10px] text-muted">
                            {tr("overview.outlook.rain")}: {formatNumber(month.expected_rain_mm, 0)} mm
                          </p>
                        </div>
                        <div className="mt-2 grid gap-1.5">
                          {(
                            [
                              ["flood", month.flood, tr("farmer.risk.flood")],
                              ["drought", month.drought, tr("farmer.risk.drought")],
                              ["cyclone", month.cyclone, tr("farmer.risk.cyclone")],
                            ] as const
                          ).map(([key, score, label]) => (
                            <div key={key} className="flex items-center gap-2">
                              <span className="w-24 shrink-0 truncate text-[10px] text-muted">{label}</span>
                              <div className="min-w-0 flex-1">
                                <ScoreBar score={score} height={4} />
                              </div>
                              <span className="w-7 shrink-0 text-right text-[10px] font-semibold text-ink">
                                {formatNumber(score, 0)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                </div>
              </article>
            ) : null}
          </div>
          <div className="mt-5 grid gap-4 md:grid-cols-2">
            <div>
              <h3 className="mb-2 text-sm font-semibold">
                {regionName} · {my ? "စိုက်ပျိုးကာလ" : "Growing periods"}
              </h3>
              {Object.entries(calendar ?? {}).map(([crop, months]) => (
                <div
                  key={crop}
                  className="flex justify-between gap-2 border-b border-line py-2 text-sm capitalize"
                >
                  <span>{my ? (cropNameMy[crop] ?? crop) : crop.replaceAll("_", " ")}</span>
                  <b>
                    {months
                      .map((month: number) =>
                        new Intl.DateTimeFormat(my ? "my" : "en", { month: "short" }).format(
                          new Date(2000, month - 1, 1),
                        ),
                      )
                      .join(" – ")}
                  </b>
                </div>
              ))}
            </div>
            <div>
              <h3 className="mb-2 text-sm font-semibold">
                {regionName} · WFP {my ? "လက်လီဈေး" : "retail"}
              </h3>
              {markets.length === 0 && (
                <p className="text-xs">{my ? "ဒေသဈေးနှုန်း မရှိပါ" : "No local quotations"}</p>
              )}
              {markets.map((row) => (
                <div
                  key={row.id}
                  className="flex flex-wrap justify-between gap-1 border-b border-line py-2 text-xs"
                >
                  <span>
                    {my ? row.crop_my : row.crop} · {row.latest_month}
                  </span>
                  <strong>
                    {row.latest_price.toLocaleString("en")} {row.unit}
                  </strong>
                </div>
              ))}
            </div>
          </div>
          <CropComparison
            key={district.id}
            district={district}
            prices={prices.data}
            my={my}
            field={field}
          />
          {field && (
            <OfficialPanel
              compact
              area={placeId(district)}
              regionMy={placeId(district) === "naypyitaw" ? "နေပြည်တော်" : region.name_my}
              my={my}
            />
          )}
          <details className="mt-4 text-xs leading-6">
            <summary className="cursor-pointer font-semibold">
              {my ? "ဒေတာနှင့် တွက်ချက်နည်း" : "Data and methods"}
            </summary>
            <p>ERA5 · USGS · Open-Meteo · WFP · {predictions.generated_at}</p>
            {Object.entries(predictions.methods).map(([key, method]) => (
              <p key={key}>{method}</p>
            ))}
          </details>
        </>
      )}
    </section>
  );
}
