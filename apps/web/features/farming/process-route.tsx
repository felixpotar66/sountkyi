"use client";

import dynamic from "next/dynamic";
import { Suspense, type ComponentType } from "react";

import { RouteLoading } from "@/features/farming/route-loading";
import { ProcessPage } from "@/features/farming/ProcessPage";

const loading = () => <RouteLoading />;

// /explore has no localStorage dependency, so its shell is server-rendered.
// The WebGL scene inside it still has its own ssr:false boundary.
const ExplorePage = dynamic(() => import("@/features/farming/pages/ExplorePage"), { loading });
const DrawPage = dynamic(() => import("@/features/farming/pages/DrawPage"), {
  ssr: false,
  loading,
});
const SetupPage = dynamic(() => import("@/features/farming/pages/SetupPage"), {
  ssr: false,
  loading,
});
const ResultsPage = dynamic(() => import("@/features/farming/pages/ResultsPage"), {
  ssr: false,
  loading,
});
const SavedFarmsPage = dynamic(() => import("@/features/farming/pages/SavedFarmsPage"), {
  ssr: false,
  loading,
});
const RotationPage = dynamic(() => import("@/features/farming/pages/RotationPage"), {
  ssr: false,
  loading,
});
const StoryPage = dynamic(() => import("@/features/farming/pages/StoryPage"), {
  ssr: false,
  loading,
});
const PlanPage = dynamic(() => import("@/features/farming/pages/PlanPage"), {
  ssr: false,
  loading,
});

const pages: Record<ProcessRouteName, ComponentType> = {
  explore: ExplorePage,
  draw: DrawPage,
  setup: SetupPage,
  results: ResultsPage,
  plan: PlanPage,
  farms: SavedFarmsPage,
  rotation: RotationPage,
  story: StoryPage,
};

export type ProcessRouteName =
  "explore" | "draw" | "setup" | "results" | "plan" | "farms" | "rotation" | "story";

export function ProcessRoute({
  name,
  needsFarm = false,
  needsSetup = false,
}: {
  name: ProcessRouteName;
  needsFarm?: boolean;
  needsSetup?: boolean;
}) {
  const Page = pages[name];
  return (
    <Suspense fallback={<RouteLoading />}>
      <ProcessPage needsFarm={needsFarm} needsSetup={needsSetup}>
        <Page />
      </ProcessPage>
    </Suspense>
  );
}
