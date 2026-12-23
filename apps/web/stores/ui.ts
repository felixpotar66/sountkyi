"use client";

import { create } from "zustand";

export interface Toast {
  id: number;
  title: string;
  description?: string;
  tone?: "info" | "ok" | "warn" | "critical";
}

interface UIState {
  commandOpen: boolean;
  setCommandOpen: (v: boolean) => void;
  toggleCommand: () => void;
  analystOpen: boolean;
  setAnalystOpen: (v: boolean) => void;
  toggleAnalyst: () => void;
  analystSeedPrompt: string | null;
  openAnalystWithPrompt: (prompt: string) => void;
  clearAnalystSeed: () => void;
  aboutOpen: boolean;
  setAboutOpen: (v: boolean) => void;
  toasts: Toast[];
  pushToast: (t: Omit<Toast, "id">) => void;
  dismissToast: (id: number) => void;
}

let toastSeq = 1;

export const useUI = create<UIState>()((set, get) => ({
  commandOpen: false,
  setCommandOpen: (commandOpen) => set({ commandOpen }),
  toggleCommand: () => set({ commandOpen: !get().commandOpen }),
  analystOpen: false,
  setAnalystOpen: (analystOpen) => set({ analystOpen }),
  toggleAnalyst: () => set({ analystOpen: !get().analystOpen }),
  analystSeedPrompt: null,
  openAnalystWithPrompt: (prompt) => set({ analystOpen: true, analystSeedPrompt: prompt }),
  clearAnalystSeed: () => set({ analystSeedPrompt: null }),
  aboutOpen: false,
  setAboutOpen: (aboutOpen) => set({ aboutOpen }),
  toasts: [],
  pushToast: (t) => {
    const id = toastSeq++;
    set({ toasts: [...get().toasts, { ...t, id }] });
    setTimeout(() => {
      set({ toasts: get().toasts.filter((x) => x.id !== id) });
    }, 5200);
  },
  dismissToast: (id) => set({ toasts: get().toasts.filter((x) => x.id !== id) }),
}));
