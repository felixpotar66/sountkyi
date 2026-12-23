import type { ReactNode } from "react";
import { Providers } from "@/components/providers/Providers";
import { TooltipProvider } from "@/components/ui/Tooltip";
import { AppProvider } from "@/features/farming/lib/AppContext";
import { FarmerChrome } from "@/features/farming/components/FarmerChrome";
import "@/features/farming/styles/nasa-theme.css";
import "@/features/farming/styles/nasa-base.css";
import "@/features/farming/styles/app-features.css";

/**
 * Farmer mode shares SountKyi's typography, brand and preference store. The
 * FarmerChrome client boundary adds the shared top bar, workspace navigation
 * and tooltip context once for every farmer route.
 */
export default function FarmerLayout({ children }: { children: ReactNode }) {
  return (
    <div className="nasa-scope">
      <Providers>
        <TooltipProvider>
          <AppProvider>
            <FarmerChrome>{children}</FarmerChrome>
          </AppProvider>
        </TooltipProvider>
      </Providers>
    </div>
  );
}
