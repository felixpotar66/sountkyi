import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/** Optional same-origin proxy for synchronous EarthNet inference and metadata. */
async function proxy(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  // Read at request time: service bindings inject SOUNTKYI_API_URL in the function runtime.
  const base = (process.env.SOUNTKYI_API_URL || "http://127.0.0.1:8787").replace(/\/+$/, "");
  const target = `${base}/api/v1/${path.map(encodeURIComponent).join("/")}${req.nextUrl.search}`;
  try {
    const headers: Record<string, string> = {
      accept: req.headers.get("accept") ?? "*/*",
      "content-type": req.headers.get("content-type") ?? "application/json",
    };
    const lastEventId = req.headers.get("last-event-id");
    if (lastEventId) headers["last-event-id"] = lastEventId;
    const init: RequestInit = {
      method: req.method,
      headers,
      cache: "no-store",
      body: req.method === "GET" || req.method === "HEAD" ? undefined : await req.text(),
    };
    const upstream = await fetch(target, init);
    const out = new Headers();
    const ct = upstream.headers.get("content-type");
    if (ct) out.set("content-type", ct);
    if (ct?.includes("text/event-stream")) {
      out.set("cache-control", "no-cache, no-transform");
      out.set("x-accel-buffering", "no");
    }
    return new Response(upstream.body, { status: upstream.status, headers: out });
  } catch {
    return NextResponse.json(
      { code: "service_unavailable", message: "The local model service is not reachable.", details: null, request_id: "proxy" },
      { status: 503 },
    );
  }
}

export { proxy as GET, proxy as POST };
