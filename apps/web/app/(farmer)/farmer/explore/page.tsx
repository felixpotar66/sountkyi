import { Suspense } from "react";

import { ProcessRoute } from "@/features/farming/process-route";
import { RouteLoading } from "@/features/farming/route-loading";
import { processHead } from "@/features/farming/metadata";

export const metadata = processHead(
  "Explore Myanmar",
  "Explore Myanmar's regions in 3D, review long-run climate and choose the Magway field map.",
);

export default function Page() {
  return (
    <Suspense fallback={<RouteLoading variant="atlas" />}>
      <ProcessRoute name="explore" />
    </Suspense>
  );
}
