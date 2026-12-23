"use client";

import * as React from "react";
import * as DropdownPrimitive from "@radix-ui/react-dropdown-menu";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

export const Dropdown = DropdownPrimitive.Root;
export const DropdownTrigger = DropdownPrimitive.Trigger;

export function DropdownContent({
  children,
  align = "end",
  side = "bottom",
  className,
}: {
  children: React.ReactNode;
  align?: "start" | "center" | "end";
  side?: "top" | "bottom" | "left" | "right";
  className?: string;
}) {
  return (
    <DropdownPrimitive.Portal>
      <DropdownPrimitive.Content
        align={align}
        side={side}
        sideOffset={6}
        collisionPadding={8}
        className={cn(
          "z-[110] min-w-52 overflow-hidden rounded-md border border-line bg-panel p-1 shadow-pop animate-fade",
          className,
        )}
      >
        {children}
      </DropdownPrimitive.Content>
    </DropdownPrimitive.Portal>
  );
}

export function DropdownLabel({ children }: { children: React.ReactNode }) {
  return <DropdownPrimitive.Label className="eyebrow px-2 pb-1 pt-2">{children}</DropdownPrimitive.Label>;
}

export function DropdownSeparator() {
  return <DropdownPrimitive.Separator className="my-1 h-px bg-line" />;
}

export function DropdownItem({
  children,
  onSelect,
  icon,
  danger,
  disabled,
  checked,
  asChild,
}: {
  children: React.ReactNode;
  onSelect?: () => void;
  icon?: React.ReactNode;
  danger?: boolean;
  disabled?: boolean;
  checked?: boolean;
  asChild?: boolean;
}) {
  return (
    <DropdownPrimitive.Item
      asChild={asChild}
      disabled={disabled}
      onSelect={() => onSelect?.()}
      className={cn(
        "flex cursor-pointer select-none items-center gap-2 rounded-sm px-2 py-1.5 text-[0.8125rem] outline-none transition-colors",
        "data-[highlighted]:bg-panel-3 data-[disabled]:pointer-events-none data-[disabled]:opacity-45",
        danger ? "text-critical-strong data-[highlighted]:bg-critical-soft" : "text-ink",
      )}
    >
      {asChild ? (
        children
      ) : (
        <>
          {icon ? <span className="flex h-4 w-4 items-center justify-center text-muted">{icon}</span> : null}
          <span className="flex-1">{children}</span>
          {checked ? <Check size={14} className="text-accent-strong" /> : null}
        </>
      )}
    </DropdownPrimitive.Item>
  );
}
