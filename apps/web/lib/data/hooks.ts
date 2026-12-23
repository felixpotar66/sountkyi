"use client";

import { useQuery } from "@tanstack/react-query";

/** Fetch a static JSON asset from /public/data with React Query caching. */
export function usePublicJson<T>(path: string | null, options: { enabled?: boolean } = {}) {
  return useQuery<T>({
    queryKey: ["public-json", path],
    enabled: Boolean(path) && (options.enabled ?? true),
    queryFn: async () => {
      const r = await fetch(path as string, { cache: "no-cache" });
      if (!r.ok) throw new Error(`Failed to load ${path} (${r.status})`);
      return (await r.json()) as T;
    },
    staleTime: path?.endsWith(".json") ? 60_000 : Infinity,
    networkMode: "offlineFirst",
    retry: 1,
  });
}
