/* Only cache public documents and assets. Only cache the public VIIRS raster API. Never cache chat, image
 * uploads, cross-origin tiles, or Next.js router payloads as HTML. */
const prefix = "sountkyi-public-";
const version = new URL(self.location.href).searchParams.get("v") || "1";
const cacheName = prefix + version;
const pages = [
  "/",
  "/overview",
  "/explore", "/disasters", "/agriculture", "/data", "/engine", "/investigations", "/reports", "/simulation",
  "/farmer",
  "/farmer/draw",
  "/farmer/farms",
  "/farmer/setup",
  "/farmer/results",
  "/farmer/plan",
  "/farmer/explore",
];
const files = [
  "/atlas/regions.json",
  "/atlas/climate.json",
  "/data/farmer/prices.json",
  "/data/models.json",
  "/data/datasets.json",
  "/data/earthnet.json",
  ...[
    "predictions.json", "viirs/index.json", "viirs/mask.png", "rivers.json","agromet.json", "announcements.json", "myanmar-outline.geojson", "national-backdrop.webp",
    "forecast.json",
    "myanmar-districts.geojson",
    "myanmar-regions.geojson",
    "regions-index.json",
  ].map((f) => "/data/national/" + f),
];

async function warm() {
  const cache = await caches.open(cacheName);
  const scripts = new Set();
  await Promise.allSettled(
    [...pages, ...files].map(async (path) => {
      const response = await fetch(path, { cache: "no-cache" });
      if (!response.ok) return;
      if (pages.includes(path)) {
        const html = await response.clone().text();
        for (const match of html.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+\.(?:css|js|woff2))"/g))
          scripts.add(match[1]);
      }
      await cache.put(path, response);
    }),
  );
  await Promise.allSettled([...scripts].map((path) => cache.add(path)));
}
self.addEventListener("install", (event) => event.waitUntil(warm()));
self.addEventListener("activate", (event) =>
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys())
        if (name.startsWith(prefix) && name !== cacheName) await caches.delete(name);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (event) => {
  const req = event.request,
    url = new URL(req.url);
  if (
    req.method !== "GET" ||
    url.origin !== self.location.origin ||
    req.headers.has("rsc") ||
    url.searchParams.has("_rsc")
  )
    return;
  const path = url.pathname,
    document = req.mode === "navigate" && pages.includes(path);
  const asset =
    path.startsWith("/_next/static/") ||
    path.startsWith("/atlas/") ||
    path.startsWith("/data/national/") ||
    path === "/api/nasa/viirs" ||
    files.includes(path);
  if (!document && !asset) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(cacheName);
      const key = document ? path : req;
      const saved = await cache.match(key, { ignoreVary: true });
      if (saved && path.startsWith("/_next/static/")) return saved;
      try {
        const res = await fetch(req);
        if (!res.ok) return saved || res;
        if (path.endsWith(".json") || path.endsWith(".geojson")) await res.clone().json();
        if (!res.redirected && (!document || res.headers.get("Content-Type")?.includes("text/html"))) {
          await cache.put(key, res.clone()).catch(() => {});
        }
        return res;
      } catch {
        return saved || Response.error();
      }
    })(),
  );
});
