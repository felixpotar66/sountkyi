"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { buttonClass, type ButtonSize, type ButtonVariant } from "./Button";
import { Tip } from "./Tooltip";

export interface IconButtonProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "aria-label"> {
  label: string;
  tip?: React.ReactNode;
  tipSide?: "top" | "bottom" | "left" | "right";
  variant?: ButtonVariant;
  size?: ButtonSize;
  active?: boolean;
  children: React.ReactNode;
}

export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, tip, tipSide = "bottom", variant = "ghost", size = "icon-sm", active, className, children, type = "button", ...props },
  ref,
) {
  const btn = (
    <button
      ref={ref}
      type={type}
      aria-label={label}
      aria-pressed={active}
      className={cn(
        buttonClass(variant, size),
        active && "bg-accent-soft text-accent-strong",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
  return tip ? (
    <Tip label={tip} side={tipSide}>
      {btn}
    </Tip>
  ) : (
    btn
  );
});
