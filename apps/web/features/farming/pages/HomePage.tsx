"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  ArrowUpRight,
  ChevronRight,
  Compass,
  LandPlot,
  Layers,
  MessageSquare,
  Search,
  Sparkles,
} from "lucide-react";
import { atlasIds, capitalDistricts as capitalDistrictIds } from "@/lib/data/places";
import { usePublicJson } from "@/lib/data/hooks";
import type { NationalPredictions } from "@/lib/data/types";
import { LEVEL_COLORS } from "@/features/national/NationalWidgets";
import { AtlasScene } from "../components/atlas/AtlasScene";
import { SAMPLE_FIELDS, createSampleFarm } from "../data/demo";
import { useApp } from "../lib/AppContext";
import { REGION_NAMES, loadAtlas, regionLabel } from "../lib/atlas";
import { useI18n } from "../lib/useI18n";
import { useReducedMotion } from "../lib/useReducedMotion";
import { Link, useNavigate } from "../navigation";
import { ATLAS_COPY } from "../data/atlas-copy";
import "../styles/field-home.css";

export default function HomePage() {
  const { language, t } = useI18n();
  const { saveFarm, setActiveFarm } = useApp();
  const my = language === "my";
  const navigate = useNavigate();
  const motion = useReducedMotion();
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState("");
  const [hover, setHover] = useState("");
  const atlas = useQuery({
    queryKey: ["atlas"],
    networkMode: "offlineFirst",
    queryFn: ({ signal }) => loadAtlas(signal),
    staleTime: Infinity,
  });
  const predictions = usePublicJson<NationalPredictions>("/data/national/predictions.json");
  const copy = ATLAS_COPY[language];

  const choose = (code: string) => {
    if (selected !== code) {
      setSelected(code);
      setHover(code);
      return;
    }
    navigate("/draw?region=" + code);
  };

  const openSample = (sampleId: string) => {
    const farm = createSampleFarm(sampleId);
    saveFarm(farm);
    setActiveFarm(farm.id);
    navigate("/results");
  };

  const places = Object.keys(REGION_NAMES)
    .sort((a, b) => REGION_NAMES[a][0].localeCompare(REGION_NAMES[b][0]))
    .filter((code) =>
      REGION_NAMES[code]
        .join(" ")
        .toLowerCase()
        .replaceAll(" ", "")
        .includes(query.trim().toLowerCase().replaceAll(" ", "")),
    );

  const previewIso = selected || hover;
  const isCapital = previewIso === "MM-18";
  const previewRegionId = previewIso ? atlasIds[previewIso] : undefined;
  const previewRegion = predictions.data?.regions.find((r) => r.id === previewRegionId);
  const capitalDistricts = isCapital
    ? predictions.data?.districts.filter((district) => capitalDistrictIds.has(district.id)) ?? []
    : [];
  const leadingCapitalDistrict = capitalDistricts.length === capitalDistrictIds.size
    ? [...capitalDistricts].sort((a, b) => b.composite.score - a.composite.score)[0]
    : undefined;
  const previewComposite = leadingCapitalDistrict?.composite ?? previewRegion?.composite;
  const previewCci = leadingCapitalDistrict
    ? Math.round(capitalDistricts.reduce((sum, district) => sum + district.crop.cci * 10, 0) / capitalDistricts.length) / 10
    : previewRegion?.crop.cci;
  const previewYield = leadingCapitalDistrict
    ? Math.round(capitalDistricts.reduce((sum, district) => sum + district.yield.t_per_ha * 100, 0) / capitalDistricts.length) / 100
    : previewRegion?.yield.t_per_ha;
  const previewClimate = isCapital
    ? predictions.data?.regions.find((region) => region.id === "mandalay")
    : previewRegion;
  const previewTopHazard = predictions.data?.hazards.find((hazard) => hazard.id === previewComposite?.top);
  const previewRain = previewClimate?.outlook[0]?.expected_rain_mm;
  const previewTone = previewComposite
    ? LEVEL_COLORS[previewComposite.level]
    : "var(--accent-strong)";
  const hasPreview = Boolean(previewRegion || leadingCapitalDistrict);

  return (
    <main id="main" className="field-home">
      <header>
        <div>
          <p>
            <Compass size={16} />
            {my ? "မြန်မာနိုင်ငံ · လယ်ယာမြေပုံ" : "Myanmar · Field mapping"}
          </p>
          <h1>{my ? "သင့်ဒေသကို ရွေးပါ" : "Choose your region"}</h1>
          <span className="field-header-hint">
            {my
              ? "ပထမတစ်ချက် — ဒေသအချက်အလက်ကြည့်ရန် · ဒုတိယတစ်ချက် — လယ်မြေပုံဆွဲရန်"
              : "First tap to preview · second tap to map your field"}
          </span>
        </div>
        <div className="field-header-actions">
          <button
            type="button"
            onClick={() => openSample("demo-magway")}
            className="btn btn-primary btn-sm"
          >
            <Sparkles size={15} aria-hidden="true" />
            {my ? "အမြန် ခရိုင်ခန့်မှန်းချက်" : "Quick district outlook"}
          </button>
          <Link to="/farms">
            <LandPlot size={18} />
            {t("nav.savedFields")}
            <ArrowUpRight size={15} />
          </Link>
        </div>
      </header>

      <div className="field-grid">
        <section className="field-globe">
          {atlas.data ? (
            <AtlasScene
              features={atlas.data.features}
              regions={atlas.data.regions}
              selectedIso={previewIso || "Myanmar"}
              onSelectRegion={choose}
              language={language}
              copy={copy}
              layer="PRECTOTCORR"
              month={0}
              reducedMotion={motion}
            />
          ) : (
            <div className="atlas-loading" role="status">
              {atlas.isError ? <button onClick={() => atlas.refetch()}>{copy.retry}</button> : copy.loading}
            </div>
          )}
          <Link to="/explore">
            <Layers size={15} />
            {my ? "ရာသီဥတုမြေပုံ" : "Climate atlas"}
          </Link>

          {!hasPreview && !predictions.isLoading && (
            <div className="home-ai-preview home-region-empty" aria-live="polite">
              <Compass size={20} />
              <strong>{my ? "မြေပုံပေါ်တွင် ဒေသတစ်ခုကို နှိပ်ပါ" : "Tap a region on the map"}</strong>
              <p>{my ? "ဒေသအချက်အလက်များ ဤနေရာတွင် ပြပေးပါမည်။" : "Its crop, weather and hazard outlook will appear here before you draw."}</p>
            </div>
          )}
          {hasPreview && previewComposite && (
            <div className="home-ai-preview" aria-live="polite">
              <div className="home-ai-preview-head">
                <strong style={{ fontSize: "13px", color: "var(--ink-strong)" }}>
                  {regionLabel(previewIso, language)}
                </strong>
                <span
                  style={{
                    fontSize: "10px",
                    fontWeight: 700,
                    padding: "2px 7px",
                    borderRadius: 999,
                    background: `${previewTone}22`,
                    color: previewTone,
                  }}
                >
                  {previewTopHazard
                    ? my
                      ? previewTopHazard.label_my
                      : previewTopHazard.label
                    : previewComposite.top}{" "}
                  · {Math.round(previewComposite.score)}
                </span>
              </div>
              <div className="home-ai-preview-kpis">
                <div>
                  <span>{my ? "သီးနှံ CCI" : "Crop CCI"}</span>
                  <b>{previewCci}/100</b>
                </div>
                <div>
                  <span>{my ? "လာမည့်မိုး" : "Next mo."}</span>
                  <b>{previewRain !== undefined ? `${Math.round(previewRain)} mm` : "—"}</b>
                </div>
                <div>
                  <span>{my ? "အထွက်" : "Yield"}</span>
                  <b>{previewYield} t/ha</b>
                </div>
              </div>
              {isCapital && (
                <p className="home-region-confirm">
                  {my
                    ? "ခရိုင်မော်ဒယ် ၂ ခု · မန္တလေး ရာသီဥတု ဆက်စပ်အချက်အလက်"
                    : "2 district models · Mandalay seasonal climate"}
                </p>
              )}
              <p className="home-region-confirm">
                {my
                  ? `${regionLabel(previewIso, language)} ကို ရွေးထားပါသည်။ ဆက်လုပ်ရန် တစ်ချက်ထပ်နှိပ်ပါ။`
                  : `${regionLabel(previewIso, language)} selected. Tap again to continue.`}
              </p>
              <div className="home-ai-preview-actions">
                <button type="button" onClick={() => choose(previewIso)}>
                  {my ? "ဒေသကိုအတည်ပြု၍ စိုက်ခင်းဆွဲ" : "Confirm region & mark field"}
                  <ArrowRight size={13} />
                </button>
                <Link to="/advisor?mode=disaster" aria-label={my ? "AI အကြံ" : "AI Advisor"}>
                  <MessageSquare size={13} aria-hidden="true" />
                  {my ? "AI အကြံ" : "AI Advisor"}
                </Link>
              </div>
            </div>
          )}
        </section>

        <aside>
          <label>
            <Search size={17} />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label={my ? "ဒေသရှာရန်" : "Find a region"}
              placeholder={my ? "ဒေသရှာရန်" : "Find a region"}
            />
          </label>
          <div className="field-choices">
            {places.map((code) => (
              <button
                key={code}
                onClick={() => choose(code)}
                onMouseEnter={() => setHover(code)}
                onFocus={() => setHover(code)}
                aria-pressed={selected === code}
                className={selected === code ? "is-selected" : undefined}
              >
                <span>
                  {regionLabel(code, language)}
                  <small>{selected === code ? (my ? "တစ်ချက်ထပ်နှိပ်၍ ဆက်ရန်" : "Tap again to continue") : (my ? "နှိပ်၍ အချက်အလက်ကြည့်ရန်" : "Tap to preview")}</small>
                </span>
                {selected === code ? <ArrowRight size={15} /> : <ChevronRight size={15} />}
              </button>
            ))}
            {!places.length && (
              <p role="status">{my ? "ဒေသအမည်ကို ပြန်ရှာပါ" : "Try a different spelling."}</p>
            )}
          </div>
        </aside>
      </div>

      <section className="sample-fields-section" aria-labelledby="sample-fields-heading">
        <div className="sample-fields-head">
          <h2 id="sample-fields-heading">
            {my ? "တစ်ချက်နှိပ် စိုက်ခင်းနမူနာများ" : "1-click sample fields"}
          </h2>
          <span>
            {my
              ? "မြေပုံမဆွဲဘဲ ခန့်မှန်းချက်များကို ချက်ချင်း ကြည့်ရှုပါ"
              : "Jump straight into district forecasts, crop rotations, and soil moisture"}
          </span>
        </div>
        <div className="sample-fields-grid">
          {SAMPLE_FIELDS.map((sample) => (
            <button
              key={sample.id}
              type="button"
              className="sample-field-card"
              onClick={() => openSample(sample.id)}
            >
              <div className="sample-field-top">
                <span className="sample-field-badge">
                  <Sparkles size={11} aria-hidden="true" />
                  {my ? sample.regionLabelMy : sample.regionLabelEn}
                </span>
                <ArrowRight size={14} aria-hidden="true" style={{ color: "var(--muted)" }} />
              </div>
              <strong>{my ? sample.titleMy : sample.titleEn}</strong>
              <span className="sample-field-meta">{my ? sample.taglineMy : sample.taglineEn}</span>
              <span className="sample-field-cta">
                {my ? "ရလဒ်များ ချက်ချင်းကြည့်မည်" : "Open forecast"}
              </span>
            </button>
          ))}
        </div>
      </section>

      <div className="field-steps">
        {(my
          ? ["ဒေသရွေးပါ", "စိုက်ခင်းဆွဲပါ", "သီးနှံစီစဉ်ပါ"]
          : ["Choose region", "Mark field", "Plan crops"]
        ).map((step, i) => (
          <span key={step}>
            <b>{i + 1}</b>
            {step}
          </span>
        ))}
      </div>
    </main>
  );
}
