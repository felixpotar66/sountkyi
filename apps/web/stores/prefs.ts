"use client";

import { create } from "zustand";
import { persist } from "zustand/middleware";

export type Theme = "dark" | "light";
export type Locale = "en" | "my";
export type UiScale = 1 | 1.15 | 1.3;

interface PrefsState {
  theme: Theme;
  locale: Locale;
  /** True once the person chooses a language themselves (not just a default). */
  localeExplicit: boolean;
  uiScale: UiScale;
  navExpanded: boolean;
  hydrated: boolean;
  setTheme: (t: Theme) => void;
  toggleTheme: () => void;
  setLocale: (l: Locale) => void;
  setUiScale: (s: UiScale) => void;
  toggleNav: () => void;
  setNavExpanded: (v: boolean) => void;
  resetPrefs: () => void;
  setHydrated: (v: boolean) => void;
}

export const usePrefs = create<PrefsState>()(
  persist(
    (set, get) => ({
      theme: "dark",
      locale: "en",
      localeExplicit: false,
      uiScale: 1,
      navExpanded: true,
      hydrated: false,
      setTheme: (theme) => set({ theme }),
      toggleTheme: () => set({ theme: get().theme === "dark" ? "light" : "dark" }),
      setLocale: (locale) => set({ locale, localeExplicit: true }),
      setUiScale: (uiScale) => set({ uiScale }),
      toggleNav: () => set({ navExpanded: !get().navExpanded }),
      setNavExpanded: (navExpanded) => set({ navExpanded }),
      resetPrefs: () => set({ theme: "dark", locale: "en", localeExplicit: false, uiScale: 1, navExpanded: true }),
      setHydrated: (hydrated) => set({ hydrated }),
    }),
    {
      name: "sountkyi-prefs",
      skipHydration: true,
      partialize: (s) => ({
        theme: s.theme,
        locale: s.locale,
        localeExplicit: s.localeExplicit,
        uiScale: s.uiScale,
        navExpanded: s.navExpanded,
      }),
    },
  ),
);
