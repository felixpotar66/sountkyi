import * as React from "react";
import { cn } from "@/lib/utils";

export type BadgeTone = "neutral" | "accent" | "agri" | "hazard" | "critical" | "ok" | "water";

const TONES: Record<BadgeTone, string> = {
  neutral: "border-line bg-panel-2 text-muted",
  accent: "border-accent-line bg-accent-soft text-accent-strong",
  agri: "border-agri-line bg-agri-soft text-agri-strong",
  hazard: "border-hazard-line bg-hazard-soft text-hazard-strong",
  critical: "border-critical-line bg-critical-soft text-critical-strong",
  ok: "border-ok/40 bg-ok-soft text-ok",
  water: "border-water/40 bg-water-soft text-water",
};

const DOTS: Record<BadgeTone, string> = {
  neutral: "bg-faint",
  accent: "bg-accent",
  agri: "bg-agri-strong",
  hazard: "bg-hazard-strong",
  critical: "bg-critical-strong",
  ok: "bg-ok",
  water: "bg-water",
};

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
  dot?: boolean;
  pulse?: boolean;
  mono?: boolean;
  size?: "sm" | "md";
}

export function Badge({ tone = "neutral", dot, pulse, mono, size = "sm", className, children, ...props }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-transparent! font-medium leading-none",
        size === "sm" ? "px-2 py-1 text-[0.6875rem]" : "px-2 py-1 text-xs",
        mono && "tracking-normal",
        TONES[tone],
        className,
      )}
      {...props}
    >
      {dot && (
        <span
          aria-hidden
          className={cn("h-1.5 w-1.5 shrink-0 rounded-full", DOTS[tone], pulse && "animate-[sk-pulse-dot_1.8s_ease-in-out_infinite]")}
        />
      )}
      {children}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/*  Provenance badges — data kind & delivery mode                      */
/* ------------------------------------------------------------------ */

export type DataKind = "observed" | "derived" | "simulated" | "unavailable";
export type DeliveryMode = "cached" | "live";

const KIND_TONE: Record<DataKind, BadgeTone> = {
  observed: "accent",
  derived: "agri",
  simulated: "water",
  unavailable: "neutral",
};

const KIND_LABEL: Record<DataKind, string> = {
  observed: "Observed",
  derived: "Derived",
  simulated: "Simulated",
  unavailable: "Unavailable",
};

/** Provenance chip for what kind of data a number represents. Always pairs colour with text. */
export function DataKindBadge({ kind, className, title }: { kind: DataKind; className?: string; title?: string }) {
  return (
    <Badge tone={KIND_TONE[kind]} mono size="sm" className={className} title={title ?? KIND_LABEL[kind]}>
      {KIND_LABEL[kind]}
    </Badge>
  );
}

export function DataModeBadge({ mode, className }: { mode: DeliveryMode; className?: string }) {
  return (
    <Badge tone={mode === "live" ? "ok" : "neutral"} dot pulse={mode === "live"} mono size="sm" className={className}>
      {mode === "live" ? "Live" : "Cached"}
    </Badge>
  );
}
