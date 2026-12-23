"use client";

import { useCallback } from "react";
import { usePrefs } from "@/stores/prefs";
import { dictionaries, type MessageKey } from "./dictionary";

export type { MessageKey };

export function useT() {
  const locale = usePrefs((s) => s.locale);
  return useCallback(
    (key: MessageKey, vars?: Record<string, string | number>) => {
      let s: string = dictionaries[locale]?.[key] ?? dictionaries.en[key] ?? key;
      if (vars) {
        for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
      }
      return s;
    },
    [locale],
  );
}

export function useLocale(): "en" | "my" {
  return usePrefs((s) => s.locale);
}
