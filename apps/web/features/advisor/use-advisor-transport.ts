"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { useMemo, useRef } from "react";
import { buildRotationSet } from "@/features/farming/lib/rotation";
import { recommendationSetup } from "@/features/farming/lib/recommendation-setup";
import { useFieldDistrict } from "@/features/national/useFieldDistrict";
import type { FieldFarm, Language } from "@/features/farming/types";

export type AdvisorMode = "disease" | "pest" | "disaster";

interface AdvisorTransportOptions {
  mode: AdvisorMode;
  language: Language;
  farm: FieldFarm | undefined;
  onError: (error: Error) => void;
  onFinish: () => void;
}

/**
 * Owns the advisor chat transport and its `useChat` wiring. The current
 * mode/language/farm live in a ref refreshed on every render, so the request
 * body closure always serializes the latest selection without rebuilding the
 * transport. The chat id keeps the conversation scoped to this page.
 */
export function useAdvisorTransport({ mode, language, farm, onError, onFinish }: AdvisorTransportOptions) {
  const { district } = useFieldDistrict(farm);
  const current = useRef({ mode, language, farm, district });
  current.current = { mode, language, farm, district };
  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/public/advisor",
        body: () => {
          const { farm, language, mode, district } = current.current;
          const setup = recommendationSetup(farm);
          const rotation = setup ? buildRotationSet(setup, undefined, new Date(), farm?.evidence) : null;
          return {
            language,
            mode,
            farm: farm
              ? {
                  id: farm.id,
                  name: farm.name,
                  district: district?.name,
                  districtId: district?.id,
                  modelRegion: district?.region_id,
                  plan:
                    rotation && setup
                      ? {
                          season: setup.planningSeason,
                          date: farm?.evidence?.date,
                          waterRequired: rotation.rainfedSummerBlocked,
                          alternatives: rotation.alternatives.map((p) => p.cropId),
                        }
                      : undefined,
                  crop: farm.cropReference?.name ?? farm.setup?.currentCrop ?? null,
                  lat: farm.centroid.lat,
                  lon: farm.centroid.lon,
                  areaAcres: farm.areaAcres,
                  water: farm.setup?.water ?? farm.referenceSetup?.water ?? null,
                  soil: farm.setup?.soilTexture ?? farm.referenceSetup?.soilTexture ?? null,
                }
              : null,
          };
        },
      }),
    [],
  );
  return useChat({
    id: "fieldwise-session",
    messages: [] as UIMessage[],
    transport,
    onError,
    onFinish,
  });
}
