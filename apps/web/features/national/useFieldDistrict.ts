"use client";

import { useMemo } from "react";
import { usePublicJson } from "@/lib/data/hooks";
import { fieldDistricts, type DistrictShapes } from "@/lib/data/places";
import type { NationalPredictions } from "@/lib/data/types";
import type { FieldFarm } from "@/features/farming/types";

export function useFieldDistrict(farm?: FieldFarm) {
  const shapes = usePublicJson<DistrictShapes>(
    farm && !farm.districtId ? "/data/national/myanmar-districts.geojson" : null,
  );
  const predictions = usePublicJson<NationalPredictions>(farm ? "/data/national/predictions.json" : null);
  const id = useMemo(() => {
    if (farm?.districtId) return farm.districtId;
    if (!farm || !shapes.data) return;
    const ids = fieldDistricts(shapes.data, farm.boundary);
    return ids.length === 1 ? ids[0] : undefined;
  }, [farm, shapes.data]);
  const district = predictions.data?.districts.find((d) => d.id === id);
  return { district, predictions: predictions.data, loading: shapes.isLoading || predictions.isLoading };
}
