import type { Language, MonthDay, ReferenceWindow, Season } from "../types";

const MONTHS_EN = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const MONTHS_MY = [
  "ဇန်နဝါရီ",
  "ဖေဖော်ဝါရီ",
  "မတ်",
  "ဧပြီ",
  "မေ",
  "ဇွန်",
  "ဇူလိုင်",
  "ဩဂုတ်",
  "စက်တင်ဘာ",
  "အောက်တိုဘာ",
  "နိုဝင်ဘာ",
  "ဒီဇင်ဘာ",
];

const MY_DIGITS = ["၀", "၁", "၂", "၃", "၄", "၅", "၆", "၇", "၈", "၉"];

export function toMyanmarDigits(value: string): string {
  return value.replace(/[0-9]/g, (digit) => MY_DIGITS[Number(digit)] ?? digit);
}

export function formatNumber(
  value: number,
  language: Language,
  maximumFractionDigits = 1,
  minimumFractionDigits = 0,
): string {
  if (!Number.isFinite(value)) return "—";
  // Delegate to the platform locale: CLDR's "my" numbering system produces
  // Myanmar digits with the same grouping as the previous hand-rolled
  // substitution (verified: Intl("my") === en-US + toMyanmarDigits).
  return new Intl.NumberFormat(language === "my" ? "my" : "en-US", {
    maximumFractionDigits,
    minimumFractionDigits,
  }).format(value);
}

export function formatYear(year: number, language: Language): string {
  return language === "my" ? toMyanmarDigits(String(year)) : String(year);
}

export function monthName(month: number, language: Language): string {
  return (language === "my" ? MONTHS_MY : MONTHS_EN)[month - 1] ?? "";
}

export function formatMonthDay(date: MonthDay, language: Language): string {
  return `${monthName(date.month, language)} ${formatNumber(date.day, language)}`;
}

export function formatWindow(window: ReferenceWindow, language: Language): string {
  return `${formatMonthDay(window.start, language)} – ${formatMonthDay(window.end, language)}`;
}

export function formatIsoDate(iso: string, language: Language): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!match) return iso;
  const [, year, month, day] = match;
  return `${formatNumber(Number(day), language)} ${monthName(Number(month), language)} ${formatYear(Number(year), language)}`;
}

export function formatIsoDateTime(iso: string, language: Language): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(iso);
  if (!match) return formatIsoDate(iso, language);
  const [, year, month, day, hour, minute] = match;
  return `${formatNumber(Number(day), language)} ${monthName(Number(month), language)} ${formatYear(Number(year), language)}, ${formatNumber(Number(hour), language)}:${language === "my" ? toMyanmarDigits(minute ?? "00") : minute}`;
}

export function formatMonthKey(key: string, language: Language): string {
  const match = /^(\d{4})(\d{2})$/.exec(key);
  if (!match) return key;
  return `${monthName(Number(match[2]), language)} ${formatYear(Number(match[1]), language)}`;
}

export function formatPriceRange(
  min: number,
  max: number,
  language: Language,
  maximumFractionDigits = 0,
): string {
  if (min === max) return formatNumber(min, language, maximumFractionDigits);
  return `${formatNumber(min, language, maximumFractionDigits)}–${formatNumber(max, language, maximumFractionDigits)}`;
}

export function defaultSeasonYear(season: Season, now: Date = new Date()): number {
  const month = now.getMonth() + 1;
  const year = now.getFullYear();
  if (season === "summer") return month <= 6 ? year : year + 1;
  if (season === "monsoon") return month <= 9 ? year : year + 1;
  return month >= 8 ? year : year + 1;
}

export const SEASON_SEQUENCE: Season[] = ["summer", "monsoon", "post-monsoon"];

export function orderedTimeline(
  planningSeason: Season,
  now: Date = new Date(),
  length = 6,
): { season: Season; year: number }[] {
  let season = planningSeason;
  let year = defaultSeasonYear(planningSeason, now);
  const entries: { season: Season; year: number }[] = [];
  for (let index = 0; index < length; index += 1) {
    entries.push({ season, year });
    const nextIndex = (SEASON_SEQUENCE.indexOf(season) + 1) % 3;
    if (nextIndex === 0) year += 1;
    season = SEASON_SEQUENCE[nextIndex] ?? "summer";
  }
  return entries;
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function isoDate(year: number, month: number, day: number): string {
  return `${year}${String(month).padStart(2, "0")}${String(day).padStart(2, "0")}`;
}

export function isoDashedDate(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}
