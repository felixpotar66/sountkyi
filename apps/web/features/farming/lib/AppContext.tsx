"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { usePrefs } from "@/stores/prefs";
import { translate } from "../data/locales";
import {
  clearStoredState,
  defaultState,
  loadStoredState,
  makeFarmId,
  removeFarm,
  saveStoredState,
  STORAGE_KEY,
  updateFarm,
  upsertFarm,
  validateStoredState,
} from "./storage";
import type { FieldFarm, Language, StoredState } from "../types";
import { NASA_CLIMATE_CACHE_KEY, SOIL_CACHE_KEY } from "./cache-keys";
import { readLanguageCookie, writeLanguageCookie } from "./language-cookie";

interface AppContextValue {
  ready: boolean;
  language: Language;
  setLanguage: (language: Language) => void;
  farms: FieldFarm[];
  activeFarmId: string | null;
  activeFarm: FieldFarm | undefined;
  setActiveFarm: (farmId: string | null) => void;
  saveFarm: (farm: FieldFarm) => void;
  patchFarm: (farmId: string, updater: (farm: FieldFarm) => FieldFarm) => void;
  deleteFarm: (farmId: string) => void;
  clearAll: () => void;
  newFarmId: () => string;
  /** True when the last attempt to persist state failed (quota or blocked). */
  storageError: boolean;
  dismissStorageError: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

/**
 * SountKyi stores the shared language in `sountkyi-prefs` (zustand persist).
 * Farmer mode is Burmese-first until the person explicitly chooses a language:
 * an explicit choice on the gate or in either workspace wins, otherwise a
 * first visit to the farm app starts in Burmese without changing the gate's
 * own default.
 */
function readSountKyiLocale(): { locale: Language; explicit: boolean } | null {
  try {
    const raw = localStorage.getItem("sountkyi-prefs");
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { state?: { locale?: string; localeExplicit?: boolean } };
    const locale = parsed.state?.locale;
    if (locale !== "en" && locale !== "my") return null;
    return { locale, explicit: parsed.state?.localeExplicit === true };
  } catch {
    return null;
  }
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<StoredState>(() => ({
    ...defaultState(),
    language: "my",
  }));
  const [ready, setReady] = useState(false);
  const [storageError, setStorageError] = useState(false);
  const prefsLocale = usePrefs((s) => s.locale);
  const lastPrefsLocale = useRef(prefsLocale);

  // Language choices made outside farmer mode (gate, professional shell,
  // another tab) flow in once prefs are hydrated. The initial render is left
  // alone so a first-time Burmese-first visit is not overwritten by the
  // gate's untouched default.
  useEffect(() => {
    if (!ready) return;
    const previous = lastPrefsLocale.current;
    lastPrefsLocale.current = prefsLocale;
    if (previous === prefsLocale) return;
    setState((current) =>
      current.language === prefsLocale ? current : { ...current, language: prefsLocale },
    );
  }, [prefsLocale, ready]);

  useEffect(() => {
    const stored = loadStoredState();
    try {
      const pref = readSountKyiLocale();
      if (pref?.explicit) {
        // A language the person chose on the gate, in the professional shell
        // or in an earlier farmer visit wins over the stored farm default.
        stored.language = pref.locale;
      } else if (!localStorage.getItem(STORAGE_KEY)) {
        stored.language = "my";
      }
    } catch {
      /* localStorage may be unavailable */
    }
    // Migrate returning users: persist the stored language as a cookie so the
    // pre-paint bootstrap script and any future server read know it.
    if (!readLanguageCookie()) writeLanguageCookie(stored.language);
    setState(stored);
    setReady(true);
  }, []);

  useEffect(() => {
    if (!ready) return;
    // A failed save (quota exceeded, storage disabled, private mode) must not
    // fail silently: the user keeps working in memory while the banner asks
    // them to free space before the tab closes.
    const saved = saveStoredState(state);
    setStorageError(!saved);
  }, [state, ready]);

  // Cross-tab convergence: another tab writing the storage key replays here
  // through the storage event (it never fires in the tab that wrote). Without
  // this listener two tabs last-write-wins silently and can wipe each other's
  // farms on close.
  useEffect(() => {
    if (!ready) return;
    const onStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY) return;
      if (event.storageArea && event.storageArea !== window.localStorage) return;
      try {
        if (event.newValue === null) {
          // Another tab cleared all saved data; follow it but keep language.
          setState((current) => ({ ...defaultState(), language: current.language }));
          return;
        }
        setState(validateStoredState(JSON.parse(event.newValue)));
      } catch {
        // Ignore malformed external writes; this tab's state stays as-is.
      }
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [ready]);

  useEffect(() => {
    const root = document.documentElement;
    const previous = root.lang;
    root.lang = state.language;
    root.dir = "ltr";
    return () => {
      root.lang = previous;
    };
  }, [state.language]);

  const value = useMemo<AppContextValue>(() => {
    const activeFarm = state.farms.find((farm) => farm.id === state.activeFarmId);
    return {
      ready,
      language: state.language,
      setLanguage: (language) => {
        writeLanguageCookie(language);
        setState((current) => ({ ...current, language }));
        const prefs = usePrefs.getState();
        if (!prefs.localeExplicit || prefs.locale !== language) prefs.setLocale(language);
      },
      farms: state.farms,
      activeFarmId: state.activeFarmId,
      activeFarm,
      setActiveFarm: (farmId) =>
        setState((current) => ({
          ...current,
          activeFarmId: farmId && current.farms.some((farm) => farm.id === farmId) ? farmId : null,
        })),
      saveFarm: (farm) =>
        setState((current) =>
          upsertFarm(current, { ...farm, updatedAt: new Date().toISOString() }),
        ),
      patchFarm: (farmId, updater) =>
        setState((current) =>
          updateFarm(current, farmId, (farm) => ({
            ...updater(farm),
            updatedAt: new Date().toISOString(),
          })),
        ),
      deleteFarm: (farmId) => setState((current) => removeFarm(current, farmId)),
      clearAll: () => {
        clearStoredState();
        try {
          localStorage.removeItem(NASA_CLIMATE_CACHE_KEY);
          localStorage.removeItem(SOIL_CACHE_KEY);
        } catch {
          // storage may be unavailable
        }
        setStorageError(false);
        setState(defaultState());
      },
      newFarmId: () => makeFarmId(),
      storageError,
      dismissStorageError: () => setStorageError(false),
    };
  }, [state, ready, storageError]);

  return (
    <AppContext.Provider value={value}>
      {children}
      {storageError && (
        <div className="storage-error-banner" role="alert">
          <span>{translate(state.language, "errors.storage")}</span>
          <button
            type="button"
            onClick={() => setStorageError(false)}
            aria-label={translate(state.language, "errors.storageDismiss")}
          >
            ×
          </button>
        </div>
      )}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const value = useContext(AppContext);
  if (!value) throw new Error("useApp must be used inside AppProvider");
  return value;
}
