import type { OutlookMonth } from "./types";
export type Weather = { name: string; time: string[]; rain_mm: number[]; tmax_c: number[] };
export type ForecastFile = {
  anchor_date: string;
  locations: Record<string, Weather & { lat: number; lon: number }>;
};

export function myanmarDay() {
  return new Date(Date.now() + 6.5 * 3600000).toISOString().slice(0, 10);
}

// Bundled series include two observation days before the forecast.
export function weatherWindow(input?: Weather | null) {
  if (
    !input ||
    typeof input.name !== "string" ||
    !Array.isArray(input.time) ||
    !Array.isArray(input.rain_mm) ||
    !Array.isArray(input.tmax_c) ||
    input.time.length < 16 ||
    input.time.length !== input.rain_mm.length ||
    input.time.length !== input.tmax_c.length
  )
    return null;
  const time = input.time.slice(-16),
    rain_mm = input.rain_mm.slice(-16),
    tmax_c = input.tmax_c.slice(-16);
  if (
    time.some(
      (day, i) =>
        typeof day !== "string" ||
        !/^\d{4}-\d\d-\d\d$/.test(day) ||
        !Number.isFinite(Date.parse(day)) ||
        (i > 0 && Date.parse(day) - Date.parse(time[i - 1]) !== 86400000),
    ) ||
    rain_mm.some((v) => !Number.isFinite(v) || v < 0) ||
    tmax_c.some((v) => !Number.isFinite(v))
  )
    return null;
  return {
    name: input.name,
    time,
    rain_mm,
    tmax_c,
    total: Number(rain_mm.reduce((a, b) => a + b, 0).toFixed(1)),
  };
}

// Same month-one blend as scripts/data/build_national.py. Recompute from
// the pre-blend terms and only for the snapshot's own forecast cycle.
export function regionalOutlook(months: OutlookMonth[], weather: ReturnType<typeof weatherWindow>) {
  const month = months[0],
    base = month?.base;
  if (!weather || !base || weather.time[15] < myanmarDay()) return months;
  const start = new Date(weather.time[0]);
  const next = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1))
    .toISOString()
    .slice(0, 7);
  if (month.month !== next || month.forecast_16d_rain_mm === weather.total) return months;
  const normal = Math.max(1, (base.rain * 16) / 30);
  const anomaly = Math.max(-1.5, Math.min(1.5, (weather.total - normal) / normal));
  const score = (n: number) => Math.min(100, Math.round(n * 10) / 10);
  return [
    {
      ...month,
      expected_rain_mm: Math.round(weather.total + (base.rain * 14) / 30),
      forecast_16d_rain_mm: weather.total,
      flood: score(base.flood + 20 * Math.max(0, anomaly)),
      drought: score(base.drought + 20 * Math.max(0, -anomaly)),
    },
    ...months.slice(1),
  ];
}
