import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * Reports whether the optional EarthNet service is reachable.
 * "cached" means the bundled EarthNet predictions and local TypeScript inference are available.
 */
export async function GET() {
  const base = (process.env.SOUNTKYI_API_URL || "http://127.0.0.1:8787").replace(/\/+$/, "");
  const ai_configured = Boolean(process.env.DEEPSEEK_API_KEY?.trim());
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 900);
    const r = await fetch(`${base}/api/v1/health`, { signal: ctrl.signal, cache: "no-store" });
    clearTimeout(timer);
    if (!r.ok) throw new Error(`API responded ${r.status}`);
    const data = (await r.json()) as Record<string, unknown>;
    return NextResponse.json({ mode: "live", ai_configured, api: data });
  } catch {
    return NextResponse.json({ mode: "cached", ai_configured });
  }
}
