"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export interface SegmentedOption<T extends string> {
  value: T;
  label: React.ReactNode;
  title?: string;
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
  size = "md",
  className,
  stretch,
}: {
  value: T;
  onChange: (v: T) => void;
  options: SegmentedOption<T>[];
  ariaLabel: string;
  size?: "sm" | "md" | "lg";
  className?: string;
  stretch?: boolean;
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn("inline-flex items-center rounded-md border border-line bg-panel-2 p-0.5", stretch && "flex w-full", className)}
    >
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            title={o.title}
            aria-pressed={active}
            onClick={() => onChange(o.value)}
            className={cn(
              "inline-flex items-center justify-center gap-1.5 rounded-sm font-medium transition-colors",
              size === "sm"
                ? "h-6 px-2 text-[0.6875rem]"
                : size === "lg"
                  ? "min-h-9 px-3 py-1.5 text-xs"
                  : "min-h-8 px-2.5 py-1 text-xs",
              stretch && "flex-1",
              active ? "bg-panel text-accent-strong shadow-[0_1px_2px_rgba(0,0,0,0.25)] ring-1 ring-line" : "text-muted hover:text-ink",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
