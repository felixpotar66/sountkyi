"use client";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import type { Product } from "@/lib/data/satellite";
export type Clip = [number, number, number, number];
export type Snapshot = {
  scope: string;
  kind: Product;
  start: string;
  end: string;
  clip?: Clip;
  bounds: number[];
  metrics: Record<string, string>;
};
export type Scope = { area: string; district: string };
type Selection = Scope & {
  snapshot?: Snapshot;
  record: (s?: Snapshot) => void;
  choose: (area: string, district?: string) => void;
};
const Context = createContext<Selection>({ record: () => {}, area: "", district: "", choose: () => {} });
export const useScope = () => useContext(Context);
export function ScopeProvider({ children }: { children: ReactNode }) {
  const [snapshot, record] = useState<Snapshot>();
  const [place, set] = useState<Scope>({ area: "", district: "" });
  const choose = useCallback((area: string, district = "") => set((current) => current.area === area && current.district === district ? current : { area, district }), []);
  const value = useMemo(() => ({ ...place, snapshot, record, choose }), [place, snapshot, choose]);
  return (
    <Context.Provider
      value={value}
    >
      {children}
    </Context.Provider>
  );
}
