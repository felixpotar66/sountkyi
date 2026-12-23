"use client";

import { useQuery } from "@tanstack/react-query";
import { Badge } from "@/components/ui/Badge";
import { Tip } from "@/components/ui/Tooltip";
import { useT } from "@/lib/i18n";

export interface SystemInfo {
  mode: "cached" | "live";
  api?: { status?: string; version?: string; model?: string; ai_chat?: string };
}

export function useSystemInfo() {
  return useQuery<SystemInfo>({
    queryKey: ["system-info"],
    queryFn: async () => {
      const r = await fetch("/api/system", { cache: "no-store" });
      if (!r.ok) throw new Error("system endpoint failed");
      return (await r.json()) as SystemInfo;
    },
    refetchInterval: 45_000,
    retry: false,
    staleTime: 10_000,
  });
}

export function SystemModeBadge({ compact }: { compact?: boolean }) {
  const t = useT();
  const { data } = useSystemInfo();
  const live = data?.mode === "live";
  const label = live ? t("shell.mode.live") : t("shell.mode.cached");
  const tip = live ? t("shell.mode.live.tip") : t("shell.mode.cached.tip");
  return (
    <Tip label={tip} side="bottom">
      <span tabIndex={0} className="inline-flex rounded-full outline-none">
        <Badge tone={live ? "ok" : "neutral"} dot pulse={live} mono className={compact ? "!px-1.5" : undefined}>
          {compact ? (live ? "LIVE" : "CACHED") : label}
        </Badge>
      </span>
    </Tip>
  );
}
