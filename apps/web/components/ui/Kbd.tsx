import * as React from "react";
import { cn } from "@/lib/utils";

export function Kbd({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <kbd
      className={cn(
        "telemetry inline-flex h-5 min-w-5 items-center justify-center rounded-xs border border-line bg-panel-2 px-1 text-[0.625rem] font-medium text-muted",
        className,
      )}
    >
      {children}
    </kbd>
  );
}
