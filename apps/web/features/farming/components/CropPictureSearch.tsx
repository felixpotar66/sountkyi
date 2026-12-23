import { useEffect, useRef, useState } from "react";
import {
  Check,
  ExternalLink,
  ImageOff,
  Loader2,
  MousePointerClick,
  Search,
  Sprout,
} from "lucide-react";
import { Button } from "@/features/farming/ui/button";
import { plantQuerySchema, searchPlantPictures, type PlantPicture } from "../lib/plant-search";
import { supportedCropFromText } from "../lib/previous-crop";
import { useI18n } from "../lib/useI18n";

export function CropPictureSearch({
  confirmedPicture,
  onConfirmPicture,
}: {
  confirmedPicture?: PlantPicture | undefined;
  onConfirmPicture: (picture: PlantPicture) => void;
}) {
  const { t } = useI18n();
  const [query, setQuery] = useState(confirmedPicture?.name ?? "");
  const [pictures, setPictures] = useState<PlantPicture[]>([]);
  const [selected, setSelected] = useState<PlantPicture | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [imageFailed, setImageFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const cache = useRef(new Map<string, PlantPicture[]>());
  const confirmed = Boolean(selected && confirmedPicture?.id === selected.id);
  const unsupported =
    confirmed && selected && !supportedCropFromText(selected.name) ? selected.name : null;

  const confirmSelected = () => {
    if (!selected) return;
    onConfirmPicture(selected);
  };

  useEffect(() => {
    const parsed = plantQuerySchema.safeParse(query);
    setSelected(null);
    setPictures([]);
    setImageFailed(false);
    if (!parsed.success) {
      setStatus("idle");
      return;
    }
    const controller = new AbortController();
    setStatus("loading");
    const timer = window.setTimeout(async () => {
      try {
        const results =
          cache.current.get(parsed.data) ??
          (await searchPlantPictures(parsed.data, controller.signal));
        if (controller.signal.aborted) return;
        cache.current.set(parsed.data, results);
        setPictures(results);
        setSelected(results[0] ?? null);
        setStatus("done");
      } catch {
        if (!controller.signal.aborted) setStatus("error");
      }
    }, 550);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query, retry]);

  return (
    <div className="plant-picture-search">
      <div className="plant-search-inputs">
        <label htmlFor="plant-query">{t("cropsearch.label")}</label>
        <div className="plant-search-input-row">
          <Search size={18} aria-hidden="true" />
          <input
            id="plant-query"
            type="search"
            className="text-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            maxLength={80}
            placeholder={t("cropsearch.placeholder")}
            autoComplete="off"
          />
        </div>
        {pictures.length > 1 && (
          <div className="plant-search-matches" aria-label={t("cropsearch.matchesLabel")}>
            {pictures.map((picture) => (
              <Button
                key={picture.id}
                variant="ghost"
                type="button"
                aria-pressed={selected?.id === picture.id}
                onClick={() => {
                  setSelected(picture);
                  setImageFailed(false);
                }}
              >
                {picture.name}
              </Button>
            ))}
          </div>
        )}
        {confirmedPicture && (
          <p className="plant-search-planning-note" role="status">
            <Check size={14} aria-hidden="true" />{" "}
            {t("cropsearch.confirmedNote", { name: confirmedPicture.name })}
          </p>
        )}
        {unsupported && (
          <p className="plant-search-planning-note" role="status">
            {t("cropsearch.unsupportedNote", { name: unsupported })}
          </p>
        )}
      </div>
      <div className="plant-picture-preview" aria-live="polite" aria-busy={status === "loading"}>
        {status === "loading" ? (
          <div className="plant-preview-empty">
            <Loader2 className="spin" size={24} />
            <span>{t("cropsearch.finding")}</span>
          </div>
        ) : selected ? (
          <>
            <Button
              variant="ghost"
              type="button"
              className={`plant-preview-confirm${confirmed ? " is-confirmed" : ""}`}
              onClick={confirmSelected}
              aria-pressed={confirmed}
              aria-label={t("cropsearch.confirmAria", { name: selected.name })}
            >
              {imageFailed ? (
                <span className="plant-preview-empty">
                  <ImageOff size={24} />
                  <span>{t("cropsearch.pictureUnavailable")}</span>
                </span>
              ) : (
                <img
                  src={selected.image}
                  alt={selected.name}
                  loading="lazy"
                  decoding="async"
                  onError={() => setImageFailed(true)}
                />
              )}
              <span className="plant-preview-badge">
                {confirmed ? (
                  <>
                    <Check size={14} aria-hidden="true" />
                    {t("cropsearch.confirmedBadge")}
                  </>
                ) : (
                  <>
                    <MousePointerClick size={14} aria-hidden="true" />
                    {t("cropsearch.clickToConfirm")}
                  </>
                )}
              </span>
            </Button>
            <div className="plant-preview-caption">
              <strong>{selected.name}</strong>
              <a href={selected.source} target="_blank" rel="noopener noreferrer">
                Wikipedia / Wikimedia <ExternalLink size={12} />
              </a>
            </div>
          </>
        ) : (
          <div className="plant-preview-empty">
            <Sprout size={26} />
            <span>
              {status === "error"
                ? t("cropsearch.error")
                : status === "done"
                  ? t("cropsearch.noResults")
                  : t("cropsearch.idleHint")}
            </span>
            {status === "error" && (
              <Button variant="outline" onClick={() => setRetry((value) => value + 1)}>
                {t("cropsearch.retry")}
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
