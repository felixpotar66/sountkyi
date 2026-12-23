import { buildPowerImergUrl, readBoundedCoordinate } from "@/features/farming/lib/nasa-urls";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CACHE_CONTROL = "public, max-age=0, s-maxage=43200, stale-while-revalidate=86400";
const YMD = /^\d{8}$/;

export async function GET(request: Request) {
  const searchParams = new URL(request.url).searchParams;
  const lat = readBoundedCoordinate(searchParams, "lat");
  const lon = readBoundedCoordinate(searchParams, "lon");
  const start = searchParams.get("start") ?? "";
  const end = searchParams.get("end") ?? "";
  if (
    lat === null ||
    lon === null ||
    !YMD.test(start) ||
    !YMD.test(end) ||
    Number(start) > Number(end)
  ) {
    return Response.json({ message: "Invalid coordinates or date range." }, { status: 400 });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30_000);
  try {
    const upstream = await fetch(buildPowerImergUrl({ lat, lon }, { start, end }), {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    if (!upstream.ok) {
      const text = await upstream.text();
      return new Response(text, {
        status: upstream.status,
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
      });
    }
    const body = await upstream.json();
    return Response.json(body, { headers: { "Cache-Control": CACHE_CONTROL } });
  } catch {
    return Response.json(
      { message: "NASA IMERG request failed." },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  } finally {
    clearTimeout(timer);
  }
}
