import { Suspense } from "react";

import { ProcessRoute } from "@/features/farming/process-route";
import { RouteLoading } from "@/features/farming/route-loading";
import { processHead } from "@/features/farming/metadata";

export const metadata = processHead(
  "Field plan",
  "Print a one-page summary of crop options, NASA climate context and local checks for your field.",
);

export default function Page() {
  return (
    <Suspense fallback={<RouteLoading />}>
      <ProcessRoute name="plan" needsFarm needsSetup />
    </Suspense>
  );
}
