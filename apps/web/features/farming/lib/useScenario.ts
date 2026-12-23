import { useCallback, useEffect, useRef, useState } from "react";
import { orderedTimeline } from "./dates";
import { makeScenarioState, updateScenarioEntry } from "./scenario";
import { useApp } from "./AppContext";
import type { FieldFarm, ScenarioCrop, ScenarioEntry, ScenarioState, Season } from "../types";

function matchesPlanningWindow(
  entries: ScenarioEntry[],
  planningSeason: Season,
  now: Date,
): boolean {
  const expected = orderedTimeline(planningSeason, now, 6);
  return (
    Array.isArray(entries) &&
    entries.length === expected.length &&
    entries.every(
      (entry, index) =>
        entry.season === expected[index]?.season && entry.year === expected[index]?.year,
    )
  );
}

export function useScenario(
  farm: FieldFarm | undefined,
  storageKey: string,
  planningSeason: Season,
  aFirst: ScenarioCrop,
  bFirst: ScenarioCrop,
  now: Date = new Date(),
): {
  scenario: ScenarioState;
  updateEntry: (side: "a" | "b", index: number, crop: ScenarioCrop) => void;
  reset: () => void;
} {
  const { patchFarm } = useApp();
  const buildDefault = useCallback(
    () => makeScenarioState(planningSeason, aFirst, bFirst, now),
    [planningSeason, aFirst, bFirst, now],
  );

  const [scenario, setScenario] = useState<ScenarioState>(() => {
    const stored = farm?.scenarios?.[storageKey];
    if (
      stored &&
      matchesPlanningWindow(stored.a, planningSeason, now) &&
      matchesPlanningWindow(stored.b, planningSeason, now)
    ) {
      return stored;
    }
    return buildDefault();
  });

  const key = `${farm?.id ?? "none"}:${storageKey}:${planningSeason}`;
  const lastKey = useRef(key);

  useEffect(() => {
    if (lastKey.current === key) return;
    lastKey.current = key;
    const stored = farm?.scenarios?.[storageKey];
    if (
      stored &&
      matchesPlanningWindow(stored.a, planningSeason, now) &&
      matchesPlanningWindow(stored.b, planningSeason, now)
    ) {
      setScenario(stored);
    } else {
      setScenario(buildDefault());
    }
  }, [key, farm, storageKey, planningSeason, now, buildDefault]);

  const persist = useCallback(
    (next: ScenarioState) => {
      if (!farm) return;
      patchFarm(farm.id, (current) => ({
        ...current,
        scenarios: {
          ...(current.scenarios ?? {}),
          [storageKey]: next,
        },
      }));
    },
    [farm, patchFarm, storageKey],
  );

  const storedForThisKey = farm?.scenarios?.[storageKey];
  const initializedKey = useRef<string | null>(null);
  useEffect(() => {
    if (!farm || initializedKey.current === key) return;
    initializedKey.current = key;
    if (
      !storedForThisKey ||
      !matchesPlanningWindow(storedForThisKey.a, planningSeason, now) ||
      !matchesPlanningWindow(storedForThisKey.b, planningSeason, now)
    ) {
      persist(scenario);
    }
    // Intentionally persist once per scenario key; later farm updates must not overwrite edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [farm?.id, key]);

  const updateEntry = useCallback(
    (side: "a" | "b", index: number, crop: ScenarioCrop) => {
      const next: ScenarioState = {
        ...scenario,
        [side]: updateScenarioEntry(scenario[side], index, crop),
        updatedAt: new Date().toISOString(),
      };
      setScenario(next);
      persist(next);
    },
    [scenario, persist],
  );

  const reset = useCallback(() => {
    const next = buildDefault();
    setScenario(next);
    persist(next);
  }, [buildDefault, persist]);

  return { scenario, updateEntry, reset };
}
