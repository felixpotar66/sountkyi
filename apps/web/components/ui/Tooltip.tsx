"use client";

import * as React from "react";
import * as TooltipPrimitive from "@radix-ui/react-tooltip";
import { cn } from "@/lib/utils";

export function TooltipProvider({ children }: { children: React.ReactNode }) {
  return <TooltipPrimitive.Provider delayDuration={280} skipDelayDuration={120}>{children}</TooltipPrimitive.Provider>;
}

export function Tip({
  label,
  children,
  side = "bottom",
  align = "center",
  className,
}: {
  label: React.ReactNode;
  children: React.ReactElement;
  side?: "top" | "bottom" | "left" | "right";
  align?: "start" | "center" | "end";
  className?: string;
}) {
  if (!label) return children;
  return (
    <TooltipPrimitive.Root>
      <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
      <TooltipPrimitive.Portal>
        <TooltipPrimitive.Content
          side={side}
          align={align}
          sideOffset={7}
          collisionPadding={8}
          className={cn(
            "z-[120] max-w-[17rem] rounded-md border border-line bg-panel px-2.5 py-1.5 text-xs leading-snug text-ink shadow-pop animate-fade",
            className,
          )}
        >
          {label}
          <TooltipPrimitive.Arrow className="fill-[var(--panel)]" width={10} height={5} />
        </TooltipPrimitive.Content>
      </TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  );
}
