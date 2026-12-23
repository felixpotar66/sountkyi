import type { ComponentType, SVGProps } from "react";

type BadgeTone = "good" | "attention" | "negative" | "neutral";

interface StatCardProps {
  icon: ComponentType<SVGProps<SVGSVGElement>>;
  label: string;
  value: string;
  unit?: string;
  detail: string;
  badge?: string;
  badgeTone?: BadgeTone;
}

const BADGE_TONES: Record<BadgeTone, string> = {
  good: "bg-agri-soft text-agri-strong",
  attention: "bg-hazard-soft text-hazard-strong",
  negative: "bg-critical-soft text-critical-strong",
  neutral: "bg-panel-3 text-muted-foreground",
};

export function StatCard({
  icon: Icon,
  label,
  value,
  unit,
  detail,
  badge,
  badgeTone = "neutral",
}: StatCardProps) {
  return (
    <article className="rounded-md border border-border bg-card p-4 shadow-sm sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <span className="grid size-9 place-items-center rounded-md bg-secondary text-primary">
          <Icon className="size-4.5" />
        </span>
        {badge ? (
          <span
            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-normal ${BADGE_TONES[badgeTone]}`}
          >
            {badge}
          </span>
        ) : null}
      </div>

      <p className="mt-4 text-[11px] font-semibold uppercase tracking-normal text-muted-foreground">
        {label}
      </p>
      <p className="mt-1.5 flex items-baseline gap-1">
        <span className="font-display text-3xl font-medium tracking-normal text-foreground">
          {value}
        </span>
        {unit ? <span className="text-sm font-medium text-muted-foreground">{unit}</span> : null}
      </p>
      <p className="mt-2 text-xs leading-5 text-muted-foreground">{detail}</p>
    </article>
  );
}
