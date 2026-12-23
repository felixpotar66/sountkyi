"use client";

import { useCallback, useEffect, useState } from "react";
import { readStorage, writeStorage } from "@/lib/storage";

export type WaterSource = "rainfed" | "irrigated" | "not-sure";
export type SoilTexture = "sandy" | "loam" | "clay";

export interface FarmerField {
  id: string;
  name: string;
  lat: number;
  lon: number;
  district: string | null;
  districtId: string | null;
  region: string | null;
  regionId: string | null;
  crop: string | null;
  water: WaterSource | null;
  soil: SoilTexture | null;
  areaHa: number | null;
  createdAt: string;
}

const KEY = "sountkyi-fields";

function readFields(): FarmerField[] {
  return readStorage<FarmerField[]>(KEY, []);
}

/** Browser-local saved fields (Nasa2/FieldWise pattern). Synced with the workspace reset event. */
export function useFields() {
  const [fields, setFields] = useState<FarmerField[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setFields(readFields());
    setLoaded(true);
    const onReset = () => setFields([]);
    window.addEventListener("sountkyi:reset", onReset);
    return () => window.removeEventListener("sountkyi:reset", onReset);
  }, []);

  const commit = useCallback((next: FarmerField[]) => {
    setFields(next);
    writeStorage(KEY, next);
  }, []);

  const save = useCallback(
    (field: FarmerField) => {
      const cur = readFields();
      const exists = cur.some((f) => f.id === field.id);
      commit(exists ? cur.map((f) => (f.id === field.id ? field : f)) : [field, ...cur]);
    },
    [commit],
  );

  const remove = useCallback(
    (id: string) => {
      commit(readFields().filter((f) => f.id !== id));
    },
    [commit],
  );

  return { fields, loaded, save, remove };
}

export function newFieldId(): string {
  return `field-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}
