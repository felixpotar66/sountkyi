"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { TooltipProvider } from "@/components/ui/Tooltip";
import { PrefsSync } from "./PrefsSync";
import { TopBar } from "./TopBar";
import { NavRail } from "./NavRail";
import { StatusBar } from "./StatusBar";
import { CommandPalette } from "./CommandPalette";
import { AboutDialog } from "./AboutDialog";
import { Toaster } from "@/components/ui/Toaster";
import { AnalystDrawer } from "@/features/analyst/AnalystDrawer";

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return (
    <TooltipProvider>
      <PrefsSync />
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[200] focus:rounded-md focus:border focus:border-accent focus:bg-panel focus:px-3 focus:py-2 focus:text-sm focus:text-ink"
      >
        Skip to content
      </a>
      <div id="app-shell" className="flex h-dvh w-full flex-col overflow-hidden bg-canvas text-ink">
        <TopBar />
        <div className="flex min-h-0 flex-1">
          <NavRail />
          <main id="main" data-page={pathname} className="scroll-area relative min-w-0 flex-1 bg-canvas">
            {children}
          </main>
        </div>
        <StatusBar />
      </div>
      <CommandPalette />
      <AboutDialog />
      <AnalystDrawer />
      <Toaster />
    </TooltipProvider>
  );
}
