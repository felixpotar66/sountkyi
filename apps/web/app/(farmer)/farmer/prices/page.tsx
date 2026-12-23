import { Suspense } from "react";

import { RouteLoading } from "@/features/farming/route-loading";
import { processHead } from "@/features/farming/metadata";
import { PricesClient } from "./PricesClient";

export const metadata = processHead(
  "Myanmar crop prices",
  "Compare historical retail crop prices and clearly labelled twelve-month estimates by crop, region and weight unit with SountKyi.",
);

export default function Page() {
  return (
    <Suspense fallback={<RouteLoading variant="chart" />}>
      <PricesClient />
    </Suspense>
  );
}
