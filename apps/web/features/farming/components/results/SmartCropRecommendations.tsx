"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Check, ChevronDown, CloudRain, Leaf, Loader2, SlidersHorizontal, Sparkles, Sprout, TriangleAlert } from "lucide-react";
import { useFieldDistrict } from "@/features/national/useFieldDistrict";
import { priceTrends, type MarketData } from "@/lib/data/markets";
import { usePublicJson } from "@/lib/data/hooks";
import {
  recommendCrops,
  type CropRecommendation,
  type RecommendationReason,
  type Season,
  type SoilTexture,
  type WaterSource,
} from "@/lib/farmer/recommend";
import type { FarmSetup, FieldFarm } from "../../types";
import "./smart-recommendations.css";

export type SmartRecommendationSetup = Pick<FarmSetup,
  "planningSeason" | "water" | "soilTexture" | "drainage" | "priorities" | "laborConstraint" | "equipmentConstraint"
> & { currentCrop?: string; notes?: string };

type Guidance = { reason: string; nextStep: string; watch: string };
type RecommendationResponse = {
  source: "model" | "deepseek+model";
  overview: string;
  recommendations: CropRecommendation[];
  guidance: Record<string, Guidance>;
  context: { region: string; district: string | null; anchorDate: string; marketMonth: string | null };
};

const reasonEnglish: Partial<Record<RecommendationReason["kind"], string>> = {
  seasonFit: "Fits the seasonal planting window",
  soilMatch: "Strong match for your soil",
  soilPartial: "Workable with soil preparation",
  droughtTolerant: "Handles dry conditions well",
  droughtSensitive: "Needs protection from dry stress",
  floodFavored: "Tolerates wet field conditions",
  floodSensitive: "Sensitive to standing water",
  cycloneTolerant: "Comparatively storm-resilient",
  cycloneSensitive: "Needs a cyclone-aware plan",
  rotationGood: "Useful break in the current rotation",
  rotationBad: "Too close to the previous crop family",
  sameCrop: "Repeating the same crop increases pressure",
  waterBlocked: "Irrigation is needed for this season",
  highWaterNeed: "Plan a reliable watering schedule",
  regionFit: "Strong regional growing fit",
  priceUp: "Local market direction is favourable",
  priceDown: "Market direction needs attention",
  drainageRisk: "Improve drainage before sowing",
  laborDemand: "Higher labour demand than alternatives",
  equipmentDemand: "Equipment access needs planning",
  lowInputCost: "Lower-input option",
  priorityWater: "Matches your water-saving priority",
  prioritySoil: "Supports your soil-building priority",
  priorityMarket: "Matches your market priority",
  farmerChoice: "Matches the crop preference you shared",
};
const reasonBurmese: Partial<Record<RecommendationReason["kind"], string>> = {
  seasonFit: "ရာသီစိုက်ပျိုးချိန်နှင့် ကိုက်ညီသည်",
  soilMatch: "သင့်မြေသားနှင့် ကိုက်ညီမှုကောင်းသည်",
  soilPartial: "မြေပြင်ဆင်မှုဖြင့် စိုက်နိုင်သည်",
  droughtTolerant: "ခြောက်သွေ့မှုကို ခံနိုင်ရည်ရှိသည်",
  droughtSensitive: "မိုးခေါင်မှုကို သတိထားရန် လိုသည်",
  floodFavored: "မြေစိုစွတ်မှုကို ခံနိုင်ရည်ရှိသည်",
  floodSensitive: "ရေဝပ်နေမှုကို သတိထားရန် လိုသည်",
  cycloneTolerant: "မုန်တိုင်းဒဏ် ခံနိုင်ရည် ပိုမိုကောင်းသည်",
  cycloneSensitive: "မုန်တိုင်းအန္တရာယ်ကို စီစဉ်ထားရန် လိုသည်",
  rotationGood: "သီးနှံလှည့်စိုက်ရာတွင် အထောက်အကူရသည်",
  rotationBad: "ယခင်သီးနှံနှင့် အမျိုးအနွယ်နီးသည်",
  sameCrop: "အတူတည်းဆက်စိုက်ခြင်းကြောင့် သတိထားရန်ရှိသည်",
  waterBlocked: "ဤရာသီအတွက် ဆည်ရေ လိုအပ်သည်",
  highWaterNeed: "ရေပေးရန် စီစဉ်ထားရန် လိုသည်",
  regionFit: "ဒေသနှင့် ကိုက်ညီမှုကောင်းသည်",
  priceUp: "ဒေသဈေးကွက် လှုပ်ရှားမှုကောင်းသည်",
  priceDown: "ဈေးကွက်အခြေအနေကို သတိထားရန် လိုသည်",
  drainageRisk: "မစိုက်မီ ရေထွက်ပေါက် ပြင်ဆင်ပါ",
  laborDemand: "လုပ်အား ပိုမိုလိုအပ်သည်",
  equipmentDemand: "စက်ပစ္စည်း အသင့်စီစဉ်ရန် လိုသည်",
  lowInputCost: " input ကုန်ကျစရိတ် နည်းပါးသည်",
  priorityWater: "ရေချွေတာရေး ဦးစားပေးချက်နှင့် ကိုက်ညီသည်",
  prioritySoil: "မြေဆီလွှာတိုးတက်ရေး ဦးစားပေးချက်နှင့် ကိုက်ညီသည်",
  priorityMarket: "ဈေးကွက် ဦးစားပေးချက်နှင့် ကိုက်ညီသည်",
  farmerChoice: "သင်ရွေးချယ်လိုသော သီးနှံနှင့် ကိုက်ညီသည်",
};

export function SmartCropRecommendations({ farm, setup, language }: {
  farm: FieldFarm;
  setup: SmartRecommendationSetup;
  language: "en" | "my";
}) {
  const my = language === "my";
  const { district, predictions } = useFieldDistrict(farm);
  const prices = usePublicJson<MarketData>("/data/farmer/prices.json").data;
  const [goal, setGoal] = useState("balanced");
  const [opinion, setOpinion] = useState(setup.notes ?? "");
  const [appliedOpinion, setAppliedOpinion] = useState(setup.notes ?? "");
  const [family, setFamily] = useState("all");
  const [showAll, setShowAll] = useState(false);
  const water: WaterSource = setup.water === "rainfed" || setup.water === "not-sure" ? setup.water : "irrigated";
  const soil: SoilTexture | null = setup.soilTexture === "unsure" ? null : setup.soilTexture;
  const laborConstraint = Boolean(setup.laborConstraint);
  const equipmentConstraint = Boolean(setup.equipmentConstraint);
  const prioritySet = new Set(setup.priorities);
  if (goal !== "balanced") prioritySet.add(goal as typeof setup.priorities[number]);
  const priorities = [...prioritySet];
  const input = {
    language,
    regionId: district?.region_id ?? "",
    districtId: district?.id,
    season: setup.planningSeason as Season,
    water,
    soil,
    previousCrop: setup.currentCrop || farm.cropReference?.name,
    priorities,
    drainage: setup.drainage,
    laborConstraint,
    equipmentConstraint,
    opinion: appliedOpinion,
  };
  const local = district ? recommendCrops({
    regionId: district.region_id,
    season: setup.planningSeason,
    water,
    soil,
    previousCrop: setup.currentCrop || farm.cropReference?.name,
    hazards: district.hazard,
    priorities,
    drainage: setup.drainage,
    laborConstraint,
    equipmentConstraint,
    farmerOpinion: appliedOpinion,
    priceTrends: priceTrends(prices, district.region_id),
  }) : [];

  const guidanceQ = useQuery<RecommendationResponse>({
    queryKey: ["smart-crop-recommendations", input],
    enabled: Boolean(district),
    staleTime: 20 * 60 * 1000,
    retry: 1,
    queryFn: async ({ signal }) => {
      const response = await fetch("/api/recommendations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(input),
        signal,
      });
      if (!response.ok) throw new Error("Recommendation service unavailable");
      return response.json() as Promise<RecommendationResponse>;
    },
  });
  const recommendations = guidanceQ.data?.recommendations ?? local;
  const filtered = family === "all" ? recommendations : recommendations.filter((crop) => {
    if (family === "other") return ["oilseed", "fibre", "plantation"].includes(crop.family);
    return crop.family === family;
  });
  const visible = showAll ? filtered : filtered.slice(0, 6);
  const source = guidanceQ.data?.source;
  const families = ["all", "cereal", "legume", "vegetable", "fruit", "other"];

  return (
    <section className="smart-recommendations" aria-labelledby="smart-recommendations-title">
      <header className="smart-recommendations-header">
        <div>
          <p className="eyebrow"><Sparkles size={14} />{my ? "နောက်သီးနှံ ရွေးချယ်စရာများ" : "NEXT-CROP EXPLORER"}</p>
          <h2 id="smart-recommendations-title">{my ? "သင့်အတွက် ရွေးစရာအများကြီး၊ ရှင်းလင်းသော အကြောင်းပြချက်များ" : "More possibilities. A clearer reason for each."}</h2>
          <p>{my ? "ဒေသ၊ လက်ရှိသီးနှံ၊ ရေ၊ မြေ၊ ဘေးဒေတာ၊ ဈေးကွက်နှင့် သင့်ဦးစားပေးချက်များကို ပေါင်းစပ်၍ အဆင့်သတ်မှတ်ထားသည်။" : "A nationwide crop catalogue ranked around your current crop, region, field, hazards, markets and priorities."}</p>
        </div>
        <span className={`smart-source ${source === "deepseek+model" ? "is-ai" : ""}`}>
          {guidanceQ.isFetching ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />}
          {source === "deepseek+model" ? "EarthNet + DeepSeek guidance" : my ? "EarthNet ဒေသခန့်မှန်းချက်" : "EarthNet district intelligence"}
        </span>
      </header>

      <div className="smart-preference-panel">
        <div className="smart-preference-controls">
          <label>
            <span><SlidersHorizontal size={13} />{my ? "အဓိက ဦးစားပေးချက်" : "Your main priority"}</span>
            <select value={goal} onChange={(event) => setGoal(event.target.value)}>
              <option value="balanced">{my ? "ချိန်ခွင်လျှာ" : "Balanced plan"}</option>
              <option value="soil">{my ? "မြေဆီလွှာ" : "Build soil"}</option>
              <option value="water">{my ? "ရေချွေတာရေး" : "Save water"}</option>
              <option value="uncertainty">{my ? "အန္တရာယ်လျှော့ချရေး" : "Reduce uncertainty"}</option>
              <option value="cost">{my ? "ကုန်ကျစရိတ်" : "Manage costs"}</option>
              <option value="market">{my ? "ဈေးကွက်" : "Market opportunity"}</option>
            </select>
          </label>
          <label className="smart-opinion">
            <span>{my ? "သင့်အကြံ သို့မဟုတ် စိတ်ကူး" : "Your idea or preference"}</span>
            <input value={opinion} onChange={(event) => setOpinion(event.target.value)} placeholder={my ? "ဥပမာ — အလုပ်သမားနည်းပြီး ရေချွေတာတဲ့ သီးနှံလိုချင်တယ်" : "e.g. I prefer a low-labour crop that uses less water"} maxLength={600} />
          </label>
          <button type="button" onClick={() => { setAppliedOpinion(opinion); if (opinion === appliedOpinion) void guidanceQ.refetch(); }}>
            <Sparkles size={14} />{my ? "အကြံပြုချက်များ ပြန်တွက်ရန်" : "Apply & refresh"}
          </button>
        </div>
        <p className="smart-overview" aria-live="polite">
          {guidanceQ.data?.overview ?? (my ? `သီးနှံ ${recommendations.length} မျိုးကို ဒေသအခြေအနေနှင့် နှိုင်းယှဉ်ထားပါသည်။` : `${recommendations.length} options are ready to compare for this field and season.`)}
        </p>
      </div>

      <div className="smart-filter-row" role="group" aria-label={my ? "သီးနှံအမျိုးအစား" : "Crop family"}>
        {families.map((id) => (
          <button type="button" key={id} aria-pressed={family === id} onClick={() => { setFamily(id); setShowAll(false); }}>
            {my ? ({ all: "အားလုံး", cereal: "ကောက်ပဲသီးနှံ", legume: "ပဲအမျိုးအစား", vegetable: "ဟင်းသီးဟင်းရွက်", fruit: "သစ်သီး", other: "အခြား" }[id] ?? id) : ({ all: "All crops", cereal: "Cereals", legume: "Pulses", vegetable: "Vegetables", fruit: "Fruit", other: "Oilseed & other" }[id] ?? id)}
          </button>
        ))}
        <span>{filtered.length} {my ? "ရွေးချယ်စရာ" : "options"}</span>
      </div>

      <div className="smart-crop-grid" aria-live="polite">
        {visible.map((crop, index) => {
          const guide = guidanceQ.data?.guidance[crop.cropId];
          const reasons = crop.reasons.slice(0, 2);
          return (
            <article className="smart-crop-card" key={crop.cropId}>
              <div className="smart-crop-card-top">
                <span className="smart-crop-icon">{crop.img ? <span style={{ backgroundImage: `url(${crop.img})` }} /> : <Sprout size={20} />}</span>
                <span className="smart-crop-rank">#{index + 1}</span>
                <span className={`smart-fit smart-fit--${crop.fit}`}>{crop.score}<small>/100</small></span>
              </div>
              <h3>{my ? crop.nameMy : crop.name}</h3>
              <p className="smart-crop-latin">{my ? crop.name : crop.family}</p>
              <p className="smart-crop-reason">{guide?.reason ?? (my ? "ဒေသ၊ ရာသီနှင့် သင့်မြေအခြေအနေအရ ရွေးချယ်ထားသည်။" : "Ranked for this region, season and your field conditions.")}</p>
              <div className="smart-crop-window">
                <span><CloudRain size={12} />{crop.window?.sow ?? "—"}</span>
                <span>{my ? "ရိတ်သိမ်း" : "Harvest"} · {crop.window?.harvest ?? "—"}</span>
              </div>
              <div className="smart-reason-list">
                {(guide ? [{ key: "next", text: guide.nextStep }, { key: "watch", text: guide.watch }] : reasons.map((reason) => ({ key: reason.kind, text: (my ? reasonBurmese[reason.kind] : reasonEnglish[reason.kind]) ?? reason.kind.replace(/([A-Z])/g, " $1") }))).map((reason) => (
                  <p key={reason.key}>{reason.key === "watch" ? <TriangleAlert size={12} /> : <Check size={12} />}{reason.text}</p>
                ))}
              </div>
              <footer><span>{crop.yPot} t/ha <small>{my ? "ရည်ညွှန်းအထွက်" : "reference"}</small></span><span>{crop.fit.replace("-", " ")}<ArrowRight size={12} /></span></footer>
            </article>
          );
        })}
      </div>
      {!visible.length && <p className="smart-empty"><Leaf size={16} />{my ? "ဤအမျိုးအစားအတွက် ရာသီစိုက်ပျိုးချိန်ရှိသော သီးနှံ မရှိသေးပါ။" : "No crops in this group have a window for the selected season."}</p>}
      {filtered.length > 6 && (
        <button type="button" className="smart-show-all" onClick={() => setShowAll((value) => !value)}>
          {showAll ? (my ? "အဓိကရွေးချယ်မှုများသာ ပြရန်" : "Show top options") : (my ? `ရွေးချယ်စရာ ${filtered.length} ခုလုံး ကြည့်ရန်` : `Explore all ${filtered.length} options`)}
          <ChevronDown size={15} className={showAll ? "rotate-180" : ""} />
        </button>
      )}
      <p className="smart-method">
        {my ? "အမှတ် = ရာသီ + ဒေသ + မြေ + ရေ + လှည့်စိုက်မှု + ဘေး + ဈေးကွက် + သင့်ဦးစားပေးချက်" : "Fit score = season + region + soil + water + rotation + hazards + market + your priorities"}
        {predictions ? ` · ${predictions.anchor_date}` : ""}{prices ? ` · WFP ${prices.meta.coverage_end}` : ""}
      </p>
    </section>
  );
}

