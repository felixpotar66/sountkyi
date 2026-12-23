"use client";

import { useQuery } from "@tanstack/react-query";
import { usePublicJson } from "@/lib/data/hooks";
import { weatherWindow, type ForecastFile } from "@/lib/data/weather";

export function useLocalWeather(id?: string) {
  const bundle = usePublicJson<ForecastFile>(id ? "/data/national/forecast.json" : null);
  const key = "sountkyi:weather:v1:" + id;
  const live = useQuery({
    queryKey: ["weather", id],
    enabled: Boolean(id),
    retry: false,
    refetchOnWindowFocus: false,
    initialData: () => {
      try {
        return weatherWindow(JSON.parse(localStorage.getItem(key) ?? "null")) ?? undefined;
      } catch {
        return undefined;
      }
    },
    initialDataUpdatedAt: 0,
    staleTime: 0,
    refetchOnMount: "always",
    queryFn: async () => {
      const res = await fetch("/api/outlook?place=" + encodeURIComponent(id!), { cache: "no-store" });
      const next = res.ok ? weatherWindow(await res.json()) : null;
      if (!next) throw new Error("Weather unavailable");
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {
        /* limited storage */
      }
      return next;
    },
  });
  const fallback = weatherWindow(id ? bundle.data?.locations[id] : null);
  return live.data && (!fallback || live.data.time[0] >= fallback.time[0]) ? live.data : fallback;
}
