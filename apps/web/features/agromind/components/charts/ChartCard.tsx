import type { ReactNode } from "react";
import { DemoBadge } from "../DemoBadge";

interface ChartCardProps {
  title: string;
  description: string;
  footer?: string;
  className?: string;
  badge?: ReactNode;
  children: ReactNode;
}

export function ChartCard({
  title,
  description,
  footer,
  className = "",
  badge,
  children,
}: ChartCardProps) {
  return (
    <article
      className={`flex min-w-0 flex-col rounded-md border border-border bg-card p-5 shadow-sm sm:p-6 ${className}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-foreground sm:text-base">{title}</h3>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">{description}</p>
        </div>
        {badge ?? <DemoBadge />}
      </div>

      <div className="mt-4 min-w-0 flex-1">{children}</div>

      {footer ? (
        <p className="mt-3 border-t border-border/70 pt-3 text-[11px] leading-5 text-muted-foreground">
          {footer}
        </p>
      ) : null}
    </article>
  );
}
