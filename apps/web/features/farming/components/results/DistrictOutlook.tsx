"use client";

import { ArrowRight, MessageSquare, TrendingUp } from "lucide-react";
import { useApp } from "../../lib/AppContext";
import type { FieldFarm } from "../../types";
import { DistrictBrief } from "@/features/national/DistrictBrief";
import { useFieldDistrict } from "@/features/national/useFieldDistrict";
import { Link } from "../../navigation";

export function DistrictOutlook({ farm }: { farm: FieldFarm }) {
  const { language } = useApp();
  const my = language === "my";
  const { district, predictions, loading } = useFieldDistrict(farm);
  if (loading) return <div className="mt-5 h-16 animate-pulse rounded-xl bg-panel-2" />;
  if (!district || !predictions)
    return (
      <Link to="/draw?edit=1" className="btn btn-secondary">
        {my ? "ခရိုင်ကို အတည်ပြုပါ" : "Confirm district on the map"}
      </Link>
    );
  const setup = farm.setup ?? farm.referenceSetup;
  const priceHref = `/agromind/prices?region=${encodeURIComponent(district.region_id)}`;
  const regionMeta = predictions.regions.find((r) => r.id === district.region_id);
  const regionDisplay = regionMeta
    ? my
      ? (regionMeta.name_my ?? regionMeta.name)
      : regionMeta.name
    : district.region_id;

  return (
    <div>
      <DistrictBrief
        district={district}
        predictions={predictions}
        language={language}
        key={farm.id}
        field={
          setup
            ? {
                season: setup.planningSeason,
                previousCrop: farm.setup?.currentCrop ?? farm.cropReference?.name ?? "",
                soil: setup.soilTexture === "unsure" ? null : setup.soilTexture,
                water:
                  setup.water === "rainfed" || setup.water === "not-sure"
                    ? setup.water
                    : "irrigated",
              }
            : undefined
        }
      />
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-panel px-4 py-3">
        <span className="text-xs text-muted">
          {my
            ? `${regionDisplay} ဒေသအတွက် WFP ဈေးနှုန်းခန့်မှန်းချက်နှင့် AI အကြံပေးသို့ တိုက်ရိုက်သွားပါ`
            : `Continue from ${regionDisplay} district outlook to 12-month WFP price forecasts`}
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <Link to={priceHref} className="btn btn-secondary btn-sm">
            <TrendingUp size={14} aria-hidden="true" />
            {my ? `${regionDisplay} ဈေးနှုန်းခန့်မှန်းချက်` : `${regionDisplay} crop prices`}
            <ArrowRight size={13} aria-hidden="true" />
          </Link>
          <Link to="/advisor?mode=disaster" className="btn btn-ghost btn-sm">
            <MessageSquare size={14} aria-hidden="true" />
            {my ? "AI အကြံပေး" : "AI Advisor"}
          </Link>
        </div>
      </div>
    </div>
  );
}
