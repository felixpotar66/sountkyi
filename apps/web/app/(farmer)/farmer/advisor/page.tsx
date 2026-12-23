import { Suspense } from "react";

import { RouteLoading } from "@/features/farming/route-loading";
import { processHead } from "@/features/farming/metadata";
import { AdvisorClient } from "./AdvisorClient";

export const metadata = processHead(
  "AI Agriculture Advisor",
  "Ask SountKyi about plant photos, pests and field weather without an account or saved chat history.",
);

export default function Page() {
  return (
    <Suspense fallback={<RouteLoading variant="chat" />}>
      <AdvisorClient />
    </Suspense>
  );
}
