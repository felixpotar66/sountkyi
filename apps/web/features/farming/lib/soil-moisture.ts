/** NASA POWER daily soil wetness (GWETTOP/GWETROOT, GEOS-IT model) for a field point. No login needed. */
// The direct POWER URL stays available for server-side callers (the advisor's
// farmObservations tool already runs on the server); the browser uses the
// /api/nasa/soil proxy via buildSoilUrl instead.
import { buildPowerSoilUrl } from "./nasa-urls";
export { buildPowerSoilUrl as soilUrl };

export interface SoilDay {
  date: string;
  top: number | null;
  root: number | null;
  rain: number | null;
  temp: number | null;
}
export type Trend = "rising" | "falling" | "steady" | "unknown";
export type Stress = "low" | "moderate" | "high" | "unknown";
export interface SoilAnalysis {
  latest: SoilDay | null;
  avg7Top: number | null;
  avg7Root: number | null;
  trend: Trend;
  stress: Stress;
  validDays7: number;
  rain7: number | null;
  temp7: number | null;
}

type Raw = { properties?: { parameter?: Record<string, Record<string, number>> } };
const clean = (v: number | undefined) => (typeof v === "number" && v > -900 ? v : null);
const wetness = (v: number | undefined) =>
  typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 1 ? v : null;

export function parseSoil(raw: Raw): SoilDay[] {
  const p = raw.properties?.parameter ?? {};
  const dates = Object.keys(p["GWETROOT"] ?? p["GWETTOP"] ?? {}).sort();
  return dates.map((k) => ({
    date: `${k.slice(0, 4)}-${k.slice(4, 6)}-${k.slice(6, 8)}`,
    top: wetness(p["GWETTOP"]?.[k]),
    root: wetness(p["GWETROOT"]?.[k]),
    rain: clean(p["PRECTOTCORR"]?.[k]),
    temp: clean(p["T2M"]?.[k]),
  }));
}

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export function analyzeSoil(days: SoilDay[], today = new Date()): SoilAnalysis {
  const valid = days
    .filter((d) => d.root !== null || d.top !== null)
    .sort((a, b) => a.date.localeCompare(b.date));
  const latest = valid.at(-1) ?? null;
  const end = latest ? Date.parse(`${latest.date}T00:00:00Z`) : NaN;
  const age = (today.getTime() - end) / 86400000;
  const recent = Number.isFinite(age) && age >= 0 && age <= 7;
  const last7 = recent
    ? valid.filter((d) => {
        const diff = (end - Date.parse(`${d.date}T00:00:00Z`)) / 86400000;
        return diff >= 0 && diff < 7;
      })
    : [];
  const prev7 = recent
    ? valid.filter((d) => {
        const diff = (end - Date.parse(`${d.date}T00:00:00Z`)) / 86400000;
        return diff >= 7 && diff < 14;
      })
    : [];
  const avg7Root = mean(last7.flatMap((d) => (d.root === null ? [] : [d.root])));
  const avg7Top = mean(last7.flatMap((d) => (d.top === null ? [] : [d.top])));
  const prevRoot = mean(prev7.flatMap((d) => (d.root === null ? [] : [d.root])));
  let trend: Trend = "unknown";
  if (
    last7.filter((d) => d.root !== null).length >= 5 &&
    prev7.filter((d) => d.root !== null).length >= 5 &&
    avg7Root !== null &&
    prevRoot !== null
  ) {
    const diff = avg7Root - prevRoot;
    trend = diff > 0.03 ? "rising" : diff < -0.03 ? "falling" : "steady";
  }
  // Never judge stress from fewer than 5 observations.
  let stress: Stress = "unknown";
  if (last7.filter((d) => d.root !== null).length >= 5 && avg7Root !== null)
    stress = avg7Root < 0.3 ? "high" : avg7Root < 0.5 ? "moderate" : "low";
  const rains = last7.flatMap((d) => (d.rain === null ? [] : [d.rain]));
  return {
    latest,
    avg7Top,
    avg7Root,
    trend,
    stress,
    validDays7: last7.length,
    rain7: rains.length === 7 ? rains.reduce((a, b) => a + b, 0) : null,
    temp7: mean(last7.flatMap((d) => (d.temp === null ? [] : [d.temp]))),
  };
}

export function soilAdvice(a: SoilAnalysis, lang: "en" | "my"): string[] {
  const my = lang === "my";
  if (a.stress === "unknown")
    return [
      my
        ? "ဂြိုဟ်တုအချက်အလက် လုံလောက်စွာ မရသေးသဖြင့် ရေငတ်မှုကို မဆုံးဖြတ်နိုင်ပါ။ မြေကို လက်ဖြင့် စစ်ဆေးပါ။"
        : "Not enough recent satellite data to judge water stress. Check the soil by hand.",
    ];
  const out: string[] = [];
  const hot = a.temp7 !== null && a.temp7 >= 32;
  const dry = a.rain7 !== null && a.rain7 < 5;
  if (a.stress === "high")
    out.push(
      my
        ? "ရေငတ်နိုင်ခြေ မြင့်ပါသည်။ ရေပေးရန် မဆုံးဖြတ်မီ မြေ ၁၀–၁၅ စင်တီမီတာ အနက်တွင် စိုထိုင်းဆကို လက်ဖြင့် စစ်ပါ။"
        : "Water stress is likely. Before irrigating, check moisture 10–15 cm deep by hand.",
    );
  else if (a.stress === "moderate")
    out.push(
      my
        ? "မြေစိုထိုင်းဆ အလယ်အလတ်ဖြစ်သည်။ အပင်ရွက်ညှိုးခြင်း ရှိ/မရှိ နေ့စဉ် စောင့်ကြည့်ပါ။"
        : "Soil moisture is moderate. Watch daily for leaf wilting.",
    );
  else
    out.push(
      my
        ? "မြေစိုထိုင်းဆ လုံလောက်ပုံရသည်။ ယခုအချိန် ရေထပ်ပေးရန် မလိုနိုင်ပါ—ရေဝပ်ခြင်းကို သတိထားပါ။"
        : "Soil looks moist enough. Extra water may not be needed — watch for waterlogging.",
    );
  if (a.trend === "falling")
    out.push(
      my
        ? "ပြီးခဲ့သော ၇ ရက်အတွင်း စိုထိုင်းဆ ကျဆင်းနေသည်။ နောက်ရက်များတွင် ပြန်စစ်ပါ။"
        : "Moisture fell over the last 7 days. Re-check in the coming days.",
    );
  if (hot && dry)
    out.push(
      my
        ? "ပူပြီး မိုးနည်းနေသည်။ ရေပေးရန် လိုအပ်နိုင်သည်—နံနက်စောစော သို့မဟုတ် ညနေ ပေးပါ။"
        : "Hot and little rain. Irrigation may be needed — water early morning or evening.",
    );
  out.push(
    my
      ? "ဤတန်ဖိုးသည် NASA POWER မော်ဒယ်၏ ၀.၅° × ၀.၆၂၅° ဧရိယာအတွက်သာ ဖြစ်ပြီး လယ်ကွက်၏ တိုက်ရိုက်တိုင်းတာချက် မဟုတ်ပါ။ ရေငတ်နိုင်ခြေသည် အကြမ်းဖျဉ်းစစ်ဆေးချက်သာ ဖြစ်သည်။"
      : "NASA POWER uses a 0.5° × 0.625° model grid, not a direct field measurement. Water stress is a screening indicator, not a crop diagnosis.",
  );
  return out;
}
