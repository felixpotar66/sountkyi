import { Suspense } from "react";

import { ProcessRoute } from "@/features/farming/process-route";
import { RouteLoading } from "@/features/farming/route-loading";
import { processHead } from "@/features/farming/metadata";

export const metadata = processHead(
  "Seasonal field view",
  "Explore your current crop and future seasons in an illustrative 3D or 2D field view.",
);

export default function Page() {
  return (
    <Suspense fallback={<RouteLoading />}>
      <ProcessRoute name="story" needsFarm needsSetup />
    </Suspense>
  );
}
