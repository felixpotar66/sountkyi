import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/Feedback";
import { NationalExperience } from "@/features/national/NationalExperience";

export const metadata: Metadata = { title: "Agriculture" };

export default function Page() {
  return <Suspense fallback={<div className="national-loading-page"><Skeleton className="h-14 w-2/3" /><Skeleton className="h-[540px]" /></div>}><NationalExperience /></Suspense>;
}
