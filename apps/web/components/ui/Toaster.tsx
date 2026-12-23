"use client";

import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { useUI } from "@/stores/ui";

const TONE: Record<string, string> = {
  info: "border-l-accent",
  ok: "border-l-ok",
  warn: "border-l-hazard",
  critical: "border-l-critical",
};

export function Toaster() {
  const toasts = useUI((s) => s.toasts);
  const dismiss = useUI((s) => s.dismissToast);
  if (!toasts.length) return null;

  return (
    <div className="pointer-events-none fixed bottom-10 right-4 z-[140] flex w-[min(92vw,22rem)] flex-col gap-2" role="status" aria-live="polite">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          className={cn(
            "pointer-events-auto flex items-start gap-2.5 rounded-md border border-l-2 border-line bg-panel px-3 py-2.5 text-xs text-ink shadow-pop animate-fade-up",
            TONE[toast.tone ?? "info"],
          )}
        >
          <div className="min-w-0 flex-1">
            <p className="font-medium leading-snug">{toast.title}</p>
            {toast.description ? <p className="mt-0.5 text-[0.6875rem] leading-relaxed text-muted">{toast.description}</p> : null}
          </div>
          <button
            type="button"
            onClick={() => dismiss(toast.id)}
            aria-label="Dismiss notification"
            className="rounded-xs p-0.5 text-faint hover:bg-panel-2 hover:text-ink"
          >
            <X size={13} />
          </button>
        </div>
      ))}
    </div>
  );
}
