"use client";

import { useLocalWeather } from "@/features/national/useLocalWeather";
import { myanmarDay } from "@/lib/data/weather";
import { useFieldDistrict } from "@/features/national/useFieldDistrict";
import { usePublicJson } from "@/lib/data/hooks";
import type { MarketData } from "@/lib/data/markets";
import { useApp } from "../../lib/AppContext";
import { useI18n } from "../../lib/useI18n";
import { evidenceFor } from "../../lib/planning";
import { buildRotationSet } from "../../lib/rotation";
import type { FieldFarm, FarmSetup, RotationSet } from "../../types";
import { regionLabel } from "../../lib/atlas";
import { atlasCode } from "@/lib/data/places";

export function PlanningSummary({
  farm,
  setup,
  plans,
  now,
}: {
  farm: FieldFarm;
  setup: FarmSetup;
  plans: RotationSet;
  now: Date;
}) {
  const { patchFarm } = useApp();
  const { language, cropName } = useI18n();
  const my = language === "my";
  const { district, predictions } = useFieldDistrict(farm);
  const weather = useLocalWeather(district?.id);
  const prices = usePublicJson<MarketData>("/data/farmer/prices.json");
  if (!district || !predictions) return null;
  const latest = evidenceFor(district, predictions.anchor_date, prices.data);
  const saved = farm.evidence;
  const top = predictions.hazards.find((h) => h.id === district.composite.top);
  const first = plans.alternatives[0];
  const stats = [
    [
      my ? "ခရိုင်အန္တရာယ်" : "Leading district risk",
      (my ? top?.label_my : top?.label) + " · " + district.composite.score + "/100",
      predictions.anchor_date,
    ],
    ...(weather
      ? [
          [
            weather.time[15] < myanmarDay()
              ? my
                ? "ယခင်မိုးရေချိန်"
                : "Past outlook"
              : my
                ? "၁၆ ရက် မိုးရေချိန်"
                : "16-day rainfall",
            weather.total + " mm",
            weather.time[0] + " – " + weather.time[15],
          ],
        ]
      : []),
    ...(first?.cropId
      ? [
          [
            my ? "အလှည့်ကျသီးနှံ" : "Rotation option",
            cropName(first.cropId),
            my ? "သီးနှံမျိုးစုံ" : "Crop diversity",
          ],
        ]
      : []),
  ];
  const changed =
    prices.data &&
    (!saved ||
      (latest.date >= saved.date &&
        latest.marketMonth >= saved.marketMonth &&
        JSON.stringify(saved) !== JSON.stringify(latest)));
  const proposed = changed ? buildRotationSet(setup, undefined, now, latest) : null;
  const list = (set: RotationSet) =>
    set.alternatives.map((p) => (p.cropId ? cropName(p.cropId) : "")).join(" · ") || "—";
  return (
    <section className="my-5 rounded-2xl border border-line bg-panel p-5 text-ink">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <strong>
          {regionLabel(atlasCode(district), language)} · {district.name}
        </strong>
        <a href="#district-outlook-title" className="text-sm text-accent-strong">
          {my ? "ခရိုင်ဒေတာကြည့်ရန်" : "View district evidence"} ↓
        </a>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        {stats.map(([title, value, note]) => (
          <div key={title} className="rounded-xl border border-line bg-panel-2 p-3">
            <div className="text-xs text-muted">{title}</div>
            <p className="my-1 text-base font-semibold">{value}</p>
            <div className="text-xs text-muted">{note}</div>
          </div>
        ))}
      </div>
      {saved && (
        <details className="mt-3 text-sm leading-7">
          <summary className="cursor-pointer font-semibold">
            {my ? "ရွေးချယ်ပုံ" : "Why this plan?"} · {saved.date}
          </summary>
          <p>
            {my
              ? "သီးနှံအုပ်စုနှင့် စိုက်ချိန်ကို ဦးစားပေးပြီး ဒေသ၊ မြေသား၊ ရေကြီးမှု၊ မိုးခေါင်မှုနှင့် ဈေးနှုန်းပြောင်းလဲမှုတို့ဖြင့် နှိုင်းယှဉ်သည်။"
              : "The first alternative prioritizes crop family diversity and timing. Regional fit, soil, flood, drought and available price trends help rank comparable crops."}
          </p>
          <p>
            {my ? "ရေကြီး" : "Flood"} {saved.flood}/100 · {my ? "မိုးခေါင်" : "Drought"} {saved.drought}/100
          </p>
          {Object.keys(saved.trends).length > 0 && (
            <p>
              WFP · {saved.marketMonth} · {my ? "လက်လီဈေး လမ်းကြောင်း" : "Retail trends"}
            </p>
          )}
        </details>
      )}
      {changed && proposed && (
        <div className="mt-3 border-t border-line pt-3 text-sm leading-7">
          <p>
            {my ? "လက်ရှိ" : "Current"} · {list(plans)}
          </p>
          <p>
            {latest.date} · {list(proposed)}
          </p>
          <button
            type="button"
            className="btn btn-secondary mt-2"
            onClick={() => patchFarm(farm.id, (f) => ({ ...f, evidence: latest }))}
          >
            {my ? "ခရိုင်ဒေတာအသစ် သုံးပါ" : "Apply latest district data"}
          </button>
        </div>
      )}
    </section>
  );
}
