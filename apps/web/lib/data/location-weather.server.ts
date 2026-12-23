import fs from "node:fs";
import path from "node:path";
import { myanmarDay, weatherWindow, type ForecastFile } from "./weather";

export async function refreshWeather(id: string) {
  const { locations }: ForecastFile = JSON.parse(
    fs.readFileSync(path.join(process.cwd(), "public/data/national/forecast.json"), "utf8"),
  );
  const entry = Object.hasOwn(locations, id) ? locations[id] : null;
  const capital = ["det-khi-na-37", "oke-ta-ra-38"].map((k) => locations[k]);
  const place =
    entry ??
    (id === "naypyitaw" && capital.every(Boolean)
      ? {
          name: "Nay Pyi Taw",
          lat: (capital[0].lat + capital[1].lat) / 2,
          lon: (capital[0].lon + capital[1].lon) / 2,
        }
      : null);
  if (!place) return null;
  const params = new URLSearchParams({
    latitude: String(place.lat),
    longitude: String(place.lon),
    daily: "precipitation_sum,temperature_2m_max",
    timezone: "Asia/Yangon",
    forecast_days: "16",
  });
  const response = await fetch("https://api.open-meteo.com/v1/forecast?" + params, {
    signal: AbortSignal.timeout(8000),
    next: { revalidate: 900 },
  });
  if (!response.ok) throw new Error("Weather provider unavailable");
  const { daily } = await response.json();
  const weather = weatherWindow({
    name: place.name,
    time: daily?.time,
    rain_mm: daily?.precipitation_sum,
    tmax_c: daily?.temperature_2m_max,
  });
  if (!weather || weather.time[0] !== myanmarDay()) throw new Error("Incomplete forecast");
  return weather;
}
