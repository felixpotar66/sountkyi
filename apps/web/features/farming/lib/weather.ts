import { daysInMonth } from "./dates";
import type { ImergMonthSummary, PowerMonthlySummary, RainfallMonth } from "../types";

export interface PowerMonthlyResponse {
  properties?: {
    parameter?: {
      T2M?: Record<string, number | string | null> | undefined;
      PRECTOTCORR?: Record<string, number | string | null> | undefined;
    };
  };
  header?: {
    start?: string | undefined;
    end?: string | undefined;
    title?: string | undefined;
  };
  parameters?: Record<string, unknown> | undefined;
}

export interface ImergDailyResponse {
  properties?: {
    parameter?: {
      IMERG_PRECTOT?: Record<string, number | string | null> | undefined;
    };
  };
  header?: {
    start?: string | undefined;
    end?: string | undefined;
    title?: string | undefined;
  };
  parameters?: Record<string, unknown> | undefined;
}

interface MonthValues {
  rainMmPerDay: number | null;
  tempC: number | null;
}

function isMissing(value: unknown): boolean {
  if (value === null || value === undefined || value === "") return true;
  const numeric = typeof value === "number" ? value : Number(value);
  return !Number.isFinite(numeric) || numeric <= -990 || numeric >= 1e10;
}

export function parseNumeric(value: unknown): number | null {
  if (isMissing(value)) return null;
  const numeric = typeof value === "number" ? value : Number(value);
  return Number.isFinite(numeric) ? numeric : null;
}

export function monthKey(year: number, month: number): string {
  return `${year}${String(month).padStart(2, "0")}`;
}

export function splitMonthKey(key: string): { year: number; month: number } | null {
  if (!/^\d{6}$/.test(key)) return null;
  const year = Number(key.slice(0, 4));
  const month = Number(key.slice(4, 6));
  if (month < 1 || month > 12 || year < 1900 || year > 2200) return null;
  return { year, month };
}

export function extractMonthlyValues(response: PowerMonthlyResponse): Map<string, MonthValues> {
  const rains = response.properties?.parameter?.PRECTOTCORR ?? {};
  const temps = response.properties?.parameter?.T2M ?? {};
  const keys = new Set([...Object.keys(rains), ...Object.keys(temps)]);
  const values = new Map<string, MonthValues>();

  keys.forEach((key) => {
    const parsed = splitMonthKey(key);
    if (!parsed) return;
    values.set(key, {
      rainMmPerDay: parseNumeric(rains[key]),
      tempC: parseNumeric(temps[key]),
    });
  });
  return values;
}

export function latestCompleteMonthKey(now: Date = new Date()): string {
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth() + 1;
  if (month === 1) return monthKey(year - 1, 12);
  return monthKey(year, month - 1);
}

export function isCompleteMonth(key: string, now: Date = new Date()): boolean {
  return key <= latestCompleteMonthKey(now);
}

function average(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function summarizePowerMonthly(
  response: PowerMonthlyResponse,
  now: Date = new Date(),
  recentMonthCount = 3,
): PowerMonthlySummary | null {
  const values = extractMonthlyValues(response);
  const completeKeys = [...values.keys()].filter((key) => isCompleteMonth(key, now)).sort();

  const usable = completeKeys
    .map((key) => {
      const parsed = splitMonthKey(key);
      const value = values.get(key);
      if (!parsed || !value) return null;
      const totalRain =
        value.rainMmPerDay === null
          ? null
          : value.rainMmPerDay * daysInMonth(parsed.year, parsed.month);
      return {
        key,
        year: parsed.year,
        month: parsed.month,
        rainTotal: totalRain,
        temp: value.tempC,
      };
    })
    .filter((entry): entry is NonNullable<typeof entry> => entry !== null);

  const withBoth = usable.filter((entry) => entry.rainTotal !== null && entry.temp !== null);
  const recent = withBoth.slice(-recentMonthCount);
  if (recent.length === 0) return null;

  const recentMonths: RainfallMonth[] = recent.map((entry) => {
    const historicForMonth = usable.filter(
      (candidate) =>
        candidate.month === entry.month &&
        candidate.year < entry.year &&
        candidate.rainTotal !== null &&
        candidate.temp !== null,
    );
    const historicRains = historicForMonth
      .map((candidate) => candidate.rainTotal)
      .filter((value): value is number => value !== null);
    const historicTemps = historicForMonth
      .map((candidate) => candidate.temp)
      .filter((value): value is number => value !== null);
    const historicRain = historicRains.length >= 3 ? average(historicRains) : null;
    const historicTemp = historicTemps.length >= 3 ? average(historicTemps) : null;
    return {
      year: entry.year,
      month: entry.month,
      rainfallMm: entry.rainTotal ?? 0,
      temperatureC: entry.temp,
      historicRainfallMm: historicRain,
      historicTemperatureC: historicTemp,
      historicYears: historicForMonth.length,
      complete: true,
    };
  });

  const recentRainTotal = recentMonths.reduce((sum, month) => sum + month.rainfallMm, 0);
  const historicRainParts = recentMonths.map((month) => month.historicRainfallMm);
  const historicRainNormal = historicRainParts.every((value): value is number => value !== null)
    ? historicRainParts.reduce((sum, value) => sum + value, 0)
    : null;
  const temps = recentMonths
    .map((month) => month.temperatureC)
    .filter((value): value is number => value !== null);
  const historicTemps = recentMonths
    .map((month) => month.historicTemperatureC)
    .filter((value): value is number => value !== null);
  const recentTempMean = average(temps);
  const historicTempNormal =
    historicTemps.length === recentMonths.length ? average(historicTemps) : null;

  const validMonths = usable.filter((entry) => entry.rainTotal !== null || entry.temp !== null);
  const firstKey = validMonths[0]?.key;
  const lastKey = validMonths[validMonths.length - 1]?.key;

  return {
    recentMonths,
    recentRainTotalMm: recentRainTotal,
    historicRainNormalMm: historicRainNormal,
    recentTempMeanC: recentTempMean,
    historicTempNormalC: historicTempNormal,
    dataStart: firstKey ?? "",
    dataEnd: lastKey ?? "",
    retrievalDate: now.toISOString(),
    completeMonthsUsed: recent.map((entry) => monthKey(entry.year, entry.month)),
  };
}

function validDaily(value: unknown): number | null {
  return parseNumeric(value);
}

export function aggregateImergMonthly(response: ImergDailyResponse): ImergMonthSummary[] {
  const daily = response.properties?.parameter?.IMERG_PRECTOT ?? {};
  const grouped = new Map<
    string,
    { valid: number; total: number; daysInMonth: number; minDate?: string; maxDate?: string }
  >();

  Object.keys(daily)
    .sort()
    .forEach((key) => {
      if (!/^\d{8}$/.test(key)) return;
      const year = Number(key.slice(0, 4));
      const month = Number(key.slice(4, 6));
      const day = Number(key.slice(6, 8));
      if (month < 1 || month > 12 || day < 1 || day > 31) return;
      const keyMonth = `${year}${String(month).padStart(2, "0")}`;
      const current = grouped.get(keyMonth) ?? {
        valid: 0,
        total: 0,
        daysInMonth: daysInMonth(year, month),
        minDate: key,
        maxDate: key,
      };
      const value = validDaily(daily[key]);
      if (value !== null) {
        current.valid += 1;
        current.total += value;
        current.minDate = current.minDate && current.minDate < key ? current.minDate : key;
        current.maxDate = current.maxDate && current.maxDate > key ? current.maxDate : key;
      }
      grouped.set(keyMonth, current);
    });

  return [...grouped.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([keyMonth, data]) => ({
      month: keyMonth,
      validDays: data.valid,
      daysInMonth: data.daysInMonth,
      totalMm: data.valid > 0 ? data.total : null,
      complete: data.valid === data.daysInMonth,
      startDate: data.minDate,
      endDate: data.maxDate,
    }));
}

export function latestImergSummary(response: ImergDailyResponse): ImergMonthSummary | null {
  const months = aggregateImergMonthly(response);
  if (months.length === 0) return null;
  const complete = [...months].reverse().find((month) => month.complete);
  return complete ?? months[months.length - 1] ?? null;
}

export function anomalyPercent(recent: number, historic: number | null): number | null {
  if (historic === null || historic <= 0) return null;
  return ((recent - historic) / historic) * 100;
}

export function temperatureDifference(
  recent: number | null,
  historic: number | null,
): number | null {
  if (recent === null || historic === null) return null;
  return recent - historic;
}
