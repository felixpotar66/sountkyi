import { Suspense } from "react";

import { ProcessRoute } from "@/features/farming/process-route";
import { RouteLoading } from "@/features/farming/route-loading";
import { processHead } from "@/features/farming/metadata";

export const metadata = processHead(
  "Map your field",
  "Draw and measure your field boundary in Myanmar.",
);

export default function Page() {
  return (
    <Suspense fallback={<RouteLoading variant="map" />}>
      <ProcessRoute name="draw" />
    </Suspense>
  );
}
