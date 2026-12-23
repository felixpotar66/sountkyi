import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/Feedback";
import { SimulationClient } from "@/features/simulation/SimulationClient";

export const metadata: Metadata = { title: "Simulation" };

function SimulationFallback() {
  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-line px-6 py-5">
        <Skeleton className="h-3 w-40" />
        <Skeleton className="mt-3 h-6 w-64" />
        <Skeleton className="mt-2 h-3 w-96" />
      </div>
      <div className="grid flex-1 grid-cols-1 gap-4 p-6 xl:grid-cols-12">
        <Skeleton className="h-[440px] xl:col-span-7" />
        <Skeleton className="h-[440px] xl:col-span-5" />
      </div>
    </div>
  );
}

export default function Page() {
  return (
    <Suspense fallback={<SimulationFallback />}>
      <SimulationClient />
    </Suspense>
  );
}
