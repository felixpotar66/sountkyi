import { Suspense } from "react";

import { ProcessRoute } from "@/features/farming/process-route";
import { RouteLoading } from "@/features/farming/route-loading";
import { processHead } from "@/features/farming/metadata";

export const metadata = processHead(
  "Saved fields",
  "Reopen and manage your locally saved fields and crop plans.",
);

export default function Page() {
  return (
    <Suspense fallback={<RouteLoading />}>
      <ProcessRoute name="farms" />
    </Suspense>
  );
}
