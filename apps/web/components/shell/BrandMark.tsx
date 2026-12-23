import { cn } from "@/lib/utils";

export function BrandMark({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden
      className={cn("shrink-0", className)}
    >
      <circle cx="32" cy="32" r="30" fill="var(--accent)" />
      <g stroke="var(--accent-ink)" strokeWidth="3.6" strokeLinecap="round">
        <path d="M10 30 24 16 35 27 43 19 54 30"/>
        <path d="M11 39C25 39 30 25 53 36M16 46C28 46 32 33 50 43M25 51Q36 43 43 49"/>
      </g>
    </svg>
  );
}
