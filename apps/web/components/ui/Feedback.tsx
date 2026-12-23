import * as React from "react";
import { cn } from "@/lib/utils";

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("animate-pulse rounded-sm bg-panel-3", className)} />;
}

export function ProgressBar({ value, tone = "accent", className }: { value: number; tone?: "accent" | "agri" | "hazard" | "critical"; className?: string }) {
  const color = tone === "agri" ? "bg-agri" : tone === "hazard" ? "bg-hazard" : tone === "critical" ? "bg-critical" : "bg-accent";
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(value)}
      className={cn("h-1.5 w-full overflow-hidden rounded-full bg-panel-3", className)}
    >
      <div className={cn("h-full rounded-full transition-[width] duration-300", color)} style={{ width: `${Math.min(100, Math.max(0, value))}%` }} />
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
  className,
}: {
  icon?: React.ReactNode;
  title: string;
  description?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center gap-2 px-6 py-10 text-center", className)}>
      {icon ? <div className="mb-1 flex h-10 w-10 items-center justify-center rounded-md border border-line bg-panel-2 text-muted">{icon}</div> : null}
      <p className="text-sm font-medium text-ink">{title}</p>
      {description ? <p className="max-w-sm text-xs leading-relaxed text-muted">{description}</p> : null}
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

export function Callout({
  tone = "accent",
  icon,
  children,
  className,
}: {
  tone?: "accent" | "agri" | "hazard" | "critical" | "neutral";
  icon?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  const tones: Record<string, string> = {
    accent: "border-accent-line bg-accent-soft text-ink",
    agri: "border-agri-line bg-agri-soft text-ink",
    hazard: "border-hazard-line bg-hazard-soft text-ink",
    critical: "border-critical-line bg-critical-soft text-ink",
    neutral: "border-line bg-panel-2 text-ink",
  };
  const iconColor: Record<string, string> = {
    accent: "text-accent-strong",
    agri: "text-agri-strong",
    hazard: "text-hazard-strong",
    critical: "text-critical-strong",
    neutral: "text-muted",
  };
  return (
    <div className={cn("flex items-start gap-2.5 rounded-md border px-3 py-2.5 text-xs leading-relaxed", tones[tone], className)}>
      {icon ? <span className={cn("mt-0.5 shrink-0", iconColor[tone])}>{icon}</span> : null}
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
