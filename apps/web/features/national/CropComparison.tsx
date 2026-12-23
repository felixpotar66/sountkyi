"use client";

import { useState } from "react";
import {
  defaultSeason,
  recommendCrops,
  type Season,
  type SoilTexture,
  type WaterSource,
} from "@/lib/farmer/recommend";
import type { DistrictPrediction } from "@/lib/data/types";
import { priceTrends, type MarketData } from "@/lib/data/markets";

export interface FieldInputs {
  season: Season;
  soil: SoilTexture | null;
  water: WaterSource;
  previousCrop: string;
}

export function CropComparison({
  district,
  prices,
  my,
  field,
}: {
  district: DistrictPrediction;
  prices?: MarketData;
  my: boolean;
  field?: FieldInputs;
}) {
  const [season, setSeason] = useState<Season>(field?.season ?? defaultSeason());
  const [water, setWater] = useState<WaterSource>(field?.water ?? "not-sure");
  const [soil, setSoil] = useState<SoilTexture | "">(field?.soil ?? "");
  const blocked = season === "summer" && water !== "irrigated";
  const crops = recommendCrops({
    regionId: district.region_id,
    hazards: district.hazard,
    season,
    water,
    previousCrop: field?.previousCrop,
    soil: soil || null,
    priceTrends: priceTrends(prices, district.region_id),
  });
  const input = "rounded-lg bg-panel-2 border border-line px-3 py-2 text-sm text-ink";
  return (
    <div className="mt-5 border-t border-line pt-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-semibold">{my ? "သီးနှံ နှိုင်းယှဉ်ရန်" : "Compare crops"}</h3>
        <div className="flex flex-wrap gap-2">
          <select
            aria-label={my ? "ရာသီ" : "Season"}
            className={input}
            value={season}
            onChange={(e) => setSeason(e.target.value as Season)}
          >
            <option value="monsoon">{my ? "မိုး" : "Monsoon"}</option>
            <option value="post-monsoon">{my ? "မိုးနှောင်း" : "Post-monsoon"}</option>
            <option value="summer">{my ? "နွေ" : "Summer"}</option>
          </select>
          <select
            aria-label={my ? "ရေ" : "Water"}
            className={input}
            value={water}
            onChange={(e) => setWater(e.target.value as WaterSource)}
          >
            <option value="not-sure">{my ? "ရေ အရင်းအမြစ်" : "Water source"}</option>
            <option value="rainfed">{my ? "မိုးရေ" : "Rainfed"}</option>
            <option value="irrigated">{my ? "ဆည်ရေ" : "Irrigated"}</option>
          </select>
          <select
            aria-label={my ? "မြေ" : "Soil"}
            className={input}
            value={soil}
            onChange={(e) => setSoil(e.target.value as SoilTexture | "")}
          >
            <option value="">{my ? "မြေအမျိုးအစား" : "Soil texture"}</option>
            <option value="loam">{my ? "နုန်းမြေ" : "Loam"}</option>
            <option value="clay">{my ? "ရွှံ့မြေ" : "Clay"}</option>
            <option value="sandy">{my ? "သဲမြေ" : "Sandy"}</option>
          </select>
        </div>
      </div>
      <p className="mt-2 text-sm text-muted">
        {my
          ? "ဒေသ၊ မြေသား၊ ရေ၊ ဘေးအန္တရာယ်နှင့် ဈေးနှုန်းတို့အရ နှိုင်းယှဉ်သည်။"
          : "Compare seasonal fit using district risks, soil, water and local price trends. Changes here leave saved rotations intact."}
      </p>
      <div aria-live="polite" className="mt-3 grid gap-3 md:grid-cols-3">
        {blocked ? (
          <p className="col-span-full text-sm">
            {my
              ? "နွေသီးနှံနှိုင်းယှဉ်ရန် ဆည်ရေ ရွေးပါ။"
              : "Confirm irrigation access to compare summer crops."}
          </p>
        ) : (
          crops
            .filter((c) => c.fit !== "needs-irrigation")
            .slice(0, 3)
            .map((c) => (
              <article className="rounded-xl border border-line bg-panel-2 p-4" key={c.cropId}>
                <div className="flex flex-wrap justify-between gap-2 text-sm font-semibold">
                  <span>{my ? c.nameMy : c.name}</span>
                  <span className="text-accent-strong">
                    {my ? "ကိုက်ညီမှု" : "Fit"} {c.score}/100
                  </span>
                </div>
                <p className="mt-2 text-xs leading-6 text-muted">
                  {my ? "စိုက်" : "Sow"} · {c.window?.sow}
                  <br />
                  {my ? "ရိတ်သိမ်း" : "Harvest"} · {c.window?.harvest}
                </p>
              </article>
            ))
        )}
      </div>
    </div>
  );
}
