"use client";

import { useEffect } from "react";
import { usePrefs } from "@/stores/prefs";

/** Rehydrates persisted prefs after mount and keeps <html> attributes in sync. */
export function PrefsSync() {
  const theme = usePrefs((s) => s.theme);
  const locale = usePrefs((s) => s.locale);
  const uiScale = usePrefs((s) => s.uiScale);

  useEffect(() => {
    const p = usePrefs.persist.rehydrate();
    if (p && typeof p.then === "function") {
      p.then(() => usePrefs.getState().setHydrated(true)).catch(() => undefined);
    } else {
      usePrefs.getState().setHydrated(true);
    }
  }, []);

  useEffect(() => {
    const r = document.documentElement;
    r.dataset.theme = theme;
    r.dataset.lang = locale;
    r.style.setProperty("--ui-scale", String(uiScale));
  }, [theme, locale, uiScale]);

  return null;
}
