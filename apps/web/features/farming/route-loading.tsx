import { Skeleton } from "@/features/farming/ui/skeleton";
import { Spinner } from "@/features/farming/ui/spinner";
import { cn } from "@/lib/utils";

import { LoadingGuard } from "./loading-guard";

/**
 * One shared loading state for the whole app. Every Suspense / next/dynamic /
 * ClientOnly fallback and every App Router loading.tsx renders this, so a slow
 * connection never shows a bare line of unstyled text on a blank page.
 *
 * Kept free of hooks so it can be server-rendered inside loading.tsx; the
 * timeout/retry affordance lives in the client-only LoadingGuard child.
 */
export type RouteLoadingVariant = "page" | "chat" | "map" | "atlas" | "chart" | "card";

const LABELS: Record<RouteLoadingVariant, readonly [string, string]> = {
  page: ["Preparing your page…", "စာမျက်နှာ ပြင်ဆင်နေသည်…"],
  chat: ["Opening advisor…", "အကြံပေး ဖွင့်နေသည်…"],
  map: ["Loading map…", "မြေပုံ ဖွင့်နေသည်…"],
  atlas: ["Loading Myanmar…", "မြန်မာ့မြေပုံ ဖွင့်နေသည်…"],
  chart: ["Loading price chart…", "ဈေးနှုန်းဇယား ဖွင့်နေသည်…"],
  card: ["Loading…", "ဖွင့်နေသည်…"],
};

function SkeletonBlocks({ variant }: { variant: RouteLoadingVariant }) {
  switch (variant) {
    case "chat":
      return (
        <div className="app-loading__chat">
          <Skeleton className="h-9 w-52" />
          <div className="app-loading__chat-bubbles">
            <Skeleton className="ml-auto h-16 w-2/3" />
            <Skeleton className="h-24 w-4/5" />
            <Skeleton className="h-16 w-3/5" />
          </div>
          <Skeleton className="h-24 w-full" />
        </div>
      );
    case "map":
    case "atlas":
      return (
        <div className="app-loading__split">
          <Skeleton className="min-h-[320px] w-full" />
          <div className="app-loading__split-side">
            <Skeleton className="h-8 w-2/3" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-5/6" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </div>
        </div>
      );
    case "chart":
      return (
        <div className="app-loading__chart">
          <Skeleton className="h-6 w-1/3" />
          <Skeleton className="min-h-[220px] w-full" />
          <div className="app-loading__chart-legend">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-4 w-24" />
          </div>
        </div>
      );
    case "card":
      return (
        <div className="app-loading__card">
          <Skeleton className="h-7 w-1/2" />
          <Skeleton className="h-4 w-5/6" />
          <Skeleton className="h-4 w-2/3" />
        </div>
      );
    case "page":
    default:
      return (
        <div className="app-loading__page">
          <Skeleton className="h-14 w-full" />
          <div className="app-loading__intro">
            <Skeleton className="h-4 w-28" />
            <Skeleton className="h-10 w-2/3 max-w-xl" />
            <Skeleton className="h-4 w-1/2 max-w-lg" />
          </div>
          <div className="app-loading__grid">
            {[0, 1, 2].map((i) => (
              <div className="app-loading__card" key={i}>
                <Skeleton className="h-28 w-full" />
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-4 w-1/2" />
              </div>
            ))}
          </div>
        </div>
      );
  }
}

export function RouteLoading({
  variant = "page",
  label,
  labelMy,
  className,
}: {
  variant?: RouteLoadingVariant;
  label?: string;
  labelMy?: string;
  className?: string;
}) {
  const [en, my] = LABELS[variant];

  return (
    <div
      className={cn("app-loading", `app-loading--${variant}`, className)}
      role="status"
      aria-busy="true"
      aria-live="polite"
    >
      <div className="app-loading__shell">
        <SkeletonBlocks variant={variant} />
      </div>

      <div className="app-loading__status">
        <img src="/favicon.png" alt="" width={32} height={32} className="app-loading__brand" />
        <Spinner className="app-loading__spinner" />
        <span className="app-loading__label">
          <span lang="en">{label ?? en}</span>
          <span className="app-loading__sep" aria-hidden="true">
            {" / "}
          </span>
          <span lang="my">{labelMy ?? my}</span>
        </span>
      </div>

      <LoadingGuard />
    </div>
  );
}
