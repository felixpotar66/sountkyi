import type { Metadata } from "next";
import { Suspense } from "react";

import { RouteLoading } from "@/features/farming/route-loading";
import HomePage from "@/features/farming/pages/HomePage";

export const metadata: Metadata = {
  title: "SountKyi — Know your land, plan your future",
  description:
    "Map your farm, understand NASA weather signals and plan crops with clear, practical next steps.",
  openGraph: {
    title: "SountKyi — Earth intelligence for farmers",
    description: "Map your farm, read NASA weather signals, and plan your next season.",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "SountKyi — Earth intelligence for farmers",
    description: "Map your farm, read NASA weather signals, and plan your next season.",
  },
};

export default function Page() {
  return (
    <Suspense fallback={<RouteLoading />}>
      <HomePage />
    </Suspense>
  );
}
