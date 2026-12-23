"use client";
import { useEffect } from "react";

export function OfflineShell() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    const script = document.querySelector<HTMLScriptElement>('script[src^="/_next/static/"]');
    const version = script?.src.split("/").pop() ?? "1";
    void navigator.serviceWorker
      .register("/sountkyi-worker.js?v=" + encodeURIComponent(version))
      .then(async () => {
        await navigator.serviceWorker.ready;
        // Include lazy chunks (notably WebGL) loaded before the worker claimed this tab.
        const cache = await caches.open("sountkyi-public-" + version);
        const assets = performance
          .getEntriesByType("resource")
          .map((e) => new URL(e.name))
          .filter((u) => u.origin === location.origin && u.pathname.startsWith("/_next/static/"));
        await Promise.allSettled(
          assets.map(async (u) => {
            if (!(await cache.match(u.href))) await cache.add(u.href);
          }),
        );
      })
      .catch(() => {
        /* Device cache unavailable. Online mode stays functional. */
      });
  }, []);
  return null;
}
