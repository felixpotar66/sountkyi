import { gibsUrl } from "@/lib/data/satellite";
export async function GET(req: Request) {
  const p = new URL(req.url).searchParams,
    kind = p.get("kind"),
    day = p.get("day") ?? "";
  if (
    (kind !== "flood" && kind !== "ndvi") ||
    !/^\d{4}-\d\d-\d\d$/.test(day) ||
    !Number.isFinite(Date.parse(day)) ||
    new Date(day).toISOString().slice(0, 10) !== day ||
    day > new Date().toISOString().slice(0, 10) ||
    (kind === "ndvi" ? day < "2018-01-01" || !day.endsWith("-01") : day < "2025-06-24")
  )
    return new Response(null, { status: 400 });
  try {
    const r = await fetch(gibsUrl(kind, day), { signal: AbortSignal.timeout(20000), redirect: "error" });
    if (r.ok && r.headers.get("content-type")?.startsWith("image/png"))
      return new Response(r.body, {
        headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=86400" },
      });
  } catch {}
  return new Response(null, { status: 503 });
}
