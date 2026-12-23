/* Shared, self-contained widgets for the national prediction layer.
 * Pure SVG/CSS — no chart-library dependency. Bold styling: gradient gauges,
 * glow chips, sparklines. */

"use client";

import type { LevelKey } from "@/lib/data/types";
import { cn } from "@/lib/utils";

export const LEVEL_COLORS: Record<LevelKey, string> = {
  low: "#2f9e63",
  moderate: "#d9a521",
  elevated: "#e2712a",
  high: "#d94343",
};

export const HAZARD_RAMP = ["#2f9e63", "#d9a521", "#e2712a", "#d94343"];
export const CROP_RAMP = ["#d94343", "#e2b93b", "#7cb342", "#2f9e63"];

/** Map a 0–100 score onto a 4-stop ramp (hazard: high = red; crop: high = green). */
export function rampColor(score: number, mode: "hazard" | "crop" = "hazard"): string {
  const ramp = mode === "hazard" ? HAZARD_RAMP : CROP_RAMP;
  const stops = [0, 35, 55, 75];
  const hi = stops.findIndex((s) => score < s);
  const i = hi === -1 ? 2 : Math.max(0, hi - 1);
  const lo = stops[i];
  const hiV = stops[i + 1];
  const t = hiV === lo ? 0 : (score - lo) / (hiV - lo);
  return mix(ramp[i], ramp[i + 1] ?? ramp[3], t);
}

function hex(c: string): [number, number, number] {
  const v = c.replace("#", "");
  return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)];
}

function mix(a: string, b: string, t: number): string {
  const ca = hex(a);
  const cb = hex(b);
  const m = ca.map((v, i) => Math.round(v + (cb[i] - v) * Math.max(0, Math.min(1, t))));
  return `#${m.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

/** Gradient donut gauge — the signature national readout. */
export function ScoreGauge({
  value,
  label,
  sub,
  mode = "hazard",
  size = 132,
  className,
}: {
  value: number;
  label: string;
  sub?: string;
  mode?: "hazard" | "crop";
  size?: number;
  className?: string;
}) {
  const v = Math.max(0, Math.min(100, value));
  const color = rampColor(v, mode);
  const r = size / 2 - 9;
  const c = 2 * Math.PI * r;
  return (
    <div className={cn("relative flex items-center justify-center", className)} style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--panel-3)" strokeWidth={9} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={9}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v / 100)}
          style={{ filter: `drop-shadow(0 0 7px ${color}66)`, transition: "stroke-dashoffset .7s cubic-bezier(.2,.8,.2,1)" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="telemetry text-[1.72rem] font-semibold leading-none text-ink-strong" style={{ textShadow: `0 0 18px ${color}55` }}>
          {Math.round(v)}
        </span>
        <span className="mt-1 max-w-[80%] text-center text-[0.5625rem] font-medium uppercase tracking-[0.06em] text-faint">{label}</span>
        {sub ? <span className="mt-0.5 text-[0.625rem] text-muted">{sub}</span> : null}
      </div>
    </div>
  );
}

/** Tiny inline sparkline for score trends. */
export function Sparkline({ values, width = 120, height = 30, mode = "hazard" }: { values: number[]; width?: number; height?: number; mode?: "hazard" | "crop" }) {
  if (values.length < 2) return <svg width={width} height={height} aria-hidden />;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * width},${height - ((v - min) / span) * (height - 4) - 2}`);
  const color = rampColor(values[values.length - 1], mode);
  return (
    <svg width={width} height={height} aria-hidden>
      <polyline points={pts.join(" ")} fill="none" stroke={color} strokeWidth={1.8} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={width} cy={height - ((values[values.length - 1] - min) / span) * (height - 4) - 2} r={2.4} fill={color} />
    </svg>
  );
}

/** Horizontal score bar with level glow. */
export function ScoreBar({ score, mode = "hazard", className, height = 6 }: { score: number; mode?: "hazard" | "crop"; className?: string; height?: number }) {
  const color = rampColor(score, mode);
  return (
    <div className={cn("w-full overflow-hidden rounded-full bg-panel-3", className)} style={{ height }}>
      <div
        className="h-full rounded-full transition-[width] duration-700"
        style={{ width: `${Math.max(2, Math.min(100, score))}%`, background: `linear-gradient(90deg, ${color}aa, ${color})`, boxShadow: `0 0 8px ${color}55` }}
      />
    </div>
  );
}

/** Level pill with matching glow. */
export function LevelPill({ level, label, className }: { level: LevelKey; label: string; className?: string }) {
  const color = LEVEL_COLORS[level];
  return (
    <span
      className={cn("inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[0.625rem] font-semibold leading-none", className)}
      style={{ borderColor: `${color}55`, background: `${color}1f`, color, boxShadow: level === "high" || level === "elevated" ? `0 0 10px ${color}44` : undefined }}
    >
      <span aria-hidden className="h-1.5 w-1.5 rounded-full" style={{ background: color }} />
      {label}
    </span>
  );
}

/** Compact gradient KPI header strip used by national sections. */
export function SectionTitle({ icon, title, sub, right }: { icon?: React.ReactNode; title: string; sub?: string; right?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-3.5 py-2.5">
      <div className="flex min-w-0 items-center gap-2.5">
        {icon ? (
          <span
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-sm text-[var(--accent-ink)]"
            style={{ background: "linear-gradient(135deg, var(--accent), color-mix(in srgb, var(--accent) 55%, #7c3aed))" }}
          >
            {icon}
          </span>
        ) : null}
        <div className="min-w-0">
          <p className="text-[0.8125rem] font-semibold text-ink-strong">{title}</p>
          {sub ? <p className="mt-0.5 text-[0.6875rem] text-faint">{sub}</p> : null}
        </div>
      </div>
      {right}
    </div>
  );
}
