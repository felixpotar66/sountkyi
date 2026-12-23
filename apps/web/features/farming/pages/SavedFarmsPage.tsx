"use client";

import { Button } from "@/features/farming/ui/button";
import { ArrowRight, CalendarDays, MapPinned, Plus, Sparkles, Trash2 } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "@/features/farming/navigation";
import { CropIllustration } from "../components/CropIllustration";
import { PageFooter } from "../components/PageFooter";
import { SAMPLE_FIELDS, createSampleFarm } from "../data/demo";
import { useApp } from "../lib/AppContext";
import { farmDisplayName } from "../lib/use-farm-plan";
import { formatIsoDate, formatNumber } from "../lib/dates";
import { useI18n } from "../lib/useI18n";
import { fieldDestination } from "../lib/field-destination";

export default function SavedFarmsPage() {
  const { t, language, seasonName, cropName } = useI18n();
  const { farms, activeFarmId, setActiveFarm, saveFarm, deleteFarm, clearAll } = useApp();
  const my = language === "my";
  const navigate = useNavigate();
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const openFarm = (farmId: string) => {
    const farm = farms.find((candidate) => candidate.id === farmId);
    if (!farm) return;
    setActiveFarm(farm.id);
    navigate(fieldDestination(farm));
  };

  const openSample = (sampleId: string) => {
    const farm = createSampleFarm(sampleId);
    saveFarm(farm);
    setActiveFarm(farm.id);
    navigate("/results");
  };

  return (
    <>
      <main id="main" className="page-shell">
        <div className="container">
          <div className="page-intro page-intro--wide">
            <p className="eyebrow">
              <MapPinned size={15} aria-hidden="true" />
              {t("nav.savedFields")}
            </p>
            <h1 className="display page-title">{t("nav.savedFields")}</h1>
            <p className="lead">{t("farms.lead")}</p>
          </div>

          <div className="privacy-strip">
            <span>
              <strong>{t("privacy.title")}:</strong> {t("privacy.boundary")}
            </span>
          </div>

          {farms.length === 0 ? (
            <div className="empty-state farms-empty">
              <div className="empty-icon">
                <MapPinned size={28} aria-hidden="true" />
              </div>
              <h3>{t("farms.empty")}</h3>
              <p>{t("farms.noFarmsHelp")}</p>
              <div className="empty-action">
                <Button
                  variant="ghost"
                  type="button"
                  className="btn btn-primary"
                  onClick={() => navigate("/draw")}
                >
                  <Plus size={18} aria-hidden="true" />
                  {t("welcome.drawField")}
                </Button>
              </div>
              <div className="sample-fields-section" style={{ width: "100%", textAlign: "left" }}>
                <div className="sample-fields-head">
                  <h2>{my ? "တစ်ချက်နှိပ် စိုက်ခင်းနမူနာများ" : "Or jump straight into a sample field"}</h2>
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
                      <span className="sample-field-meta">
                        {my ? sample.taglineMy : sample.taglineEn}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="farm-list">
              {farms.map((farm) => {
                const isActive = farm.id === activeFarmId;
                const isDeleting = confirmDelete === farm.id;
                const displayName = farmDisplayName(farm, t);
                return (
                  <article key={farm.id} className={`farm-card ${isActive ? "is-active" : ""}`}>
                    <div className="farm-card-art">
                      {farm.cropReference ? (
                        <img
                          src={farm.cropReference.image}
                          alt={farm.cropReference.name}
                          loading="lazy"
                          decoding="async"
                          className="saved-crop-photo"
                        />
                      ) : (
                        <CropIllustration crop={farm.setup?.currentCrop ?? "undecided"} size="md" />
                      )}
                    </div>
                    <div className="farm-card-main">
                      <div className="farm-card-title-row">
                        <h2>{displayName}</h2>
                        {farm.isDemo && <span className="pill pill--sun">{t("farms.demo")}</span>}
                        {isActive && <span className="pill">{t("farms.active")}</span>}
                      </div>
                      <div className="farm-meta-row">
                        <span>
                          {t("results.area", { area: formatNumber(farm.areaAcres, language, 2) })}
                        </span>
                        {farm.setup ? (
                          <>
                            <span className="meta-sep" aria-hidden="true" />
                            <span>
                              {cropName(farm.setup.currentCrop)} ·{" "}
                              {seasonName(farm.setup.planningSeason)}
                            </span>
                          </>
                        ) : farm.cropReference && farm.referenceSetup ? (
                          <span>
                            {farm.cropReference.name} ·{" "}
                            {seasonName(farm.referenceSetup.planningSeason)} ·{" "}
                            {t("farms.referenceDetails")}
                          </span>
                        ) : (
                          <span className="pill pill--outline">{t("farms.notSetup")}</span>
                        )}
                      </div>
                      <p className="farm-updated">
                        <CalendarDays size={13} aria-hidden="true" />
                        {t("farms.updated", {
                          date: formatIsoDate(farm.updatedAt.slice(0, 10), language),
                        })}
                      </p>
                      {farm.isDemo && <p className="farm-demo-note">{t("farms.demoNote")}</p>}
                    </div>
                    <div className="farm-card-actions">
                      <Button
                        variant="ghost"
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => openFarm(farm.id)}
                      >
                        {t("farms.open")}
                        <ArrowRight size={16} aria-hidden="true" />
                      </Button>
                      {!isDeleting ? (
                        <Button
                          variant="ghost"
                          type="button"
                          className="btn btn-ghost btn-sm farm-delete"
                          onClick={() => setConfirmDelete(farm.id)}
                        >
                          <Trash2 size={16} aria-hidden="true" />
                          {t("farms.delete")}
                        </Button>
                      ) : (
                        <div
                          className="farm-delete-confirm"
                          role="group"
                          aria-label={t("farms.deleteConfirm")}
                        >
                          <p>{t("farms.deleteConfirm")}</p>
                          <div className="farm-delete-buttons">
                            <Button
                              variant="ghost"
                              type="button"
                              className="btn btn-danger btn-sm"
                              onClick={() => {
                                deleteFarm(farm.id);
                                setConfirmDelete(null);
                              }}
                            >
                              {t("farms.deleteYes")}
                            </Button>
                            <Button
                              variant="ghost"
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => setConfirmDelete(null)}
                            >
                              {t("nav.cancel")}
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {farms.length > 0 && (
            <div className="farms-footer-actions">
              <Button
                variant="ghost"
                type="button"
                className="btn btn-secondary"
                onClick={() => navigate("/draw")}
              >
                <Plus size={18} aria-hidden="true" />
                {t("farms.addField")}
              </Button>
              <div className="clear-data-block">
                {!confirmClear ? (
                  <Button
                    variant="ghost"
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => setConfirmClear(true)}
                  >
                    <Trash2 size={17} aria-hidden="true" />
                    {t("farms.clearAll")}
                  </Button>
                ) : (
                  <div className="clear-confirm" role="alert">
                    <p className="strong">{t("farms.clearConfirm")}</p>
                    <p className="fine-print">{t("farms.clearBody")}</p>
                    <div className="farm-delete-buttons">
                      <Button
                        variant="ghost"
                        type="button"
                        className="btn btn-danger btn-sm"
                        onClick={() => {
                          clearAll();
                          setConfirmClear(false);
                        }}
                      >
                        {t("farms.clearYes")}
                      </Button>
                      <Button
                        variant="ghost"
                        type="button"
                        className="btn btn-ghost btn-sm"
                        onClick={() => setConfirmClear(false)}
                      >
                        {t("nav.cancel")}
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {farms.length > 0 && (
            <div className="sample-fields-section">
              <div className="sample-fields-head">
                <h2>{my ? "နမူနာ စိုက်ခင်းများ ဖွင့်ကြည့်ရန်" : "Try a sample field"}</h2>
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
                    <span className="sample-field-meta">
                      {my ? sample.taglineMy : sample.taglineEn}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <p className="fine-print farms-privacy-note">
            {t("privacy.market")} {t("farms.privacy")}
          </p>
        </div>
      </main>
      <PageFooter compact />
    </>
  );
}
