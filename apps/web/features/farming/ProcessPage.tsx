"use client";

import { Suspense, type ReactNode } from "react";

import { RouteLoading } from "@/features/farming/route-loading";
import { Button } from "@/features/farming/ui/button";
import { Link, useLocation } from "./navigation";
import { FieldNotebook } from "./components/FieldNotebook";
import { useApp } from "./lib/AppContext";
import { useI18n } from "./lib/useI18n";
import { recommendationSetup } from "./lib/recommendation-setup";

const loadingFallback = <RouteLoading />;

/**
 * Previously the whole process tree was wrapped in <ClientOnly>, so the server
 * sent nothing but a line of loading text and every page waited for hydration.
 * The shell is now server-rendered; only widgets that genuinely need browser
 * APIs (Leaflet, WebGL, Recharts) keep an ssr:false boundary.
 */
export function ProcessPage({
  children,
  needsFarm = false,
  needsSetup = false,
}: {
  children: ReactNode;
  needsFarm?: boolean;
  needsSetup?: boolean;
}) {
  return (
    <ProcessContent needsFarm={needsFarm} needsSetup={needsSetup}>
      {children}
    </ProcessContent>
  );
}

function ProcessContent({
  children,
  needsFarm,
  needsSetup,
}: {
  children: ReactNode;
  needsFarm: boolean;
  needsSetup: boolean;
}) {
  const { activeFarm, ready } = useApp();
  const { t } = useI18n();
  const { pathname } = useLocation();

  // Farm data lives in localStorage, so pages that depend on it can only show
  // a skeleton until after mount. Pages without a farm dependency (explore,
  // prices) render real content straight from the server.
  const needsHydratedData =
    needsFarm || needsSetup || pathname === "/farms" || pathname === "/plan";
  if (!ready && needsHydratedData) return loadingFallback;

  if (needsFarm && !activeFarm) {
    return (
      <div className="mx-auto max-w-xl px-6 py-20">
        <h1 className="font-display text-3xl text-primary">{t("process.startTitle")}</h1>
        <Button asChild className="mt-6">
          <Link to="/draw">{t("process.startCta")}</Link>
        </Button>
      </div>
    );
  }
  if (
    needsSetup &&
    !recommendationSetup(activeFarm) &&
    !(pathname === "/results" && activeFarm?.referenceSetup)
  ) {
    return (
      <div className="mx-auto max-w-xl px-6 py-20">
        <h1 className="font-display text-3xl text-primary">{t("process.setupTitle")}</h1>
        <Button asChild className="mt-6">
          <Link to="/setup">{t("process.setupCta")}</Link>
        </Button>
      </div>
    );
  }

  const content = <Suspense fallback={<RouteLoading />}>{children}</Suspense>;
  return (
    <div className="farmer-page">
      {pathname === "/draw" || pathname === "/setup" ? (
        <FieldNotebook>{content}</FieldNotebook>
      ) : (
        content
      )}
    </div>
  );
}
