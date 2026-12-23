import { Suspense } from "react";

import { ProcessRoute } from "@/features/farming/process-route";
import { RouteLoading } from "@/features/farming/route-loading";
import { processHead } from "@/features/farming/metadata";

export const metadata = processHead(
  "Field analysis",
  "Review NASA weather context and crop rotation options for your field.",
);

export default function Page() {
  return (
    <Suspense fallback={<RouteLoading />}>
      <ProcessRoute name="results" needsFarm needsSetup />
    </Suspense>
  );
}
