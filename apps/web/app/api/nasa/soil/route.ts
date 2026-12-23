import { buildPowerSoilUrl, readBoundedCoordinate } from "@/features/farming/lib/nasa-urls";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Soil wetness moves slowly; 6 h matches the client cache window. */
const CACHE_CONTROL = "public, max-age=0, s-maxage=21600, stale-while-revalidate=21600";

export async function GET(request: Request) {
  const searchParams = new URL(request.url).searchParams;
  const lat = readBoundedCoordinate(searchParams, "lat");
  const lon = readBoundedCoordinate(searchParams, "lon");
  if (lat === null || lon === null) {
    return Response.json({ message: "Invalid coordinates." }, { status: 400 });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30_000);
  try {
    const upstream = await fetch(buildPowerSoilUrl(lat, lon), {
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
      { message: "NASA POWER soil request failed." },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  } finally {
    clearTimeout(timer);
  }
}
