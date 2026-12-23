"use client";

import dynamic from "next/dynamic";

import { RouteLoading } from "@/features/farming/route-loading";

const AdvisorPage = dynamic(() => import("@/features/advisor/AdvisorPage"), {
  ssr: false,
  loading: () => <RouteLoading variant="chat" />,
});

export function AdvisorClient() {
  return <AdvisorPage />;
}
