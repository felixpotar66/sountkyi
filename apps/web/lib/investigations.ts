"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { readStorage, writeStorage } from "@/lib/storage";
import type { AgriCase, FloodCase, Investigation } from "@/lib/data/types";

interface InvStore {
  overrides: Record<string, Investigation>;
  deleted: string[];
  custom: Investigation[];
}

const KEY = "investigations-state";
const EMPTY: InvStore = { overrides: {}, deleted: [], custom: [] };

function readStore(): InvStore {
  const s = readStorage<InvStore>(KEY, EMPTY);
  return { overrides: s.overrides ?? {}, deleted: s.deleted ?? [], custom: s.custom ?? [] };
}

/** Merges curated seed investigations with local overrides / deletions / custom cases. */
export function useInvestigations(seeds: Investigation[]) {
  const [store, setStore] = useState<InvStore>(EMPTY);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setStore(readStore());
    setLoaded(true);
    const onReset = () => setStore(EMPTY);
    window.addEventListener("sountkyi:reset", onReset);
    return () => window.removeEventListener("sountkyi:reset", onReset);
  }, []);

  const commit = useCallback((next: InvStore) => {
    setStore(next);
    writeStorage(KEY, next);
  }, []);

  const list = useMemo(() => {
    const curated = seeds.filter((s) => !store.deleted.includes(s.id)).map((s) => store.overrides[s.id] ?? s);
    const all = [...store.custom, ...curated];
    return all.sort((a, b) => (a.updated_at < b.updated_at ? 1 : -1));
  }, [seeds, store]);

  const upsert = useCallback(
    (inv: Investigation) => {
      const cur = readStore();
      const isCustom = cur.custom.some((c) => c.id === inv.id);
      if (isCustom) {
        const next = { ...cur, custom: cur.custom.map((c) => (c.id === inv.id ? inv : c)) };
        commit(next);
      } else {
        commit({ ...cur, overrides: { ...cur.overrides, [inv.id]: inv } });
      }
    },
    [commit],
  );

  const create = useCallback(
    (input: { title: string; caseId: "flood" | "agri"; notes: string; flood: FloodCase; agri: AgriCase }): Investigation => {
      const now = new Date().toISOString();
      const cd = input.caseId === "flood" ? input.flood : input.agri;
      const inv: Investigation = {
        id: `inv-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        title: input.title.trim() || cd.title,
        case_id: cd.id,
        region_id: cd.region_id,
        kind: input.caseId === "flood" ? "flood" : "vegetation",
        created_at: now,
        updated_at: now,
        status: "draft",
        aoi: { bbox: cd.aoi.bbox, name: cd.aoi.name },
        scene_ids: cd.scenes.map((s) => ("id" in s && s.id ? s.id : "ids" in s && Array.isArray(s.ids) ? s.ids[0] : "")).filter(Boolean),
        layers: cd.layers.filter((l) => l.visible_default).map((l) => l.id),
        model_version: input.caseId === "flood" ? "FloodUNet v1" : undefined,
        notes: input.notes.trim(),
        findings: cd.findings.map((f) => ({ id: f.id, title: f.title, value: f.value, unit: f.unit, review_status: f.review_status })),
        evidence_ids: cd.evidence_ids,
        curated: false,
      };
      const cur = readStore();
      commit({ ...cur, custom: [inv, ...cur.custom] });
      return inv;
    },
    [commit],
  );

  const duplicate = useCallback(
    (inv: Investigation): Investigation => {
      const now = new Date().toISOString();
      const copy: Investigation = {
        ...inv,
        id: `inv-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        title: `${inv.title} (copy)`,
        created_at: now,
        updated_at: now,
        status: "draft",
        curated: false,
      };
      const cur = readStore();
      commit({ ...cur, custom: [copy, ...cur.custom] });
      return copy;
    },
    [commit],
  );

  const remove = useCallback(
    (id: string) => {
      const cur = readStore();
      const isCustom = cur.custom.some((c) => c.id === id);
      if (isCustom) {
        commit({ ...cur, custom: cur.custom.filter((c) => c.id !== id) });
      } else {
        const overrides = { ...cur.overrides };
        delete overrides[id];
        commit({ ...cur, overrides, deleted: Array.from(new Set([...cur.deleted, id])) });
      }
    },
    [commit],
  );

  return { list, loaded, upsert, create, duplicate, remove };
}
