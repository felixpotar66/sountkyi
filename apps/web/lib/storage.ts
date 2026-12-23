"use client";

/** Workspace persistence helpers. Investigations live in localStorage; demo reset clears them. */

export const STORAGE_PREFIX = "sountkyi-";

export function readStorage<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(STORAGE_PREFIX + key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeStorage<T>(key: string, value: T): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_PREFIX + key, JSON.stringify(value));
  } catch {
    /* storage may be full or blocked; the app remains usable */
  }
}

export function removeStorage(key: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(STORAGE_PREFIX + key);
  } catch {
    /* ignore */
  }
}

/** Clear workspace keys (investigations, notes, preferences) but keep UI prefs unless requested. */
export function resetWorkspace(options: { keepPrefs?: boolean } = { keepPrefs: true }): void {
  if (typeof window === "undefined") return;
  const keep = new Set(options.keepPrefs === false ? [] : ["sountkyi-prefs"]);
  const keys: string[] = [];
  for (let i = 0; i < window.localStorage.length; i++) {
    const k = window.localStorage.key(i);
    if (k && k.startsWith(STORAGE_PREFIX) && !keep.has(k)) keys.push(k);
  }
  for (const k of keys) window.localStorage.removeItem(k);
  window.dispatchEvent(new CustomEvent("sountkyi:reset"));
}
