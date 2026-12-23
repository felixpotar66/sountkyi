"use client";

import { Check, RotateCcw } from "lucide-react";
import { Badge, DataKindBadge } from "@/components/ui/Badge";
import { useT } from "@/lib/i18n";
import { cn, fmtInt, fmtNum, fmtSigned } from "@/lib/utils";
import type { Finding } from "@/lib/data/types";

export function findingValue(f: Finding): string {
  if (f.value === null || f.value === undefined) return "—";
  if (f.unit === "NDVI") return fmtSigned(f.value, 3);
  if (f.unit === "%") return `${fmtNum(f.value, 1)}%`;
  if (f.unit === "ha") return `${fmtInt(f.value)} ha`;
  return fmtNum(f.value, 2);
}

/** Evidence-linked finding card with an optional local human-review toggle. */
export function FindingCard({
  finding,
  reviewed,
  onToggleReview,
}: {
  finding: Finding;
  reviewed: boolean;
  onToggleReview?: (id: string) => void;
}) {
  const t = useT();
  return (
    <div
      className={cn(
        "flex flex-col rounded-md border px-3 py-2.5 transition-colors",
        reviewed ? "border-ok/40 bg-ok-soft/30" : "border-line bg-panel-2",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-xs font-medium leading-snug text-ink">{finding.title}</p>
        <Badge tone={reviewed ? "ok" : "accent"} dot className="shrink-0 !px-1.5 !text-[0.5625rem]">
          {reviewed ? t("disasters.review.reviewed") : t("common.pendingShort")}
        </Badge>
      </div>
      <div className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="telemetry text-[1.125rem] font-semibold leading-none text-ink-strong">{findingValue(finding)}</span>
        <DataKindBadge kind={finding.data_kind} className="ml-auto !px-1.5 !text-[0.5625rem]" />
      </div>
      <p className="mt-1.5 line-clamp-3 text-[0.625rem] leading-relaxed text-faint" title={finding.method}>
        {finding.method}
      </p>
      <div className="mt-2.5 flex items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap gap-1">
          {finding.evidence_ids.slice(0, 2).map((id) => (
            <span key={id} className="telemetry max-w-full truncate rounded-xs border border-line bg-panel px-1 py-0.5 text-[0.5625rem] text-faint">
              {id}
            </span>
          ))}
        </div>
        {onToggleReview ? (
          <button
            type="button"
            onClick={() => onToggleReview(finding.id)}
            className={cn(
              "inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-sm border px-2 text-[0.625rem] font-medium transition-colors",
              reviewed
                ? "border-line bg-panel text-muted hover:text-ink"
                : "border-accent-line bg-accent-soft text-accent-strong hover:brightness-110",
            )}
          >
            {reviewed ? <RotateCcw size={11} /> : <Check size={11} />}
            {reviewed ? t("disasters.review.undo") : t("disasters.review.mark")}
          </button>
        ) : null}
      </div>
    </div>
  );
}
