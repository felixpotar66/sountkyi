"use client";

import { useMemo } from "react";
import { recommendationSetup } from "./recommendation-setup";
import { buildRotationSet } from "./rotation";
import { useApp } from "./AppContext";
import type { FieldFarm } from "../types";

/**
 * The setup / rotation bundle every planning page needs. Previously the same
 * three memos were copy-pasted across Results, Rotation, Plan and Story; the
 * shared hook keeps the derivation in one place.
 */
export function useFarmPlan() {
  const { activeFarm } = useApp();
  const now = useMemo(() => new Date(), []);
  const setup = useMemo(() => recommendationSetup(activeFarm), [activeFarm]);
  const rotationSet = useMemo(
    () => (setup ? buildRotationSet(setup, undefined, now, activeFarm?.evidence) : null),
    [setup, now, activeFarm?.evidence],
  );
  return { farm: activeFarm, now, setup, rotationSet };
}

/**
 * Display name for a saved farm: its own name, the demo label for demo farms,
 * or the generic fallback. Previously duplicated across six call sites with
 * drifting fallbacks.
 */
export function farmDisplayName(farm: FieldFarm | undefined, t: (key: string) => string): string {
  return farm?.name || (farm?.isDemo ? t("farms.demoName") : t("results.farmFallback"));
}
