import { NextRequest } from "next/server";
import { readFile } from "node:fs/promises";
import path from "node:path";

export const dynamic = "force-dynamic";

/**
 * Serves preview artifacts written at runtime by the local model service
 * (public/data/engine/preview-<jobId>.png). `next start` does not serve files that
 * were added to /public after startup, so live job previews go through this route.
 */
export async function GET(_req: NextRequest, ctx: { params: Promise<{ file: string }> }) {
  const { file } = await ctx.params;
  if (!/^[a-zA-Z0-9._-]+\.png$/.test(file)) {
    return new Response("Not found", { status: 404 });
  }
  try {
    const fp = path.join(process.cwd(), "public", "data", "engine", file);
    const buf = await readFile(fp);
    return new Response(new Uint8Array(buf), {
      headers: { "content-type": "image/png", "cache-control": "no-store" },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
