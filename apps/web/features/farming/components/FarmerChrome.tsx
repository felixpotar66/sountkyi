"use client";

import type { ReactNode } from "react";
import { PrefsSync } from "@/components/shell/PrefsSync";
import { Toaster } from "@/components/ui/Toaster";
import { useApp } from "../lib/AppContext";
import { useI18n } from "../lib/useI18n";
import { useLocation } from "../navigation";
import { SiteNavigation } from "./SiteNavigation";
import { TopBar } from "./TopBar";

interface BackTarget {
  to: string;
  labelKey: string;
}

function backTargetFor(
  pathname: string,
  activeFarm: ReturnType<typeof useApp>["activeFarm"],
): BackTarget | null {
  if (pathname === "/") return null;
  if (pathname === "/draw") {
    return {
      to: activeFarm?.setup ? "/results" : activeFarm ? "/setup" : "/",
      labelKey: "nav.back",
    };
  }
  if (pathname === "/setup") {
    return { to: activeFarm ? "/draw?edit=1" : "/draw", labelKey: "nav.back" };
  }
  if (pathname.startsWith("/results")) return { to: "/farms", labelKey: "nav.savedFields" };
  if (pathname.startsWith("/plan")) return { to: "/results", labelKey: "plan.back" };
  if (pathname.startsWith("/farms")) return { to: "/", labelKey: "nav.backHome" };
  if (
    pathname.startsWith("/explore") ||
    pathname.startsWith("/agromind/prices") ||
    pathname.startsWith("/prices")
  ) {
    return { to: "/", labelKey: "nav.backHome" };
  }
  if (pathname.startsWith("/advisor")) return { to: "/farms", labelKey: "nav.back" };
  if (pathname.startsWith("/rotation/") || pathname.startsWith("/story/")) {
    return { to: "/results", labelKey: "results.title" };
  }
  return { to: "/", labelKey: "nav.backHome" };
}

/**
 * Single chrome boundary for every farmer route: shared preferences sync, the
 * SountKyi top bar, workspace navigation and the toast region. Pages only
 * render their own content.
 */
export function FarmerChrome({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  const { activeFarm, language } = useApp();
  const { t } = useI18n();
  const back = backTargetFor(pathname, activeFarm);

  return (
    <div className="farm-process farmer-shell" lang={language}>
      <PrefsSync />
      <a href="#main" className="skip-link">
        {t("app.skip")}
      </a>
      <TopBar backTo={back?.to} backLabel={back ? t(back.labelKey) : undefined} />
      <SiteNavigation />
      <div className="farmer-shell-body">{children}</div>
      <Toaster />
    </div>
  );
}
