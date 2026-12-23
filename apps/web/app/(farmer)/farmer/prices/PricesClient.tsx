"use client";

import dynamic from "next/dynamic";

import { RouteLoading } from "@/features/farming/route-loading";
import { FeatureShell } from "@/features/agromind/FeatureShell";

const CropPricePage = dynamic(
  () => import("@/features/agromind/pages/CropPricePage").then((module) => module.CropPricePage),
  {
    loading: () => <RouteLoading variant="card" />,
  },
);

export function PricesClient() {
  return (
    <FeatureShell>
      <CropPricePage />
    </FeatureShell>
  );
}
