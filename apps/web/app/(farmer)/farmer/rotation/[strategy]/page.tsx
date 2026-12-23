import { Suspense } from "react";

import { ProcessRoute } from "@/features/farming/process-route";
import { RouteLoading } from "@/features/farming/route-loading";
import { processHead } from "@/features/farming/metadata";

export const metadata = processHead(
  "Compare crop plans",
  "Compare calendars, evidence and editable two-year crop scenarios.",
);

export default function Page() {
  return (
    <Suspense fallback={<RouteLoading />}>
      <ProcessRoute name="rotation" needsFarm needsSetup />
    </Suspense>
  );
}
