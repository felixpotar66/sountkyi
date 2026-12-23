"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  Activity,
  ArrowDown,
  ArrowRight,
  ArrowUpRight,
  Building2,
  Check,
  CloudRain,
  Cpu,
  Database,
  FileText,
  Languages,
  LineChart,
  Map,
  MessageSquare,
  Moon,
  Radar,
  Satellite,
  ShieldAlert,
  Sparkles,
  Sprout,
  Sun,
  Tractor,
  Wheat,
} from "lucide-react";
import { BrandMark } from "@/components/shell/BrandMark";
import { PrefsSync } from "@/components/shell/PrefsSync";
import { Providers } from "@/components/providers/Providers";
import { usePublicJson } from "@/lib/data/hooks";
import type { NationalPredictions } from "@/lib/data/types";
import type { ModelsFile } from "@/lib/engine-types";
import { useT } from "@/lib/i18n";
import { usePrefs } from "@/stores/prefs";
import { cn } from "@/lib/utils";

function LiveTelemetryStrip({ locale }: { locale: "en" | "my" }) {
  const my = locale === "my";
  const predQ = usePublicJson<NationalPredictions>("/data/national/predictions.json");
  const modelsQ = usePublicJson<ModelsFile>("/data/models.json");
  const pred = predQ.data;
  const topHazardKey = pred?.national.max_hazard ?? "earthquake";
  const topHazard = pred?.hazards.find((h) => h.id === topHazardKey);
  const topScore = pred?.national.hazard_rank?.[topHazardKey];
  const production = pred ? (pred.national.production_forecast_t / 1_000_000).toFixed(1) : null;
  const pills = [
    {
      icon: Activity,
      tone: "text-accent-strong",
      label: my ? `${pred?.districts.length ?? 74} ခရိုင် စောင့်ကြည့်` : `${pred?.districts.length ?? 74} districts monitored`,
    },
    {
      icon: Cpu,
      tone: "text-water",
      label: modelsQ.data?.earth_net.test_metrics.score_mae !== undefined
        ? `EarthNet v1 · ${modelsQ.data.earth_net.test_metrics.score_mae.toFixed(3)} pt MAE`
        : "EarthNet v1",
    },
    {
      icon: ShieldAlert,
      tone: "text-hazard-strong",
      label: topScore !== undefined
        ? `${my ? (topHazard?.label_my ?? topHazardKey) : (topHazard?.label ?? topHazardKey)} · ${topScore.toFixed(0)}/100`
        : (my ? "အမျိုးသား ဘေးအန္တရာယ်" : "Multi-hazard outlook"),
    },
    {
      icon: Wheat,
      tone: "text-agri-strong",
      label: production ? `${production}M t · ${my ? "ထုတ်လုပ်မှု" : "forecast"}` : (my ? "သီးနှံအထွက် ခန့်မှန်း" : "Yield forecast"),
    },
    { icon: Sparkles, tone: "text-accent-strong", label: "DeepSeek AI" },
  ];

  return (
    <div className="gate-telemetry" aria-label={my ? "တိုက်ရိုက် AI အချက်အလက်အကျဉ်း" : "Live platform telemetry"}>
      <span className="gate-live"><i />{my ? "တိုက်ရိုက်ဒေတာ" : "LIVE PLATFORM"}</span>
      {pills.map(({ icon: Icon, tone, label }) => (
        <span key={label} className="gate-telemetry-pill">
          <Icon size={13} className={tone} aria-hidden />{label}
        </span>
      ))}
    </div>
  );
}

export default function ModeGatePage() {
  const t = useT();
  const theme = usePrefs((s) => s.theme);
  const setTheme = usePrefs((s) => s.setTheme);
  const locale = usePrefs((s) => s.locale);
  const setLocale = usePrefs((s) => s.setLocale);
  const [hovered, setHovered] = useState<"pro" | "farmer" | null>(null);
  const [scrolled, setScrolled] = useState(false);
  const my = locale === "my";
  const tr = (en: string, burmese: string) => (my ? burmese : en);

  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 360);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);

  const cards = [
    {
      id: "pro" as const,
      href: "/overview",
      icon: <Building2 size={28} />,
      title: t("gate.pro.title"),
      titleMy: t("gate.pro.titleMy"),
      desc: t("gate.pro.desc"),
      cta: t("gate.pro.cta"),
      points: ["gate.pro.p1", "gate.pro.p2", "gate.pro.p3"] as const,
      className: "gate-card--pro",
      number: "01",
    },
    {
      id: "farmer" as const,
      href: "/farmer",
      icon: <Tractor size={28} />,
      title: t("gate.farmer.title"),
      titleMy: t("gate.farmer.titleMy"),
      desc: t("gate.farmer.desc"),
      cta: t("gate.farmer.cta"),
      points: ["gate.farmer.p1", "gate.farmer.p2", "gate.farmer.p3"] as const,
      className: "gate-card--farmer",
      number: "02",
    },
  ];

  return (
    <Providers>
      <div className="gate-screen">
        <PrefsSync />
        <header className="gate-header">
          <Link href="/" className="gate-brand" aria-label="SountKyi home">
            <BrandMark size={38} />
            <span><strong>SountKyi</strong><small>{t("app.tagline")}</small></span>
          </Link>
          <nav className="gate-nav" aria-label={tr("Landing navigation", "ပင်မ လင့်များ")}>
            <a href="#how-it-works">{tr("How it works", "အလုပ်လုပ်ပုံ")}</a>
            <a href="#intelligence">{tr("Intelligence", "ထူးခြားချက်များ")}</a>
          </nav>
          <div className="gate-header-actions">
            <div className="gate-header-modes">
              <Link href="/overview"><Building2 size={14} />{tr("Professional", "ပရော်ဖက်ရှင်နယ်")}</Link>
              <Link href="/farmer"><Tractor size={14} />{tr("Farmer", "တောင်သူ")}</Link>
            </div>
            <button type="button" onClick={() => setLocale(my ? "en" : "my")} className="gate-icon-button gate-language" aria-label={my ? "Switch to English" : "မြန်မာသို့ ပြောင်းရန်"}>
              <Languages size={15} />{my ? "EN" : "မြန်မာ"}
            </button>
            <button type="button" onClick={() => setTheme(theme === "dark" ? "light" : "dark")} className="gate-icon-button" aria-label={theme === "dark" ? t("shell.theme.toLight") : t("shell.theme.toDark")}>
              {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          </div>
        </header>

        <main>
          <section className="gate-hero" id="choose">
            <div className="gate-aurora gate-aurora--one" />
            <div className="gate-aurora gate-aurora--two" />
            <div className="gate-orbits" aria-hidden>
              <i /><i /><i /><span><Satellite size={22} /></span>
            </div>
            <div className="gate-hero-content">
              <p className="gate-kicker"><span><Radar size={14} /></span>{t("gate.eyebrow")}</p>
              <h1>{tr("See the land. Understand what’s next.", "မြေကိုကြည့်ပါ။ အနာဂတ်ကို နားလည်ပါ။")}</h1>
              <p className="gate-hero-sub">
                {tr(
                  "Earth intelligence for every field and every decision across Myanmar — from a farmer’s next crop to a national response.",
                  "တောင်သူ၏ နောက်သီးနှံရွေးချယ်မှုမှ အမျိုးသားအဆင့် ဆုံးဖြတ်ချက်များအထိ မြန်မာနိုင်ငံတစ်ဝန်း လယ်ယာနှင့် ဘေးအန္တရာယ်ဆိုင်ရာ ထိုးထွင်းသိမြင်မှုများ။",
                )}
              </p>
              <div className="gate-cards">
                {cards.map((card) => (
                  <Link
                    key={card.id}
                    href={card.href}
                    onMouseEnter={() => setHovered(card.id)}
                    onMouseLeave={() => setHovered(null)}
                    className={cn("gate-card group", card.className, hovered && hovered !== card.id && "gate-card--dim")}
                  >
                    <div className="gate-card-top">
                      <span className="gate-card-icon">{card.icon}</span>
                      <span className="gate-card-number">{card.number} / 02</span>
                    </div>
                    <p className="gate-card-native">{card.titleMy}</p>
                    <h2>{card.title}</h2>
                    <p className="gate-card-desc">{card.desc}</p>
                    <ul>
                      {card.points.map((key) => <li key={key}><Check size={14} />{t(key)}</li>)}
                    </ul>
                    <span className="gate-card-cta">{card.cta}<ArrowRight size={17} /></span>
                  </Link>
                ))}
              </div>
              <LiveTelemetryStrip locale={locale} />
              <a href="#how-it-works" className="gate-scroll-cue">
                <span>{tr("Discover the platform", "ပလတ်ဖောင်းကို လေ့လာရန်")}</span><ArrowDown size={15} />
              </a>
            </div>
          </section>

          <section className="gate-section gate-how" id="how-it-works">
            <div className="gate-section-heading">
              <p className="gate-kicker">01 · {tr("THE WORKFLOW", "အလုပ်လုပ်ပုံ")}</p>
              <h2>{tr("From observation to action in three moves.", "သုံးခြေလှမ်းဖြင့် အချက်အလက်မှ လုပ်ဆောင်ချက်သို့။")}</h2>
              <p>{tr("A shared national intelligence layer powers two focused experiences. Choose your place, understand the signals, and move with confidence.", "အမျိုးသားဒေတာအလွှာတစ်ခုတည်းက အသုံးပြုမှုနှစ်မျိုးကို ပံ့ပိုးပေးသည်။ ဒေသရွေးပါ၊ အချက်ပြမှုများကို နားလည်ပါ၊ ယုံကြည်စိတ်ချရစွာ ဆုံးဖြတ်ပါ။")}</p>
            </div>
            <div className="gate-steps">
              {[
                { icon: Map, n: "01", title: tr("Locate", "ဒေသရွေးပါ"), text: tr("Select any state, region or district. Farmers can then draw the exact boundary of their field.", "ပြည်နယ်၊ တိုင်း သို့မဟုတ် ခရိုင်ကို ရွေးပါ။ တောင်သူများသည် မိမိလယ်ဧရိယာကို တိကျစွာ ဆွဲနိုင်သည်။"), tag: tr("14 regions · 74 districts", "တိုင်း ၁၄ ခု · ခရိုင် ၇၄ ခု") },
                { icon: LineChart, n: "02", title: tr("Understand", "နားလည်ပါ"), text: tr("Read crop condition, weather, six hazard classes and market movement as one connected picture.", "သီးနှံအခြေအနေ၊ ရာသီဥတု၊ ဘေး ၆ ခုနှင့် ဈေးကွက်လှုပ်ရှားမှုကို ပေါင်းစပ်၍ နားလည်ပါ။"), tag: tr("Computed signals, clear methods", "တွက်ချက်မှုနှင့် နည်းလမ်းများ ပွင့်လင်းစွာ") },
                { icon: Sparkles, n: "03", title: tr("Act", "ဆုံးဖြတ်ပါ"), text: tr("Compare crops, investigate an area, test scenarios and turn the evidence into a practical report.", "သီးနှံနှိုင်းယှဉ်ပါ၊ ဒေသလေ့လာပါ၊ အခြေအနေများစမ်းသပ်ပြီး အစီရင်ခံစာထုတ်ပါ။"), tag: tr("EarthNet + DeepSeek guidance", "EarthNet + DeepSeek လမ်းညွှန်ချက်များ") },
              ].map(({ icon: Icon, n, title, text, tag }) => (
                <article className="gate-step" key={n}>
                  <div className="gate-step-top"><span><Icon size={22} /></span><b>{n}</b></div>
                  <h3>{title}</h3><p>{text}</p><small>{tag}</small>
                </article>
              ))}
            </div>
          </section>

          <section className="gate-section gate-intelligence" id="intelligence">
            <div className="gate-national-visual">
              <div className="gate-map-image" role="img" aria-label={tr("NASA satellite view of Myanmar", "မြန်မာနိုင်ငံ၏ NASA ဂြိုဟ်တုပုံ")} />
              <div className="gate-map-scan" aria-hidden />
              <span className="gate-map-chip gate-map-chip--top"><Satellite size={13} />NASA · VIIRS</span>
              <span className="gate-map-chip gate-map-chip--left"><CloudRain size={14} />{tr("Weather + hazards", "ရာသီဥတု + ဘေးများ")}</span>
              <span className="gate-map-chip gate-map-chip--right"><Sprout size={14} />{tr("Crop condition", "သီးနှံအခြေအနေ")}</span>
              <div className="gate-map-caption"><span><i />{tr("NATIONAL COVERAGE", "အမျိုးသားလွှမ်းခြုံမှု")}</span><strong>92°E — 103°E</strong></div>
            </div>
            <div className="gate-intelligence-copy">
              <p className="gate-kicker">02 · {tr("ONE NATIONAL PICTURE", "တစ်နိုင်ငံလုံး မြင်ကွင်း")}</p>
              <h2>{tr("The whole country is the workspace.", "တစ်နိုင်ငံလုံးက သင့်လုပ်ငန်းဧရိယာဖြစ်သည်။")}</h2>
              <p>{tr("A live, interactive map brings national forecasts down to the districts that matter to you. Every score carries its units, source and computation method.", "အမျိုးသားခန့်မှန်းချက်များကို သင်လိုအပ်သော ခရိုင်အဆင့်အထိ interactive မြေပုံဖြင့် လေ့လာနိုင်သည်။ အမှတ်တိုင်းတွင် ယူနစ်၊ ရင်းမြစ်နှင့် တွက်ချက်နည်းပါဝင်သည်။")}</p>
              <ul>
                <li><span><ShieldAlert size={18} /></span><div><strong>{tr("Six connected hazard outlooks", "ဘေး ၆ ခု ပေါင်းစပ်ခန့်မှန်းချက်")}</strong><p>{tr("Flood, drought, cyclone, earthquake, wildfire and landslide — ranked nationwide.", "ရေကြီး၊ မိုးခေါင်၊ မုန်တိုင်း၊ ငလျင်၊ မီးလောင်၊ မြေပြို အန္တရာယ်များကို တစ်နိုင်ငံလုံး နှိုင်းယှဉ်ပါ။")}</p></div></li>
                <li><span><Sprout size={18} /></span><div><strong>{tr("Agriculture, down to the district", "ခရိုင်အဆင့် စိုက်ပျိုးရေး သုံးသပ်ချက်")}</strong><p>{tr("Crop condition, pest pressure, yield and three-month outlooks in one place.", "သီးနှံအခြေအနေ၊ ပိုးမွှား၊ အထွက်နှုန်းနှင့် သုံးလခန့်မှန်းချက်များ။")}</p></div></li>
                <li><span><Database size={18} /></span><div><strong>{tr("Evidence you can trace", "စစ်ဆေးနိုင်သော အထောက်အထား")}</strong><p>{tr("ERA5, USGS, NASA VIIRS, WFP and documented SountKyi models work together.", "ERA5, USGS, NASA VIIRS, WFP နှင့် SountKyi မော်ဒယ်များ ပူးပေါင်းဆောင်ရွက်သည်။")}</p></div></li>
              </ul>
              <Link href="/overview" className="gate-text-link">{tr("Open the national workspace", "အမျိုးသား workspace ဖွင့်ရန်")}<ArrowUpRight size={16} /></Link>
            </div>
          </section>

          <section className="gate-section gate-ai-section">
            <div className="gate-section-heading">
              <p className="gate-kicker">03 · {tr("INTELLIGENCE WITH A PURPOSE", "ရည်ရွယ်ချက်ရှိသော AI")}</p>
              <h2>{tr("AI that finishes the task.", "အလုပ်ကို အပြီးသတ်ပေးသော AI။")}</h2>
              <p>{tr("DeepSeek works behind the interface and beside the analyst — turning connected data into recommendations, investigations and scenarios.", "DeepSeek က နောက်ကွယ်တွင်လည်း လုပ်ဆောင်ပြီး ခွဲခြမ်းစိတ်ဖြာသူနှင့်အတူ လုပ်ဆောင်ပေးကာ ဒေတာများကို အကြံပြုချက်၊ လေ့လာမှုနှင့် simulation များအဖြစ် ပြောင်းလဲပေးသည်။")}</p>
            </div>
            <div className="gate-ai-grid">
              <article className="gate-ai-card gate-ai-card--recommendation">
                <div className="gate-ai-card-heading"><Sprout size={19} /><span>{tr("For the next season", "နောက်ရာသီအတွက်")}</span><Sparkles size={16} /></div>
                <h3>{tr("A field of possibilities, ranked clearly.", "ရွေးစရာများကို ရိုးရှင်းစွာ စဉ်ပေးသည်။")}</h3>
                <p>{tr("Crop choices reflect the current crop, region, water, soil, farmer priorities, hazards and market signals — not a generic list.", "လက်ရှိသီးနှံ၊ ဒေသ၊ ရေ၊ မြေ၊ တောင်သူ၏ ဦးစားပေးချက်၊ ဘေးနှင့် ဈေးကွက်အချက်များအပေါ် အခြေခံသော သီးနှံရွေးချယ်မှုများ။")}</p>
                <div className="gate-crop-stack">
                  {[
                    ["/data/farmer/img/green-gram.jpg", tr("Green gram", "ပဲစိမ်း"), tr("Rotation fit", "လှည့်စိုက်ကိုက်ညီမှု")],
                    ["/data/farmer/img/sesame.jpg", tr("Sesame", "နှမ်း"), tr("Dryland fit", "ခြောက်သွေ့ဒေသ ကိုက်ညီမှု")],
                    ["/data/farmer/img/groundnut.jpg", tr("Groundnut", "မြေပဲ"), tr("Soil + market", "မြေ + ဈေးကွက်")],
                  ].map(([image, name, reason]) => <div key={name}><span style={{ backgroundImage: `url(${image})` }} /><strong>{name}</strong><small>{reason}</small><Check size={14} /></div>)}
                </div>
                <Link href="/farmer" className="gate-text-link">{tr("Plan a field", "လယ်အတွက် စီစဉ်ရန်")}<ArrowRight size={15} /></Link>
              </article>
              <article className="gate-ai-card gate-ai-card--analyst">
                <div className="gate-ai-card-heading"><Building2 size={19} /><span>{tr("For the next decision", "နောက်ဆုံးဖြတ်ချက်အတွက်")}</span><Sparkles size={16} /></div>
                <h3>{tr("Ask. Investigate. Simulate. Report.", "မေးပါ။ လေ့လာပါ။ စမ်းသပ်ပါ။ အစီရင်ခံပါ။")}</h3>
                <p>{tr("A professional copilot with access to the same nationwide evidence — capable of shaping a simulation and explaining the result.", "အမျိုးသားဒေတာနှင့်ချိတ်ဆက်ထားသော professional copilot ဖြင့် simulation ပြုလုပ်ပြီး ရလဒ်များကို ရှင်းလင်းစွာ သုံးသပ်နိုင်သည်။")}</p>
                <div className="gate-terminal">
                  <div><i /><i /><i /><span>SOUNTKYI · AI ANALYST</span></div>
                  <p><MessageSquare size={14} />{tr("Compare this scenario with the baseline.", "ဤအခြေအနေကို အခြေခံနှင့် နှိုင်းယှဉ်ပါ။")}</p>
                  <p className="gate-terminal-answer"><Sparkles size={14} />{tr("Scenario ready. Here are the places with the largest change.", "Simulation အသင့်ပါ။ အပြောင်းအလဲအများဆုံး ဒေသများကို ကြည့်ပါ။")}</p>
                  <span className="gate-terminal-actions"><FileText size={13} />{tr("Report generated", "အစီရင်ခံစာ ပြီးစီး")}<Check size={13} /></span>
                </div>
                <Link href="/investigations" className="gate-text-link">{tr("Start an investigation", "လေ့လာမှု စတင်ရန်")}<ArrowRight size={15} /></Link>
              </article>
            </div>
          </section>

          <section className="gate-final">
            <div className="gate-final-orbit" aria-hidden />
            <p className="gate-kicker">{tr("YOUR LAND. YOUR NEXT MOVE.", "သင့်မြေ။ သင့်နောက်ခြေလှမ်း။")}</p>
            <h2>{tr("Start where you are.", "သင်ရှိနေသော နေရာမှ စတင်ပါ။")}</h2>
            <p>{tr("One platform. Two focused ways to understand and act.", "ပလတ်ဖောင်းတစ်ခု။ နားလည်ပြီး လုပ်ဆောင်ရန် နည်းလမ်းနှစ်ခု။")}</p>
            <div><Link href="/overview"><Building2 size={18} />{t("gate.pro.cta")}<ArrowRight size={17} /></Link><Link href="/farmer"><Tractor size={18} />{t("gate.farmer.cta")}<ArrowRight size={17} /></Link></div>
          </section>
        </main>

        <footer className="gate-footer"><span><BrandMark size={23} />SountKyi</span><p>{t("gate.footer")}</p><span>{tr("Earth intelligence for Myanmar", "မြန်မာ့ကမ္ဘာမြေထိုးထွင်းသိမြင်မှု")}</span></footer>
        <nav className={cn("gate-mode-dock", scrolled && "is-visible")} aria-label={tr("Choose your mode", "အသုံးပြုမည့်ပုံစံရွေးရန်")}>
          <span>{tr("Ready when you are", "အချိန်မရွေး စတင်နိုင်သည်")}</span>
          <Link href="/overview"><Building2 size={16} />{tr("Professional", "ပရော်ဖက်ရှင်နယ်")}<ArrowUpRight size={14} /></Link>
          <Link href="/farmer"><Tractor size={16} />{tr("Farmer", "တောင်သူ")}<ArrowUpRight size={14} /></Link>
        </nav>
      </div>
    </Providers>
  );
}
