"use client";

import type { ReactNode } from "react";

import { PageFooter } from "@/features/farming/components/PageFooter";

/**
 * Content shell for the crop-price workspace. The shared farmer top bar and
 * navigation are supplied by FarmerChrome at the route-group layout.
 */
export function FeatureShell({ children }: { children: ReactNode }) {
  return (
    <div className="agro-features">
      {children}
      <PageFooter compact />
    </div>
  );
}
