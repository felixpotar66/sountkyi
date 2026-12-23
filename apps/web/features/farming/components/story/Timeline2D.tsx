import { Button } from "@/features/farming/ui/button";
import type { ScenarioCrop, Season } from "../../types";
import { CropIllustration } from "../CropIllustration";
import { useI18n } from "../../lib/useI18n";

export interface StoryScene {
  key: string;
  season: Season;
  crop: ScenarioCrop;
  isCurrent: boolean;
  label: string;
}

export function Timeline2D({
  scenes,
  activeIndex,
  onSelect,
  title,
  body,
}: {
  scenes: StoryScene[];
  activeIndex: number;
  onSelect?: (index: number) => void;
  title?: string;
  body?: string;
}) {
  const { t, cropName } = useI18n();
  return (
    <div className="timeline-2d">
      {title && <h3 className="timeline-2d-title">{title}</h3>}
      {body && <p className="timeline-2d-body">{body}</p>}
      <div className="timeline-2d-list" role="list">
        {scenes.map((scene, index) => {
          const cropText =
            scene.crop === "fallow"
              ? t("story.fallow")
              : scene.crop === "undecided"
                ? t("story.notDecided")
                : cropName(scene.crop);
          return (
            <Button
              variant="ghost"
              type="button"
              key={scene.key}
              className={`timeline-2d-card ${index === activeIndex ? "is-active" : ""} ${
                scene.isCurrent ? "is-current" : ""
              }`}
              onClick={() => onSelect?.(index)}
              aria-current={index === activeIndex ? "step" : undefined}
            >
              <div className="timeline-2d-art">
                <CropIllustration crop={scene.crop} size="md" />
                {scene.season === "monsoon" && (
                  <span className="timeline-rain" aria-label={t("story.rain")}>
                    <i />
                    <i />
                    <i />
                  </span>
                )}
              </div>
              <span className={`timeline-2d-step ${scene.isCurrent ? "now" : ""}`}>
                {scene.isCurrent ? t("story.currentSeason") : t("story.futureSeason")}
              </span>
              <span className="timeline-2d-season">{scene.label}</span>
              <strong>{cropText}</strong>
              <span className="timeline-2d-soil" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
            </Button>
          );
        })}
      </div>
      <p className="timeline-2d-foot">
        {t("story.cropRows")} {t("story.scenarioNote")}
      </p>
    </div>
  );
}
