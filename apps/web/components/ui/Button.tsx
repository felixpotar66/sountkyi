"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "outline";
export type ButtonSize = "sm" | "md" | "lg" | "icon" | "icon-sm";

const VARIANTS: Record<ButtonVariant, string> = {
  primary:
    "border border-transparent bg-accent text-[var(--accent-ink)] shadow-card hover:brightness-110 active:brightness-95",
  secondary:
    "border border-line bg-panel-2 text-ink hover:border-line-strong hover:bg-panel-3 active:bg-panel-2",
  ghost: "border border-transparent text-muted hover:bg-panel-2 hover:text-ink active:bg-panel-3",
  danger: "border border-transparent bg-critical text-white hover:brightness-110 active:brightness-95",
  outline: "border border-accent-line bg-transparent text-accent hover:bg-accent-soft",
};

const SIZES: Record<ButtonSize, string> = {
  sm: "min-h-9 gap-1.5 px-3 py-1.5 text-[0.8125rem]",
  md: "h-10 gap-2 px-3.5 text-[0.8125rem]",
  lg: "h-11 gap-2 px-4 text-sm",
  icon: "h-10 w-10",
  "icon-sm": "h-8 w-8",
};

export function buttonClass(variant: ButtonVariant = "secondary", size: ButtonSize = "md", className?: string) {
  return cn(
    "inline-flex shrink-0 select-none items-center justify-center whitespace-nowrap rounded-md font-semibold transition-[background-color,border-color,color,filter,box-shadow] duration-150 disabled:pointer-events-none disabled:opacity-45",
    VARIANTS[variant],
    SIZES[size],
    className,
  );
}

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = "secondary", size = "md", className, type = "button", ...props },
  ref,
) {
  return <button ref={ref} type={type} className={buttonClass(variant, size, className)} {...props} />;
});
