import type { Language } from "../types";

/** Small inline EN/MY helper for new UI that is not part of the legacy dictionary. */
export function bilingual(language: Language, en: string, my: string): string {
  return language === "my" ? my : en;
}
