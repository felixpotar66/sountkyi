"use client";

import { useT } from "@/lib/i18n";
import { useSystemInfo } from "./SystemModeBadge";

export function StatusBar() {
  const t = useT();
  const { data } = useSystemInfo();
  const live = data?.mode === "live";

  return (
    <footer className="relative z-20 flex h-7 shrink-0 items-center gap-3 border-t border-line bg-panel px-3 text-[0.6875rem] text-faint">
      <span className="flex min-w-0 shrink-0 items-center gap-1.5">
        <span
          aria-hidden
          className={live ? "h-1.5 w-1.5 rounded-full bg-ok" : "h-1.5 w-1.5 rounded-full bg-faint"}
        />
        <span className="truncate text-muted">{live ? t("shell.mode.live") : t("shell.mode.cached")}</span>
      </span>
      <span className="hidden h-3 w-px shrink-0 bg-line sm:block" aria-hidden />
      <span className="telemetry hidden truncate sm:inline">
        DMH · MOI · NASA GIBS · ERA5
      </span>
      <span className="flex-1" />
      <span className="hidden h-3 w-px shrink-0 bg-line xl:block" aria-hidden />
      <span className="hidden truncate xl:inline">{t("shell.attribution")}</span>
    </footer>
  );
}
