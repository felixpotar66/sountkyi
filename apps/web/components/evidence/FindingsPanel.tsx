"use client";

import { Info } from "lucide-react";
import { ProgressBar } from "@/components/ui/Feedback";
import { FindingCard } from "./FindingCard";
import { useT } from "@/lib/i18n";
import type { Finding } from "@/lib/data/types";

/** Findings list with local-only human-review toggles and a progress indicator. */
export function FindingsPanel({
  findings,
  reviews,
  onToggle,
}: {
  findings: Finding[];
  reviews: Record<string, boolean>;
  onToggle: (id: string) => void;
}) {
  const t = useT();
  const ids = findings.map((f) => f.id);
  const reviewed = ids.filter((id) => reviews[id]).length;
  return (
    <div className="panel flex flex-col overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-4 py-3">
        <div>
          <p className="text-[0.8125rem] font-semibold text-ink-strong">{t("agri.findings.title")}</p>
          <p className="mt-0.5 max-w-xl text-[0.6875rem] leading-relaxed text-faint">{t("disasters.review.note")}</p>
        </div>
        <div className="min-w-[10rem] flex-1 sm:max-w-[15rem]">
          <p className="telemetry text-right text-[0.625rem] text-muted">{t("disasters.review.progress", { n: reviewed, total: ids.length })}</p>
          <ProgressBar className="mt-1.5" value={(reviewed / Math.max(1, ids.length)) * 100} tone={reviewed === ids.length ? "agri" : "accent"} />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3 px-4 py-4 md:grid-cols-2">
        {findings.map((f) => (
          <FindingCard key={f.id} finding={f} reviewed={Boolean(reviews[f.id])} onToggleReview={onToggle} />
        ))}
      </div>
    </div>
  );
}

export function LimitationsDetails({ limitations }: { limitations: string[] }) {
  const t = useT();
  return (
    <details className="group rounded-md border border-line bg-panel-2 px-3 py-2.5">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-xs font-medium text-ink">
        <span className="inline-flex items-center gap-2">
          <Info size={13} className="text-faint" />
          {t("common.limitations")} ({limitations.length})
        </span>
        <span className="text-[0.625rem] text-faint transition-transform group-open:rotate-180">▾</span>
      </summary>
      <ul className="mt-2.5 flex list-disc flex-col gap-1.5 pl-4 text-[0.6875rem] leading-relaxed text-muted marker:text-faint">
        {limitations.map((l, i) => (
          <li key={i}>{l}</li>
        ))}
      </ul>
    </details>
  );
}
