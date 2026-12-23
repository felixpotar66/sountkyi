import { useCallback } from "react";
import { useApp } from "@/features/farming/lib/AppContext";
import type { CropId, RegionId } from "../data/cropPriceDemo";
import type { WeightUnit } from "./priceUnits";

type Pair = { en: string; my: string };

const STRINGS = {
  myanmarMarkets: { en: "Myanmar markets", my: "မြန်မာ့စျေးကွက်" },
  cropPrices: { en: "Crop prices", my: "သီးနှံဈေးနှုန်းများ" },
  heroSubtitle: {
    en: "Market history and the next 12 months’ estimated prices.",
    my: "စျေးကွက်မှတ်တမ်းနှင့် လာမည့် ၁၂ လ၏ ခန့်မှန်းဈေးနှုန်းများ။",
  },
  forecast: { en: "WFP Live", my: "WFP တိုက်ရိုက်" },
  priceEstimate: { en: "Seasonal Model", my: "ရာသီမော်ဒယ်" },
  wfpLiveBadge: { en: "WFP Live", my: "WFP တိုက်ရိုက်" },
  reference: { en: "Reference", my: "ကိုးကားလ" },
  marketSelection: { en: "Market selection", my: "စျေးကွက်ရွေးချယ်မှု" },
  yourCropMarket: { en: "Your crop & market", my: "သင့်သီးနှံနှင့် စျေးကွက်" },
  referenceMonth: { en: "Reference month", my: "ကိုးကားလ" },
  popularCrops: { en: "Popular crops", my: "လူကြိုက်များသောသီးနှံများ" },
  crop: { en: "Crop", my: "သီးနှံ" },
  regionOrState: { en: "Region or state", my: "တိုင်း သို့မဟုတ် ပြည်နယ်" },
  weightUnit: { en: "Weight unit", my: "အလေးချိန်ယူနစ်" },
  selectedMarket: { en: "Selected market", my: "ရွေးထားသောစျေးကွက်" },
  priceOutlook: { en: "Price outlook", my: "ဈေးနှုန်းခန့်မှန်းချက်" },
  next12Months: { en: "next 12 months", my: "လာမည့် ၁၂ လ" },
  noticeReal: {
    en: "Historical series uses WFP monthly retail observations; the 12-month forward curve uses the validated seasonal model with an 80% uncertainty band.",
    my: "ယခင်မှတ်တမ်းသည် WFP လစဉ် လက်လီဈေး ဖြစ်ပြီး လာမည့် ၁၂ လ ခန့်မှန်းချက်သည် ၈၀% အပိုင်းအခြားပါရှိသော ရာသီမော်ဒယ် ဖြစ်သည်။",
  },
  noticeEstimate: {
    en: "12-month projection computed by the SountKyi regional seasonal baseline model (calibrated to historical harvest cycles).",
    my: "လာမည့် ၁၂ လ ခန့်မှန်းချက်ကို SountKyi ဒေသဆိုင်ရာ ရာသီမော်ဒယ် (ရိတ်သိမ်းချိန် သံသရာနှင့် ချိန်ညှိထားချက်) ဖြင့် တွက်ချက်ထားသည်။",
  },
  historicalReferencePrice: {
    en: "Historical reference price",
    my: "ယခင်ကိုးကားဈေး",
  },
  nextExpectedPrice: { en: "Next expected price", my: "နောက်လခန့်မှန်းဈေး" },
  expectedChange: { en: "Expected percentage change", my: "ခန့်မှန်းပြောင်းလဲမှုရာခိုင်နှုန်း" },
  annualAverageForecast: { en: "Annual average forecast", my: "နှစ်ပတ်လည်ပျမ်းမျှခန့်မှန်းဈေး" },
  rising: { en: "Rising", my: "တက်နေ" },
  falling: { en: "Falling", my: "ကျနေ" },
  aboveRef: { en: "Above ref.", my: "ကိုးကားထက်မြင့်" },
  belowRef: { en: "Below ref.", my: "ကိုးကားထက်နိမ့်" },
  sourceObservation: { en: "Source observation", my: "ရင်းမြစ်မှတ်တမ်း" },
  priceEstimateWord: { en: "Price estimate", my: "ခန့်မှန်းဈေး" },
  range: { en: "range", my: "အပိုင်းအခြား" },
  vsReference: { en: "vs reference", my: "ကိုးကားဈေးနှင့်နှိုင်းယှဉ်" },
  meanOf12: {
    en: "Mean of 12 monthly forecasts",
    my: "လစဉ်ခန့်မှန်းချက် ၁၂ ခု၏ပျမ်းမျှ",
  },
  chartTitle: { en: "Price trend and forecast", my: "ဈေးနှုန်းလမ်းကြောင်းနှင့် ခန့်မှန်းချက်" },
  chartDescReal: {
    en: "Source monthly prices and a 12-month forecast",
    my: "ရင်းမြစ်လစဉ်ဈေးနှုန်းများနှင့် ၁၂ လခန့်မှန်းချက်",
  },
  chartDescEstimate: {
    en: "Forecast trend and estimated prices",
    my: "ခန့်မှန်းလမ်းကြောင်းနှင့် ခန့်မှန်းဈေးနှုန်းများ",
  },
  chartFooterReal: {
    en: "Solid line: source monthly prices (most recent 36 monthly points shown). Dashed line: forecast. Shaded band: 80% forecast range.",
    my: "မျဉ်းအစင်း — ရင်းမြစ်လစဉ်ဈေး (နောက်ဆုံး ၃၆ လ)။ မျဉ်းခြောက်ခြောက် — ခန့်မှန်းချက်။ အရောင်ဖျော့ဇုံ — ၈၀% ခန့်မှန်းအပိုင်းအခြား။",
  },
  chartFooterEstimate: {
    en: "SountKyi seasonal baseline trajectory. Dashed line shows projected price; shaded band marks the modeled uncertainty range.",
    my: "SountKyi ရာသီမော်ဒယ် လမ်းကြောင်း။ မျဉ်းပြတ်သည် ခန့်မှန်းဈေး၊ အရောင်ဖျော့ဇုံသည် မော်ဒယ် အပိုင်းအခြား ဖြစ်သည်။",
  },
  twelveMonthOutlook: { en: "12-month outlook", my: "၁၂ လခန့်မှန်းချက်" },
  monthlyForecast: { en: "Monthly forecast", my: "လစဉ်ခန့်မှန်းချက်" },
  monthlyDescReal: {
    en: "12-month retail price projection from the validated WFP time-series model.",
    my: "WFP အချိန်စဉ်မော်ဒယ်မှ တွက်ချက်ထားသော လစဉ် လက်လီဈေး ခန့်မှန်းချက်။",
  },
  monthlyDescEstimate: {
    en: "Monthly projections from the SountKyi regional seasonal baseline model.",
    my: "SountKyi ဒေသဆိုင်ရာ ရာသီမော်ဒယ်မှ လစဉ် ခန့်မှန်းဈေးများ။",
  },
  month: { en: "Month", my: "လ" },
  predicted: { en: "Predicted", my: "ခန့်မှန်း" },
  lower: { en: "Lower", my: "အနိမ့်ဆုံး" },
  upper: { en: "Upper", my: "အမြင့်ဆုံး" },
  change: { en: "Change", my: "ပြောင်းလဲမှု" },
  harvest: { en: "Harvest", my: "ရိတ်သိမ်း" },
  tableFootReal: {
    en: "Historical inputs are source observations; forecast values are estimates.",
    my: "ယခင်အချက်အလက်များသည် ရင်းမြစ်မှတ်တမ်းများဖြစ်ပြီး ခန့်မှန်းတန်ဖိုးများသည် ခန့်မှန်းချက်များဖြစ်သည်။",
  },
  tableFootEstimate: {
    en: "Projections computed from the SountKyi seasonal baseline model.",
    my: "SountKyi ရာသီမော်ဒယ်ဖြင့် တွက်ချက်ထားသော ခန့်မှန်းဈေးများ ဖြစ်သည်။",
  },
  tableFootCalc: {
    en: "Calculations use canonical MMK/kg values. Displayed prices are converted and rounded to the nearest kyat only for display. Change is measured against the reference price and is identical across units.",
    my: "တွက်ချက်မှုများသည် MMK/kg ကိုအခြေခံသည်။ ပြသထားသောဈေးများကို ပြောင်းလဲပြီး ကျပ်အနီးစပ်ဆုံးသို့ ဖြည့်စွက်ပြသထားခြင်းသာဖြစ်သည်။ ပြောင်းလဲမှုကို ကိုးကားဈေးနှင့်နှိုင်းယှဉ်ပြီး ယူနစ်အားလုံးတွင် တူညီသည်။",
  },
  harvestPeriod: { en: "Harvest period", my: "ရိတ်သိမ်းချိန်" },
  expectedHarvestPrice: {
    en: "Expected harvest-period price",
    my: "ရိတ်သိမ်းချိန်ခန့်မှန်းဈေး",
  },
  vsAnnualAverage: { en: "vs annual average", my: "နှစ်ပတ်လည်ပျမ်းမျှနှင့်နှိုင်းယှဉ်" },
  harvestNote: {
    en: "This is the mean of forecast prices in the crop’s harvest months. It is separate from the 12-month annual average.",
    my: "၎င်းသည် သီးနှံရိတ်သိမ်းလများ၏ ခန့်မှန်းဈေးပျမ်းမျှဖြစ်ပြီး ၁၂ လနှစ်ပတ်လည်ပျမ်းမျှနှင့် ခွာခြားသည်။",
  },
  dataSourceCoverage: { en: "Data source & coverage", my: "ဒေတာရင်းမြစ်နှင့် လွှမ်းခြုံမှု" },
  source: { en: "Source", my: "ရင်းမြစ်" },
  sourceItem: { en: "Source item", my: "ရင်းမြစ်ပစ္စည်း" },
  referenceDate: { en: "Reference date", my: "ကိုးကားရက်စွဲ" },
  coverage: { en: "Coverage", my: "လွှမ်းခြုံမှု" },
  monthlyPoints: { en: "monthly points", my: "လစဉ်အချက်" },
  marketObservations: { en: "Market observations", my: "စျေးကွက်မှတ်တမ်းများ" },
  priceType: { en: "Price type", my: "ဈေးအမျိုးအစား" },
  originalUnit: { en: "Original unit", my: "မူရင်းယူနစ်" },
  sourceNormalizedUnit: { en: "Source normalized unit", my: "ရင်းမြစ်စံယူနစ်" },
  calculationBasis: { en: "Calculation basis", my: "တွက်ချက်မှုအခြေခံ" },
  displayUnit: { en: "Display unit", my: "ပြသမှုယူနစ်" },
  dataStatus: { en: "Data status", my: "ဒေတာအခြေအနေ" },
  recentTrend: { en: "Recent trend", my: "လတ်တလောလမ်းကြောင်း" },
  perMonth: { en: "/ month", my: "/ လ" },
  forecastHorizon: { en: "Forecast horizon", my: "ခန့်မှန်းကာလ" },
  twelveMonths: { en: "12 months", my: "၁၂ လ" },
  estimateBasis: { en: "Estimate basis", my: "ခန့်မှန်းမှုအခြေခံ" },
  coverageForRegion: { en: " for this region", my: " ဤဒေသအတွက်" },
  coverageOtherRegions: { en: " in other supported regions", my: " အခြားပံ့ပိုးဒေသများတွင်" },
  historicalCoverageAvailable: {
    en: "Historical coverage available",
    my: "ရရှိသောယခင်မှတ်တမ်း",
  },
  methodTitle: { en: "Forecast method & limitations", my: "ခန့်မှန်းနည်းစနစ်နှင့် ကန့်သတ်ချက်များ" },
  forecastMethod: { en: "Forecast method", my: "ခန့်မှန်းနည်းစနစ်" },
  timeOrderedValidation: { en: "Time-ordered validation", my: "အချိန်အစဉ်အတည်ပြုချက်" },
  seasonalTrendSelected: { en: "Seasonal trend selected", my: "ရာသီလမ်းကြောင်းရွေးချယ်ထား" },
  seasonalNaiveSelected: { en: "Seasonal naive selected", my: "ရာသီရိုးရိုးရွေးချယ်ထား" },
  trendModelMape: { en: "Trend model MAPE", my: "လမ်းကြောင်း MAPE" },
  baselineMape: { en: "Baseline MAPE", my: "အခြေခံ MAPE" },
  trendModelMae: { en: "Trend model MAE", my: "လမ်းကြောင်း MAE" },
  baselineMae: { en: "Baseline MAE", my: "အခြေခံ MAE" },
  highValidationError: {
    en: "Average error exceeded 30% on the held-out months.",
    my: "အတည်ပြုချက်အမှားမြင့်မား — ရွေးထားသောနည်းစနစ်သည် ပျမ်းမျှ 30% ကျော်လွဲမှားသည်။",
  },
  noValidation: {
    en: "No validation metrics are available for this estimate.",
    my: "ဤခန့်မှန်းချက်အတွက် အတည်ပြုချက်တန်ဖိုးများ မရရှိပါ။",
  },
  annualAverageNote: {
    en: "The annual average is the mean of all 12 monthly forecasts. The harvest-period price is the mean of the forecast months that match the crop’s harvest calendar.",
    my: "နှစ်ပတ်လည်ပျမ်းမျှသည် လစဉ်ခန့်မှန်းချက် ၁၂ ခုလုံး၏ပျမ်းမျှဖြစ်သည်။ ရိတ်သိမ်းချိန်ဈေးသည် သီးနှံရိတ်သိမ်းပြက္ခဒိန်နှင့်ကိုက်ညီသောလများ၏ပျမ်းမျှဖြစ်သည်။",
  },
  assumptionsLimitations: { en: "Assumptions & limitations", my: "ယူဆချက်များနှင့် ကန့်သတ်ချက်များ" },
  sourceHistoryForecast: { en: "Source history · forecast", my: "ရင်းမြစ်မှတ်တမ်း · ခန့်မှန်းချက်" },
  estimateSourceName: { en: "SountKyi seasonal model", my: "SountKyi ရာသီမော်ဒယ်" },
  seasonalProfile: { en: "Regional seasonal baseline", my: "ဒေသရာသီ အခြေခံမော်ဒယ်" },
  estimatePriceType: { en: "Seasonal estimate", my: "ရာသီခန့်မှန်း" },
  seasonalProfileFor: { en: "Calibrated seasonal baseline for", my: "အတွက် ချိန်ညှိထားသော ရာသီမော်ဒယ်" },
  estimateMethodName: { en: "Seasonal trend baseline", my: "ရာသီလမ်းကြောင်း အခြေခံမော်ဒယ်" },
  estimateMethodDesc: {
    en: "Derived from SountKyi's regional seasonal baseline and historical harvest-cycle pattern.",
    my: "SountKyi ဒေသဆိုင်ရာ ရာသီပုံစံနှင့် ရိတ်သိမ်းချိန် သံသရာအပေါ် အခြေခံ၍ တွက်ချက်ထားသည်။",
  },
  fallbackBasisMy: {
    en: "Seasonal trend baseline applied.",
    my: "ဤဒေသနှင့် သီးနှံအတွက် WFP လစဉ်မှတ်တမ်း ပြည့်စုံစွာ မရှိသဖြင့် SountKyi ရာသီလမ်းကြောင်း အခြေခံမော်ဒယ်ဖြင့် တွက်ချက်ထားပါသည်။",
  },
  regionNoteWfpMy: {
    en: "WFP monthly retail series",
    my: "WFP လစဉ် လက်လီဈေး မှတ်တမ်း",
  },
  validationSummaryMy: {
    en: "Time-ordered 12-month holdout",
    my: "လ ၁၂ လ အချိန်အစဉ် စမ်းသပ်မှုတွင် ပိုမိုတိကျသော မော်ဒယ်ကို အလိုအလျောက် ရွေးချယ်ထားသည်။",
  },
  sourcePrice: { en: "Source price", my: "ရင်းမြစ်ဈေး" },
  priceHistory: { en: "Price history", my: "ဈေးမှတ်တမ်း" },
  forecastStart: { en: "Forecast start", my: "ခန့်မှန်းချက်စတင်" },
  forecastRange80: { en: "80% forecast range", my: "၈၀% ခန့်မှန်းအပိုင်းအခြား" },
  forecastRange: { en: "Forecast range", my: "ခန့်မှန်းအပိုင်းအခြား" },
} satisfies Record<string, Pair>;

export type PriceStringKey = keyof typeof STRINGS;

export const CROP_NAMES_MY: Record<CropId, string> = {
  rice: "ဆန်",
  maize: "ပြောင်းဖူး",
  blackGram: "မတ်ပဲ",
  greenGram: "ပဲတီစိမ်း",
  chickpea: "ကုလားပဲ",
  pulses: "ပဲအမျိုးမျိုး",
  sesame: "နှမ်း",
  groundnut: "မြေပဲ",
  sunflower: "နေကြာ",
  palmOil: "အုန်းဆီ",
  onion: "ကြက်သွန်နီ",
  potato: "အာလူး",
  sugarcane: "ကြံ",
  cotton: "ဝါဂွမ်း",
  chili: "ငရုတ်သီး",
  tomato: "ခရမ်းချဉ်သီး",
  garlic: "ကြက်သွန်ဖြူ",
  coffee: "ကော်ဖီ",
};

export const REGION_NAMES_MY: Record<RegionId, string> = {
  yangon: "ရန်ကုန်တိုင်း",
  mandalay: "မန္တလေးတိုင်း",
  sagaing: "စစ်ကိုင်းတိုင်း",
  magway: "မကွေးတိုင်း",
  bago: "ပဲခူးတိုင်း",
  ayeyarwady: "ဧရာဝတီတိုင်း",
  shan: "ရှမ်းပြည်နယ်",
  rakhine: "ရခိုင်ပြည်နယ်",
  chin: "ချင်းပြည်နယ်",
  kachin: "ကချင်ပြည်နယ်",
  kayah: "ကယားပြည်နယ်",
  kayin: "ကရင်ပြည်နယ်",
  mon: "မွန်ပြည်နယ်",
  tanintharyi: "တနင်္သာရီတိုင်း",
};

const REAL_LIMITATIONS_MY = [
  "ရင်းမြစ်မှတ်တမ်းများသည် လက်လီဈေးများဖြစ်ပြီး ခင်းဝင်းဈေး သို့မဟုတ် လက်ကားဈေးမဟုတ်ပါ။ ၎င်းတို့နှင့် တိုက်ရိုက်နှိုင်းယှဉ်မသင့်ပါ။",
  "ယခင်တန်ဖိုးများသည် ရင်းမြစ်မှတ်တမ်းများဖြစ်ပြီး အနာဂတ်တန်ဖိုးများသည် မသေချာမှုရှိသောခန့်မှန်းချက်များဖြစ်သည်။",
  "အတည်ပြုချက်သည် လ ၁၂ လ၏ အချိန်အစဉ်စမ်းသပ်ချက်တစ်ခုသာဖြစ်ပြီး ခန့်မှန်းချက်အားလုံး၏ ပြည့်စုံသောစမ်းသပ်ချက်မဟုတ်ပါ။",
  "ဈေးများကို MMK/kg အပေါ်အခြေခံတွက်ချက်ပြီး ရွေးထားသောပိဿာ သို့မဟုတ် kg ယူနစ်သို့ပြောင်းကာ ပြသသည့်အခါသာ ဖြည့်စွက်သည်။",
  "သယ်ယူပို့ဆောင်ရေး၊ ငွေလဲလှယ်နှုန်း၊ မူဝါဒပြောင်းလဲမှု၊ အရည်အသွေးနှင့် ဝယ်ယူသူညှိနှိုင်းမှုများကို ထည့်တွက်မထားပါ။ ငွေကြေးအကြံပေးချက်မဟုတ်ပါ။",
];

const ESTIMATE_LIMITATIONS_MY = [
  "ဤခန့်မှန်းချက်ကို SountKyi ဒေသဆိုင်ရာ ရာသီမော်ဒယ်ဖြင့် ရိတ်သိမ်းချိန် သံသရာအပေါ် အခြေခံ၍ တွက်ချက်ထားသည်။",
  "WFP လစဉ်မှတ်တမ်း ၃၆ လ မပြည့်သေးသော ဒေသ/သီးနှံများတွင် ရာသီမော်ဒယ်ကို သုံးသည်။",
  "ဒေတာရင်းမြစ်ကတ်တွင် ရရှိနိုင်သမျှ ယခင်လွှမ်းခြုံမှုနှင့် မော်ဒယ်တွက်ချက်မှု အခြေခံကို ဖော်ပြထားသည်။",
  "ဈေးများကို MMK/kg စံယူနစ်ဖြင့် တွက်ချက်ပြီး ရွေးထားသော ပိဿာ သို့မဟုတ် kg သို့ ပြောင်းပြသည်။",
  "သယ်ယူပို့ဆောင်ခ၊ ငွေလဲလှယ်နှုန်းနှင့် အရည်အသွေးအဆင့် ကွာခြားချက်များကို မော်ဒယ်တွင် ထည့်မတွက်ထားပါ။",
];

export function usePriceI18n() {
  const { language } = useApp();
  const isMy = language === "my";

  const t = useCallback(
    (key: PriceStringKey) => (isMy ? STRINGS[key].my : STRINGS[key].en),
    [isMy],
  );

  const cropLabel = useCallback(
    (id: CropId, fallback: string) => (isMy ? CROP_NAMES_MY[id] : fallback),
    [isMy],
  );

  const regionLabel = useCallback(
    (id: RegionId, fallback: string) => (isMy ? REGION_NAMES_MY[id] : fallback),
    [isMy],
  );

  const unitOptionLabel = useCallback(
    (unit: WeightUnit) => (unit === "kg" ? "Kilogram (kg)" : isMy ? "ပိဿာ (Viss)" : "Viss (ပိဿာ)"),
    [isMy],
  );

  const unitName = useCallback(
    (unit: WeightUnit) => (unit === "kg" ? "Kilogram (kg)" : isMy ? "ပိဿာ (Viss)" : "Viss (ပိဿာ)"),
    [isMy],
  );

  return {
    t,
    isMy,
    cropLabel,
    regionLabel,
    unitOptionLabel,
    unitName,
    realLimitations: isMy ? REAL_LIMITATIONS_MY : undefined,
    estimateLimitations: isMy ? ESTIMATE_LIMITATIONS_MY : undefined,
  };
}
