import type { Language } from "../types";

/**
 * Persistent language preference cookie.
 *
 * The in-app language also lives in the farms localStorage key; this cookie
 * makes the preference readable pre-paint (the inline bootstrap script in the
 * root layout sets <html lang> from it) and lays the groundwork for a future
 * server-read that would eliminate the one-time English flash for returning
 * Myanmar users entirely (that upgrade requires opting routes into dynamic
 * rendering, which the current static shell deliberately avoids).
 */
export const LANGUAGE_COOKIE = "anyar-lang";

export function readLanguageCookie(): Language | null {
  if (typeof document === "undefined") return null;
  try {
    const rows = document.cookie.split(/;\s*/);
    const row = rows.find((entry) => entry.startsWith(`${LANGUAGE_COOKIE}=`));
    if (!row) return null;
    const value = row.slice(LANGUAGE_COOKIE.length + 1);
    return value === "en" || value === "my" ? value : null;
  } catch {
    return null;
  }
}

export function writeLanguageCookie(language: Language): void {
  if (typeof document === "undefined") return;
  try {
    document.cookie = `${LANGUAGE_COOKIE}=${language}; path=/; max-age=31536000; samesite=lax`;
  } catch {
    // Cookies may be unavailable (private mode); the app still works.
  }
}
