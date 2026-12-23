interface DemoBadgeProps {
  className?: string;
  label?: string;
}

export function DemoBadge({ className = "", label = "Demo data" }: DemoBadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border border-soft-sand bg-soft-sand/70 px-2 py-0.5 text-[10px] font-bold uppercase tracking-normal text-accent ${className}`}
    >
      <span className="size-1.5 rounded-full bg-accent" />
      {label}
    </span>
  );
}
