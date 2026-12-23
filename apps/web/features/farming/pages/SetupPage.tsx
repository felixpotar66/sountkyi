"use client";

import Image from "next/image";
import { Button } from "@/features/farming/ui/button";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "@/features/farming/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CircleHelp,
  CloudRain,
  Droplets,
  MapPin,
  Pencil,
  ShieldQuestion,
  Sprout,
  TrendingUp,
  Wallet,
  Waves,
} from "lucide-react";
const notebookLandscape = "/data/farmer/img/field-notebook.jpg";
const sandySoil = "/data/farmer/img/sandy.jpg";
const loamSoil = "/data/farmer/img/loam.jpg";
const claySoil = "/data/farmer/img/clay.jpg";
const summerSeason = "/data/farmer/img/summer.jpg";
const monsoonSeason = "/data/farmer/img/monsoon.jpg";
const postMonsoonSeason = "/data/farmer/img/post-monsoon.jpg";

const SEASON_PICTURES = {
  summer: summerSeason,
  monsoon: monsoonSeason,
  "post-monsoon": postMonsoonSeason,
} as const;
import { CropIllustration } from "../components/CropIllustration";
import { CropPictureSearch } from "../components/CropPictureSearch";
import { PageFooter } from "../components/PageFooter";
import { InlineNotice } from "../components/ui";
import { CROP_ORDER, CROPS, getCrop, SEASON_ORDER } from "../data/crops";
import { useApp } from "../lib/AppContext";
import { farmDisplayName } from "../lib/use-farm-plan";
import { defaultPlanningSeason } from "../lib/rotation";
import { previousCropFromText, supportedCropFromText } from "../lib/previous-crop";
import { hasCurrentCrop, stableJsonStringify } from "../lib/setup-validation";
import { recommendationSetup } from "../lib/recommendation-setup";
import { useFieldDistrict } from "@/features/national/useFieldDistrict";
import { usePublicJson } from "@/lib/data/hooks";
import type { MarketData } from "@/lib/data/markets";
import { evidenceFor } from "../lib/planning";
import { regionLabel } from "../lib/atlas";
import { useI18n } from "../lib/useI18n";
import type {
  CropId,
  Drainage,
  FarmSetup,
  Priority,
  Season,
  SoilTexture,
  UsualNext,
  WaterSource,
} from "../types";

type UsualKind = "same" | "crop" | "fallow" | "unknown";

interface Draft {
  currentCrop: CropId | undefined;
  currentCropSeason: Season | undefined;
  planningSeason: Season;
  usualKind: UsualKind;
  usualCrop: CropId | undefined;
  previousCrop: CropId | "none" | "unknown";
  water: WaterSource | undefined;
  priorities: Priority[];
  drainage: Drainage;
  soilTexture: SoilTexture;
  laborConstraint: boolean;
  equipmentConstraint: boolean;
  localPriceCrop: CropId | undefined;
  localPriceAmount: string;
  localPriceUnit: "viss" | "basket" | "ton" | "other";
  localPriceUnitOther: string;
  localPriceBuyer: string;
  notes: string;
}

const PRIORITIES: {
  id: Priority;
  icon: typeof Sprout;
}[] = [
  { id: "soil", icon: Sprout },
  { id: "water", icon: Droplets },
  { id: "uncertainty", icon: ShieldQuestion },
  { id: "cost", icon: Wallet },
  { id: "market", icon: TrendingUp },
];

const WATER_OPTIONS: {
  id: WaterSource;
  icon: typeof CloudRain;
}[] = [
  { id: "rainfed", icon: CloudRain },
  { id: "some-irrigation", icon: Droplets },
  { id: "reliable-irrigation", icon: Waves },
  { id: "not-sure", icon: CircleHelp },
];

const DRAINAGE_OPTIONS: Drainage[] = ["fast", "normal", "waterlogged", "unsure"];
const SOIL_OPTIONS: SoilTexture[] = ["sandy", "loam", "clay", "unsure"];
const SOIL_PICTURES = { sandy: sandySoil, loam: loamSoil, clay: claySoil };

function setupToDraft(
  setup: (Omit<FarmSetup, "currentCrop"> & { currentCrop?: CropId }) | undefined,
): Draft {
  return {
    currentCrop: setup?.currentCrop,
    currentCropSeason: setup?.currentCropSeason,
    planningSeason: setup?.planningSeason ?? defaultPlanningSeason(),
    usualKind: setup?.usualNext.kind ?? "unknown",
    usualCrop: setup?.usualNext.kind === "crop" ? setup.usualNext.cropId : undefined,
    previousCrop: setup?.previousCrop ?? "unknown",
    water: setup?.water,
    priorities: setup?.priorities ?? [],
    drainage: setup?.drainage ?? "unsure",
    soilTexture: setup?.soilTexture ?? "unsure",
    laborConstraint: setup?.laborConstraint ?? false,
    equipmentConstraint: setup?.equipmentConstraint ?? false,
    localPriceCrop: setup?.localMarket?.cropId,
    localPriceAmount: setup?.localMarket ? String(setup.localMarket.amount) : "",
    localPriceUnit: setup?.localMarket?.unit ?? "viss",
    localPriceUnitOther: setup?.localMarket?.otherUnit ?? "",
    localPriceBuyer: setup?.localMarket?.buyer ?? "",
    notes: setup?.notes ?? "",
  };
}

function usualNextFromDraft(draft: Draft): UsualNext {
  if (draft.usualKind === "same") return { kind: "same" };
  if (draft.usualKind === "fallow") return { kind: "fallow" };
  if (draft.usualKind === "crop" && draft.usualCrop)
    return { kind: "crop", cropId: draft.usualCrop };
  return { kind: "unknown" };
}

export default function SetupPage() {
  const { language, t, cropName, seasonName, familyName, formatNumber: number } = useI18n();
  const { activeFarm, patchFarm } = useApp();
  const {district,predictions}=useFieldDistrict(activeFarm);
  const prices=usePublicJson<MarketData>("/data/farmer/prices.json");
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<Draft>(() =>
    setupToDraft(recommendationSetup(activeFarm) ?? activeFarm?.referenceSetup),
  );
  const [previousCropText, setPreviousCropText] = useState(() => {
    const setup = activeFarm?.referenceSetup ?? activeFarm?.setup;
    if (setup?.previousCropName) return setup.previousCropName;
    if (!setup || setup.previousCrop === "unknown") return "";
    return setup.previousCrop === "none" ? t("setup.previousNone") : cropName(setup.previousCrop);
  });
  const [localPriceCropText, setLocalPriceCropText] = useState(() =>
    activeFarm?.setup?.localMarket ? cropName(activeFarm.setup.localMarket.cropId) : "",
  );
  const [attempted, setAttempted] = useState(false);
  const [priorityError, setPriorityError] = useState<string | null>(null);
  const initialCropRef = useRef(draft.currentCrop);
  const defaultSeason = useMemo(() => defaultPlanningSeason(), []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [step]);

  if (!activeFarm) return null;

  const updateDraft = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
  };

  const chooseCrop = (cropId: CropId) => {
    patchFarm(activeFarm.id, (farm) => ({ ...farm, cropReference: undefined }));
    setDraft((current) => ({
      ...current,
      currentCrop: cropId,
      currentCropSeason: cropId === initialCropRef.current ? current.currentCropSeason : undefined,
    }));
  };

  const choosePriority = (priority: Priority) => {
    setPriorityError(null);
    setDraft((current) => {
      const has = current.priorities.includes(priority);
      if (has) return { ...current, priorities: current.priorities.filter((p) => p !== priority) };
      if (current.priorities.length >= 2) {
        setPriorityError(t("setup.priorityMax"));
        return current;
      }
      return { ...current, priorities: [...current.priorities, priority] };
    });
  };

  const baselineNextLabel = (() => {
    if (draft.usualKind === "same")
      return draft.currentCrop ? cropName(draft.currentCrop) : t("setup.nextDecided");
    if (draft.usualKind === "crop")
      return draft.usualCrop ? cropName(draft.usualCrop) : t("setup.nextDecided");
    if (draft.usualKind === "fallow") return t("setup.nextFallow");
    return t("setup.nextDecided");
  })();

  const stepOneValid =
    hasCurrentCrop(draft.currentCrop, activeFarm.cropReference?.name) &&
    (draft.usualKind !== "crop" || Boolean(draft.usualCrop));

  const stepTwoValid =
    Boolean(draft.water) && draft.priorities.length >= 1 && draft.priorities.length <= 2;

  const goNext = () => {
    setAttempted(true);
    if (!stepOneValid) return;
    setAttempted(false);
    setStep(1);
  };

  const submit = () => {
    setAttempted(true);
    if (!stepOneValid || !stepTwoValid || !draft.water) return;

    if (!draft.currentCrop && activeFarm.cropReference) {
      const referenceSetup: Omit<FarmSetup, "currentCrop"> = {
        planningSeason: draft.planningSeason,
        usualNext: usualNextFromDraft(draft),
        previousCrop: draft.previousCrop,
        previousCropName: previousCropText.trim() || undefined,
        water: draft.water,
        priorities: draft.priorities,
        drainage: draft.drainage,
        soilTexture: draft.soilTexture,
        laborConstraint: draft.laborConstraint,
        equipmentConstraint: draft.equipmentConstraint,
        notes: draft.notes.trim() || undefined,
      };
      patchFarm(activeFarm.id, (farm) => ({
        ...farm,
        referenceSetup,
        evidence: undefined,
        setup: undefined,
        scenarios: undefined,
      }));
      navigate("/results");
      return;
    }
    if (!draft.currentCrop) return;

    const price = Number(draft.localPriceAmount.replace(/,/g, ""));
    const hasLocalPrice =
      Number.isFinite(price) &&
      price > 0 &&
      Boolean(localPriceCropText.trim() ? draft.localPriceCrop : draft.currentCrop);
    const setup: FarmSetup = {
      currentCrop: draft.currentCrop,
      currentCropSeason: draft.currentCropSeason,
      planningSeason: draft.planningSeason,
      usualNext: usualNextFromDraft(draft),
      previousCrop: draft.previousCrop,
      previousCropName: previousCropText.trim() || undefined,
      water: draft.water,
      priorities: draft.priorities,
      drainage: draft.drainage,
      soilTexture: draft.soilTexture,
      laborConstraint: draft.laborConstraint,
      equipmentConstraint: draft.equipmentConstraint,
      localMarket: hasLocalPrice
        ? {
            cropId: draft.localPriceCrop ?? draft.currentCrop,
            amount: price,
            unit: draft.localPriceUnit,
            otherUnit:
              draft.localPriceUnit === "other"
                ? draft.localPriceUnitOther.trim() || undefined
                : undefined,
            recordedAt: new Date().toISOString(),
            buyer: draft.localPriceBuyer.trim() || undefined,
          }
        : undefined,
      notes: draft.notes.trim() || undefined,
    };

    const changed = stableJsonStringify(activeFarm.setup) !== stableJsonStringify(setup);
    patchFarm(activeFarm.id, (farm) => ({
      ...farm,
      setup,
      evidence: district && predictions && (changed || !farm.evidence)
        ? evidenceFor(district,predictions.anchor_date,prices.data) : farm.evidence,
      referenceSetup: undefined,
      scenarios: changed ? undefined : farm.scenarios,
    }));
    navigate("/results");
  };

  const currentCropData = draft.currentCrop ? getCrop(draft.currentCrop) : undefined;
  const availableSeasons = currentCropData
    ? [...new Set(currentCropData.windows.map((window) => window.season))]
    : [];
  const farmName = farmDisplayName(activeFarm, t);

  return (
    <>
      <main id="main" className="page-shell setup-page">
        <div className="container">
          <div className="setup-top">
            <Image
              className="notebook-landscape"
              src={notebookLandscape}
              alt=""
              width={1536}
              height={512}
              sizes="(max-width: 640px) 100vw, 1180px"
            />
            <div>
              <p className="eyebrow">
                <MapPin size={15} aria-hidden="true" />
                {farmName} · {t("results.area", { area: number(activeFarm.areaAcres, 2) })}
              </p>
              <h1 className="display page-title">{t("setup.title")}</h1>
              <p className="lead">{t("setup.whyBody")}</p>
            </div>
            <Link to="/draw?edit=1" className="btn btn-secondary btn-sm">
              <Pencil size={16} aria-hidden="true" />
              {t("results.editMap")}
            </Link>
          </div>

          <div className="setup-progress" aria-label={t("setup.step", { current: step + 1 })}>
            <div
              className={`setup-progress-step ${step >= 0 ? "is-current" : ""} ${step > 0 ? "is-done" : ""}`}
            >
              <span className="progress-index">
                {step > 0 ? <Check size={15} aria-hidden="true" /> : "1"}
              </span>
              <div>
                <strong>{t("setup.stepOneName")}</strong>
                <span>{t("setup.step", { current: 1 })}</span>
              </div>
            </div>
            <div className={`setup-progress-step ${step === 1 ? "is-current" : ""}`}>
              <span className="progress-index">2</span>
              <div>
                <strong>{t("setup.stepTwoName")}</strong>
                <span>{t("setup.step", { current: 2 })}</span>
              </div>
            </div>
            <div className="progress-track" aria-hidden="true">
              <span style={{ width: step === 0 ? "50%" : "100%" }} />
            </div>
          </div>

          <div className="setup-layout">
            <div className="setup-form">
              {step === 0 ? (
                <section className="setup-section" aria-labelledby="crop-title">
                  <div className="setup-section-heading">
                    <span className="setup-section-number">1</span>
                    <div>
                      <h2 id="crop-title">{t("setup.currentCropTitle")}</h2>
                      {!activeFarm.cropReference && <p>{t("setup.currentCropHelp")}</p>}
                    </div>
                  </div>

                  <CropPictureSearch
                    confirmedPicture={activeFarm.cropReference}
                    onConfirmPicture={(picture) => {
                      patchFarm(activeFarm.id, (farm) => ({ ...farm, cropReference: picture }));
                      const cropId = supportedCropFromText(picture.name);
                      setDraft((current) => ({
                        ...current,
                        currentCrop: cropId,
                        currentCropSeason: undefined,
                      }));
                    }}
                  />
                  <div className="crop-grid" role="group" aria-labelledby="crop-title">
                    {CROP_ORDER.map((cropId) => {
                      const crop = CROPS[cropId];
                      const selected = draft.currentCrop === cropId;
                      return (
                        <Button
                          variant="ghost"
                          key={cropId}
                          type="button"
                          className={`crop-card ${selected ? "is-selected" : ""}`}
                          onClick={() => chooseCrop(cropId)}
                          aria-pressed={selected}
                        >
                          <span className="crop-card-art">
                            <CropIllustration crop={cropId} size="lg" />
                          </span>
                          <span className="crop-card-body">
                            <strong>{cropName(cropId)}</strong>
                            <span>{t(crop.legume ? "crop.legume" : "crop.oilseed")}</span>
                          </span>
                          <span className="crop-check" aria-hidden="true">
                            {selected ? <Check size={15} /> : null}
                          </span>
                        </Button>
                      );
                    })}
                  </div>

                  <p className="field-hint mt-2">
                    {language === "my" ? (
                      <>
                        စပါး၊ ပြောင်းဖူး စသည့် တစ်နိုင်ငံလုံး သီးနှံများအတွက်{" "}
                        <Link to="/agromind/prices?crop=rice">ဈေးနှုန်းခန့်မှန်းချက်</Link>၊{" "}
                        <Link to="/advisor?mode=disease">AI အကြံပေး</Link> နှင့် ရလဒ်စာမျက်နှာရှိ ခရိုင်ခန့်မှန်းချက်ကို တိုက်ရိုက် ကြည့်ရှုနိုင်ပါသည်။
                      </>
                    ) : (
                      <>
                        Growing paddy/rice or maize? Check nationwide coverage in{" "}
                        <Link to="/agromind/prices?crop=rice">Crop prices</Link>,{" "}
                        <Link to="/advisor?mode=disease">AI Advisor</Link>, and your District outlook on Results.
                      </>
                    )}
                  </p>

                  {attempted &&
                    !hasCurrentCrop(draft.currentCrop, activeFarm.cropReference?.name) && (
                      <p className="error-text" role="alert">
                        {t("setup.currentRequired")}
                      </p>
                    )}

                  <div className="setup-subsection">
                    <div className="setup-section-heading setup-section-heading--compact">
                      <span className="setup-section-number">2</span>
                      <div>
                        <h2>{t("setup.planningTitle")}</h2>
                        <p>{t("setup.planningHelp")}</p>
                      </div>
                    </div>
                    <div
                      className="season-options"
                      role="group"
                      aria-label={t("setup.planningTitle")}
                    >
                      {SEASON_ORDER.map((season) => {
                        const selected = draft.planningSeason === season;
                        const isDefault = defaultSeason === season;
                        const hintKey =
                          season === "summer"
                            ? "season.summerHint"
                            : season === "monsoon"
                              ? "season.monsoonHint"
                              : "season.postHint";
                        return (
                          <Button
                            variant="ghost"
                            key={season}
                            type="button"
                            className={`season-option ${selected ? "is-selected" : ""}`}
                            onClick={() => updateDraft("planningSeason", season)}
                            aria-pressed={selected}
                          >
                            <span
                              className={`season-picture season-picture--${season}`}
                              aria-hidden="true"
                            >
                              <Image
                                src={SEASON_PICTURES[season]}
                                alt=""
                                width={1024}
                                height={640}
                                sizes="(max-width: 640px) 45vw, 140px"
                              />
                            </span>
                            <strong>{seasonName(season)}</strong>
                            <span>{t(hintKey)}</span>
                            {isDefault && <em>{t("season.nextBadge")}</em>}
                          </Button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="setup-subsection">
                    <div className="setup-section-heading setup-section-heading--compact">
                      <span className="setup-section-number">3</span>
                      <div>
                        <h2>{t("setup.usualNextTitle")}</h2>
                        <p>{t("setup.usualNextHelp")}</p>
                      </div>
                    </div>
                    <div
                      className="usual-grid"
                      role="radiogroup"
                      aria-label={t("setup.usualNextTitle")}
                    >
                      {(
                        [
                          ["same", "setup.usualSame"],
                          ["crop", "setup.usualCrop"],
                          ["fallow", "setup.usualFallow"],
                          ["unknown", "setup.usualUnknown"],
                        ] as [UsualKind, string][]
                      ).map(([kind, label]) => (
                        <label
                          key={kind}
                          className={`radio-card ${draft.usualKind === kind ? "is-selected" : ""}`}
                        >
                          <input
                            type="radio"
                            name="usual-next"
                            value={kind}
                            checked={draft.usualKind === kind}
                            onChange={() => updateDraft("usualKind", kind)}
                          />
                          <span className="radio-mark" aria-hidden="true" />
                          <span>{t(label)}</span>
                        </label>
                      ))}
                    </div>
                    {draft.usualKind === "crop" && (
                      <div className="field usual-crop-field">
                        <label htmlFor="usual-crop">{t("setup.usualSelect")}</label>
                        <select
                          id="usual-crop"
                          className="select-input"
                          value={draft.usualCrop ?? ""}
                          onChange={(event) =>
                            updateDraft(
                              "usualCrop",
                              (event.target.value || undefined) as CropId | undefined,
                            )
                          }
                        >
                          <option value="">{t("rotation.chooseCrop")}</option>
                          {CROP_ORDER.map((cropId) => (
                            <option key={cropId} value={cropId}>
                              {cropName(cropId)}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                    {attempted && draft.usualKind === "crop" && !draft.usualCrop && (
                      <p className="error-text" role="alert">
                        {t("setup.usualCropRequired")}
                      </p>
                    )}
                    <div className="baseline-preview">
                      <span className="baseline-label">{t("setup.previewTitle")}</span>
                      <div className="baseline-flow">
                        <strong>
                          {draft.currentCrop ? cropName(draft.currentCrop) : t("setup.nextDecided")}
                        </strong>
                        <ArrowRight size={18} aria-hidden="true" />
                        <strong>{baselineNextLabel}</strong>
                      </div>
                      <p>{t("setup.previewHint")}</p>
                    </div>
                  </div>

                  <details className="disclosure setup-details">
                    <summary>
                      <span>{t("setup.previousCropTitle")}</span>
                    </summary>
                    <div className="disclosure-body">
                      <div className="field">
                        <label htmlFor="previous-crop">{t("setup.previousCropTitle")}</label>
                        <input
                          id="previous-crop"
                          className="text-input"
                          type="text"
                          list="previous-crop-options"
                          maxLength={80}
                          autoComplete="off"
                          placeholder={language === "my" ? "ဥပမာ မြေပဲ၊ သရက်သီး" : "e.g. Groundnut, mango"}
                          value={previousCropText}
                          onChange={(event) => {
                            setPreviousCropText(event.target.value);
                            updateDraft("previousCrop", previousCropFromText(event.target.value));
                          }}
                        />
                        <datalist id="previous-crop-options">
                          <option value={t("setup.previousNone")} />
                          {CROP_ORDER.map((cropId) => (
                            <option key={cropId} value={cropName(cropId)} />
                          ))}
                        </datalist>
                      </div>
                    </div>
                  </details>

                  <div className="setup-actions">
                    <Button
                      variant="ghost"
                      type="button"
                      className="btn btn-primary"
                      onClick={goNext}
                    >
                      {t("setup.continue")}
                      <ArrowRight size={18} aria-hidden="true" />
                    </Button>
                  </div>
                </section>
              ) : (
                <section className="setup-section" aria-labelledby="water-title">
                  <div className="setup-section-heading">
                    <span className="setup-section-number">1</span>
                    <div>
                      <h2 id="water-title">{t("setup.waterTitle")}</h2>
                      <p>{t("setup.waterHelp")}</p>
                    </div>
                  </div>
                  <div className="water-grid" role="radiogroup" aria-label={t("setup.waterTitle")}>
                    {WATER_OPTIONS.map((option) => {
                      const Icon = option.icon;
                      const selected = draft.water === option.id;
                      return (
                        <label
                          key={option.id}
                          className={`water-card ${selected ? "is-selected" : ""}`}
                        >
                          <input
                            type="radio"
                            name="water"
                            value={option.id}
                            checked={selected}
                            onChange={() => updateDraft("water", option.id)}
                          />
                          <span className="water-icon">
                            <Icon size={22} aria-hidden="true" />
                          </span>
                          <span className="water-text">
                            <strong>{t(`setup.water.${option.id}`)}</strong>
                            <span>{t(`setup.water.desc.${option.id}`)}</span>
                          </span>
                          <span className="radio-mark" aria-hidden="true" />
                        </label>
                      );
                    })}
                  </div>
                  {attempted && !draft.water && (
                    <p className="error-text" role="alert">
                      {t("setup.waterRequired")}
                    </p>
                  )}

                  <div className="setup-subsection">
                    <div className="setup-section-heading setup-section-heading--compact">
                      <span className="setup-section-number">2</span>
                      <div>
                        <h2>{t("setup.prioritiesTitle")}</h2>
                        <p>{t("setup.prioritiesHelp")}</p>
                      </div>
                    </div>
                    <div
                      className="priority-grid"
                      role="group"
                      aria-label={t("setup.prioritiesTitle")}
                    >
                      {PRIORITIES.map((option) => {
                        const Icon = option.icon;
                        const selected = draft.priorities.includes(option.id);
                        return (
                          <Button
                            variant="ghost"
                            key={option.id}
                            type="button"
                            className={`priority-card ${selected ? "is-selected" : ""}`}
                            onClick={() => choosePriority(option.id)}
                            aria-pressed={selected}
                          >
                            <span className="priority-icon">
                              <Icon size={19} aria-hidden="true" />
                            </span>
                            <span>{t(`setup.priority.${option.id}`)}</span>
                            <span className="priority-check" aria-hidden="true">
                              {selected ? <Check size={14} /> : null}
                            </span>
                          </Button>
                        );
                      })}
                    </div>
                    <div className="priority-footer">
                      <span
                        className={`priority-count ${draft.priorities.length > 2 ? "is-error" : ""}`}
                      >
                        {t("setup.priorityCount", { count: draft.priorities.length })}
                      </span>
                      {priorityError && (
                        <span className="error-text" role="alert">
                          {priorityError}
                        </span>
                      )}
                      {attempted && draft.priorities.length === 0 && (
                        <span className="error-text" role="alert">
                          {t("setup.prioritiesRequired")}
                        </span>
                      )}
                    </div>
                  </div>

                  <details className="disclosure setup-details">
                    <summary>
                      <span>{t("setup.optionalTitle")}</span>
                    </summary>
                    <div className="disclosure-body optional-body">
                      <p className="field-hint">{t("setup.optionalHelp")}</p>
                      <div className="optional-block">
                        <span className="field-label">{t("setup.drainageTitle")}</span>
                        <div
                          className="segmented"
                          role="group"
                          aria-label={t("setup.drainageTitle")}
                        >
                          {DRAINAGE_OPTIONS.map((option) => (
                            <Button
                              variant="ghost"
                              key={option}
                              type="button"
                              className={draft.drainage === option ? "is-selected" : ""}
                              onClick={() => updateDraft("drainage", option)}
                              aria-pressed={draft.drainage === option}
                            >
                              {t(`setup.drainage.${option}`)}
                            </Button>
                          ))}
                        </div>
                      </div>
                      <div className="optional-block">
                        <span className="field-label">{t("setup.soilTitle")}</span>
                        <div className="soil-grid" role="group" aria-label={t("setup.soilTitle")}>
                          {SOIL_OPTIONS.map((option) => (
                            <Button
                              variant="ghost"
                              key={option}
                              type="button"
                              className={`soil-choice soil-choice--${option} ${draft.soilTexture === option ? "is-selected" : ""}`}
                              onClick={() => updateDraft("soilTexture", option)}
                              aria-pressed={draft.soilTexture === option}
                            >
                              {option === "unsure" ? (
                                <span className="soil-photo soil-photo--unknown" aria-hidden="true">
                                  <CircleHelp size={30} />
                                </span>
                              ) : (
                                <Image
                                  className="soil-photo"
                                  src={SOIL_PICTURES[option]}
                                  alt=""
                                  width={816}
                                  height={816}
                                  sizes="(max-width: 640px) 30vw, 96px"
                                />
                              )}
                              <span>{t(`setup.soil.${option}`)}</span>
                            </Button>
                          ))}
                        </div>
                        <p className="field-hint">{t("setup.soilHelp")}</p>
                      </div>
                      <div className="optional-block">
                        <span className="field-label">{t("setup.constraintsTitle")}</span>
                        <div className="checkbox-row">
                          <label className="check-chip">
                            <input
                              type="checkbox"
                              checked={draft.laborConstraint}
                              onChange={(event) =>
                                updateDraft("laborConstraint", event.target.checked)
                              }
                            />
                            <span>{t("setup.labor")}</span>
                          </label>
                          <label className="check-chip">
                            <input
                              type="checkbox"
                              checked={draft.equipmentConstraint}
                              onChange={(event) =>
                                updateDraft("equipmentConstraint", event.target.checked)
                              }
                            />
                            <span>{t("setup.equipment")}</span>
                          </label>
                        </div>
                      </div>
                      <div className="optional-block">
                        <span className="field-label">{t("setup.localPriceTitle")}</span>
                        <p className="field-hint">{t("setup.localPriceHelp")}</p>
                        <div className="local-price-grid">
                          <div className="field">
                            <label htmlFor="local-price-crop">{t("setup.localPriceCrop")}</label>
                            <input
                              id="local-price-crop"
                              className="text-input"
                              type="text"
                              list="local-price-crop-options"
                              maxLength={80}
                              autoComplete="off"
                              placeholder={t("setup.localPriceCropPlaceholder")}
                              value={localPriceCropText}
                              onChange={(event) => {
                                setLocalPriceCropText(event.target.value);
                                updateDraft(
                                  "localPriceCrop",
                                  supportedCropFromText(event.target.value),
                                );
                              }}
                            />
                            <datalist id="local-price-crop-options">
                              {CROP_ORDER.map((cropId) => (
                                <option key={cropId} value={cropName(cropId)} />
                              ))}
                            </datalist>
                            {localPriceCropText.trim() && !draft.localPriceCrop && (
                              <p className="field-hint">{t("setup.unsupportedPriceNote")}</p>
                            )}
                          </div>
                          <div className="field">
                            <label htmlFor="local-price-amount">
                              {t("setup.localPriceAmount")}
                            </label>
                            <input
                              id="local-price-amount"
                              className="text-input"
                              inputMode="numeric"
                              value={draft.localPriceAmount}
                              onChange={(event) =>
                                updateDraft("localPriceAmount", event.target.value)
                              }
                              placeholder={t("setup.localPricePlaceholder")}
                            />
                          </div>
                          <div className="field">
                            <label htmlFor="local-price-unit">{t("setup.localPriceUnit")}</label>
                            <select
                              id="local-price-unit"
                              className="select-input"
                              value={draft.localPriceUnit}
                              onChange={(event) =>
                                updateDraft(
                                  "localPriceUnit",
                                  event.target.value as Draft["localPriceUnit"],
                                )
                              }
                            >
                              <option value="viss">{t("units.viss")}</option>
                              <option value="basket">{t("units.basket")}</option>
                              <option value="ton">{t("units.ton")}</option>
                              <option value="other">{t("units.other")}</option>
                            </select>
                          </div>
                          {draft.localPriceUnit === "other" && (
                            <div className="field">
                              <label htmlFor="local-price-unit-other">
                                {t("setup.localPriceUnit")}
                              </label>
                              <input
                                id="local-price-unit-other"
                                className="text-input"
                                value={draft.localPriceUnitOther}
                                onChange={(event) =>
                                  updateDraft("localPriceUnitOther", event.target.value)
                                }
                              />
                            </div>
                          )}
                          <div className="field local-price-buyer">
                            <label htmlFor="local-price-buyer">{t("setup.localPriceBuyer")}</label>
                            <input
                              id="local-price-buyer"
                              className="text-input"
                              value={draft.localPriceBuyer}
                              onChange={(event) =>
                                updateDraft("localPriceBuyer", event.target.value)
                              }
                            />
                          </div>
                        </div>
                      </div>
                      <div className="optional-block">
                        <div className="field">
                          <label htmlFor="setup-notes">{t("setup.notesTitle")}</label>
                          <textarea
                            id="setup-notes"
                            className="textarea-input"
                            value={draft.notes}
                            onChange={(event) => updateDraft("notes", event.target.value)}
                            placeholder={t("setup.notesPlaceholder")}
                            maxLength={500}
                          />
                        </div>
                      </div>
                    </div>
                  </details>

                  <div className="setup-actions setup-actions--between">
                    <Button
                      variant="ghost"
                      type="button"
                      className="btn btn-ghost"
                      onClick={() => setStep(0)}
                    >
                      <ArrowLeft size={17} aria-hidden="true" />
                      {t("setup.back")}
                    </Button>
                    <Button
                      variant="ghost"
                      type="button"
                      className="btn btn-primary"
                      onClick={submit}
                    >
                      {!draft.currentCrop && activeFarm.cropReference
                        ? t("setup.saveField")
                        : t("setup.seeResults")}
                      <ArrowRight size={18} aria-hidden="true" />
                    </Button>
                  </div>
                </section>
              )}
            </div>

            <aside className="setup-aside">
              <div className="setup-summary card">
                <Image
                  className="notebook-summary-image"
                  src={notebookLandscape}
                  alt=""
                  width={1536}
                  height={512}
                  sizes="(max-width: 640px) 100vw, 380px"
                />
                <div className="setup-summary-head">
                  {activeFarm.cropReference ? (
                    <img
                      className="summary-crop-photo"
                      src={activeFarm.cropReference.image}
                      alt={activeFarm.cropReference.name}
                      loading="lazy"
                      decoding="async"
                    />
                  ) : (
                    <CropIllustration crop={draft.currentCrop ?? "undecided"} size="md" />
                  )}
                  <div>
                    <span className="eyebrow">{t("setup.summaryLabel")}</span>
                    <h2>{farmName}</h2>
                    <p>
                      {t("results.area", { area: number(activeFarm.areaAcres, 2) })} ·{" "}
                      {regionLabel(activeFarm.regionCode ?? "", language)}
                    </p>
                  </div>
                </div>
                <div className="summary-flow">
                  <div>
                    <span>{t("setup.currentLabel")}</span>
                    <strong>
                      {activeFarm.cropReference?.name ??
                        (draft.currentCrop ? cropName(draft.currentCrop) : t("setup.nextDecided"))}
                    </strong>
                  </div>
                  <ArrowRight size={18} aria-hidden="true" />
                  <div>
                    <span>{t("setup.nextLabel")}</span>
                    <strong>{baselineNextLabel}</strong>
                  </div>
                </div>
                <div className="summary-meta">
                  <span className="pill">
                    {t("setup.planningLabel")}: {seasonName(draft.planningSeason)}
                  </span>
                  {currentCropData && (
                    <span className="pill pill--outline">{familyName(currentCropData.family)}</span>
                  )}
                  {availableSeasons.length > 0 && (
                    <span className="pill pill--outline">
                      {availableSeasons.map((season) => seasonName(season)).join(" · ")}
                    </span>
                  )}
                </div>
                <div className="summary-note">
                  <span className="summary-note-icon">
                    <Sprout size={16} aria-hidden="true" />
                  </span>
                  <p>{t("setup.knowledgeNote")}</p>
                </div>
                <div className="summary-note summary-note--soft">
                  <span className="summary-note-icon">
                    <ShieldQuestion size={16} aria-hidden="true" />
                  </span>
                  <p>{t("setup.editNote")}</p>
                </div>
              </div>
              <InlineNotice title={t("setup.whyTitle")}>{t("setup.optionalHelp")}</InlineNotice>
            </aside>
          </div>
        </div>
      </main>
      <PageFooter compact />
    </>
  );
}
