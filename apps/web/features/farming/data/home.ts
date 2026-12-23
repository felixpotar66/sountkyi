import type { Language } from "../types";

// Every visible string on the public homepage lives here so both languages stay
// in sync. Adding a string to `en` requires a matching `my` value (HomeCopy).
const en = {
  tagline: "Earth intelligence for smarter farming decisions",
  nav: ["Home", "Features", "How it works", "About"],
  start: "Get started",
  cropPrices: "Crop prices",
  savedFields: "Saved fields",
  aiAdvisor: "AI Advisor",
  open: "Open",
  openStep: "Open this step",
  menu: "Menu",
  eyebrow: "NASA Space Apps Challenge 2026 · Magway",
  h1a: "Know your land.",
  h1b: "Plan your future.",
  sub: "Map your farm, understand NASA weather signals, and turn evidence into practical next checks — alongside crop calendars and planning scenarios.",
  draw: "Draw my field",
  explore: "Explore Myanmar in 3D",
  demo: "Try the Magway demo farm",
  heroAlt: "Green farm fields at sunset in Magway",
  heroTemperature: "Temperature",
  heroRainfall: "Rainfall (7d)",
  heroSoil: "Soil moisture",
  heroModerate: "Moderate",
  heroSample: "Sample values · illustrative image",
  disclaimerTitle: "Exploratory, not prescriptive.",
  disclaimer:
    "Satellite context supports local judgment; it does not replace field checks or agronomic advice.",
  featEyebrow: "Built for better farm decisions",
  featTitle: "Earth data, made useful on your farm",
  featSub:
    "A focused toolkit that turns field location and satellite context into clearer next steps.",
  features: {
    mapping: {
      title: "Smart farm mapping",
      description: "Draw and save your field boundary on satellite imagery.",
    },
    observations: {
      title: "NASA Earth observations",
      description: "POWER weather history, GPM rainfall, and labeled MODIS and SMAP layers.",
    },
    planning: {
      title: "Crop planning",
      description: "Compare local crop-calendar options for your season.",
    },
    prices: {
      title: "Crop prices",
      description: "Check crop prices by crop, region and market.",
    },
    advisor: {
      title: "AI Advisor",
      description: "Ask about crops, pests and weather, or share a plant photo. No account needed.",
    },
  },
  howEyebrow: "A clear path from field to decision",
  howTitle: "Four simple steps",
  steps: {
    map: {
      title: "Map your farm",
      description: "Draw your field and add crop, season and water details.",
    },
    signals: {
      title: "Understand the signals",
      description: "Compare NASA rainfall and temperature with past years.",
    },
    checks: {
      title: "Choose next checks",
      description: "Review possible causes and practical field checks.",
    },
    season: {
      title: "Plan your season",
      description: "Compare crop options and edit a what-if plan.",
    },
  },
  ctaEyebrow: "YOUR FARM · YOUR DATA · YOUR DECISIONS",
  ctaTitle: "Know your land. Plan your future.",
  ctaSub: "Start with a field location and explore evidence you can check locally.",
  dataLine: "Data: NASA POWER · GPM IMERG · FAO Crop Calendar",
};

export type HomeCopy = typeof en;
export type HomeFeatureKey = keyof HomeCopy["features"];
export type HomeStepKey = keyof HomeCopy["steps"];

const my: HomeCopy = {
  tagline: "စိုက်ပျိုးရေး ဆုံးဖြတ်ချက်ကောင်းများအတွက် ကမ္ဘာ့ဒေတာ",
  nav: ["ပင်မ", "လုပ်ဆောင်ချက်များ", "အသုံးပြုပုံ", "အကြောင်း"],
  start: "စတင်မည်",
  cropPrices: "သီးနှံဈေးနှုန်းများ",
  savedFields: "သိမ်းထားသောလယ်ကွင်းများ",
  aiAdvisor: "AI စိုက်ပျိုးရေးအကြံပေး",
  open: "ဖွင့်မည်",
  openStep: "ဤအဆင့်ကို ဖွင့်မည်",
  menu: "မီနူး",
  eyebrow: "NASA Space Apps Challenge 2026 · မကွေး",
  h1a: "မြေကို သိပါ။",
  h1b: "အနာဂတ်ကို စီစဉ်ပါ။",
  sub: "သင့်လယ်ကွင်းကို မြေပုံဆွဲပြီး NASA ရာသီဥတု အချက်အလက်များကို နားလည်ကာ လက်တွေ့ကျသော နောက်တစ်ဆင့်များ ရယူပါ။",
  draw: "လယ်ကွင်း ဆွဲမည်",
  explore: "မြန်မာ့မြေပုံကို 3D ဖြင့် ကြည့်မည်",
  demo: "မကွေး နမူနာလယ် စမ်းကြည့်ရန်",
  heroAlt: "မကွေးရှိ နေဝင်ချိန် လယ်ကွင်းစိမ်းများ",
  heroTemperature: "အပူချိန်",
  heroRainfall: "မိုးရေချိန် (၇ ရက်)",
  heroSoil: "မြေစိုဓာတ်",
  heroModerate: "အလယ်အလတ်",
  heroSample: "နမူနာတန်ဖိုးများ · သရုပ်ဖော်ပုံ",
  disclaimerTitle: "စူးစမ်းရန်သာ—အမိန့်မဟုတ်ပါ။",
  disclaimer:
    "ဂြိုဟ်တု အချက်အလက်များသည် ဒေသခံ ဆုံးဖြတ်ချက်ကို အထောက်အကူပြုသည်။ ကွင်းဆင်းစစ်ဆေးချက် သို့မဟုတ် စိုက်ပျိုးရေး အကြံပေးချက်ကို အစားထိုးမည် မဟုတ်ပါ။",
  featEyebrow: "ပိုကောင်းသော ဆုံးဖြတ်ချက်များအတွက်",
  featTitle: "သင့်လယ်အတွက် အသုံးဝင်သော ကမ္ဘာ့ဒေတာ",
  featSub: "တည်နေရာနှင့် ဂြိုဟ်တုဒေတာကို ရှင်းလင်းသော နောက်တစ်ဆင့်များအဖြစ် ပြောင်းပေးသည်။",
  features: {
    mapping: {
      title: "စမတ်ကျသော လယ်ကွင်း မြေပုံဆွဲခြင်း",
      description: "ဂြိုဟ်တုဓာတ်ပုံပေါ်တွင် သင့်လယ်ကွက် နယ်နိမိတ်ကို ဆွဲပြီး သိမ်းထားပါ။",
    },
    observations: {
      title: "NASA ကမ္ဘာမြေ စောင့်ကြည့်ချက်များ",
      description: "POWER ရာသီဥတု မှတ်တမ်း၊ GPM မိုးရေချိန်နှင့် အမည်တပ်ထားသော MODIS နှင့် SMAP အလွှာများ။",
    },
    planning: {
      title: "သီးနှံ စီစဉ်မှု",
      description: "သင့်ရာသီအတွက် ဒေသခံ သီးနှံပြက္ခဒိန် ရွေးချယ်စရာများကို နှိုင်းယှဉ်ပါ။",
    },
    prices: {
      title: "သီးနှံဈေးနှုန်းများ",
      description: "သီးနှံ၊ ဒေသနှင့် ဈေးကွက်အလိုက် ဈေးနှုန်းများကို ကြည့်ပါ။",
    },
    advisor: {
      title: "AI စိုက်ပျိုးရေးအကြံပေး",
      description: "သီးနှံ၊ ပိုးမွှားနှင့် ရာသီဥတုအကြောင်း မေးမြန်းပါ၊ အပင်ဓာတ်ပုံလည်း ပို့နိုင်ပါသည်။ အကောင့်ဝင်ရန် မလိုပါ။",
    },
  },
  howEyebrow: "လယ်မှ ဆုံးဖြတ်ချက်အထိ",
  howTitle: "ရိုးရှင်းသော အဆင့် ၄ ဆင့်",
  steps: {
    map: {
      title: "သင့်လယ်ကွင်းကို မြေပုံဆွဲပါ",
      description: "လယ်ကွင်းဆွဲပြီး သီးနှံ၊ ရာသီနှင့် ရေအခြေအနေ အချက်အလက်များ ထည့်ပါ။",
    },
    signals: {
      title: "အချက်ပြချက်များကို နားလည်ပါ",
      description: "NASA မိုးရေချိန်နှင့် အပူချိန်ကို ယခင်နှစ်များနှင့် နှိုင်းယှဉ်ပါ။",
    },
    checks: {
      title: "နောက်တစ်ဆင့် စစ်ဆေးချက်များ ရွေးပါ",
      description: "ဖြစ်နိုင်သော အကြောင်းရင်းများနှင့် လက်တွေ့ ကွင်းဆင်းစစ်ဆေးချက်များကို ပြန်လည်သုံးသပ်ပါ။",
    },
    season: {
      title: "သင့်ရာသီကို စီစဉ်ပါ",
      description: "သီးနှံ ရွေးချယ်စရာများကို နှိုင်းယှဉ်ပြီး ဖြစ်နိုင်ခြေ စီမံချက်ကို ပြင်ဆင်ပါ။",
    },
  },
  ctaEyebrow: "သင့်လယ်ကွင်း · သင့်ဒေတာ · သင့်ဆုံးဖြတ်ချက်များ",
  ctaTitle: "မြေကို သိပါ။ အနာဂတ်ကို စီစဉ်ပါ။",
  ctaSub: "လယ်တည်နေရာဖြင့် စတင်ပါ။",
  dataLine: "ဒေတာ: NASA POWER · GPM IMERG · FAO သီးနှံပြက္ခဒိန်",
};

export const HOME_COPY: Record<Language, HomeCopy> = { en, my };

// All feature cards and steps are navigable. Destinations are public URLs;
// process pages gracefully fall back to the field-drawing step without a farm.
export const HOME_FEATURE_DESTINATIONS: Record<HomeFeatureKey, string> = {
  mapping: "/draw",
  observations: "/results",
  planning: "/rotation/baseline",
  prices: "/agromind/prices",
  advisor: "/advisor",
};

export const HOME_STEP_DESTINATIONS: Record<HomeStepKey, string> = {
  map: "/draw",
  signals: "/results",
  checks: "/rotation/baseline",
  season: "/rotation/custom",
};
