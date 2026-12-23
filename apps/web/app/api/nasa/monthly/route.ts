import { buildPowerMonthlyUrl, readBoundedCoordinate } from "@/features/farming/lib/nasa-urls";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Shared edge cache mirrors the client's 12 h NASA cache window. */
const CACHE_CONTROL = "public, max-age=0, s-maxage=43200, stale-while-revalidate=86400";

export async function GET(request: Request) {
  const searchParams = new URL(request.url).searchParams;
  const lat = readBoundedCoordinate(searchParams, "lat");
  const lon = readBoundedCoordinate(searchParams, "lon");
  const end = Number(searchParams.get("end"));
  const currentYear = new Date().getUTCFullYear();
  if (lat === null || lon === null || !Number.isInteger(end) || end < 2016 || end > currentYear) {
    return Response.json({ message: "Invalid coordinates or year." }, { status: 400 });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30_000);
  try {
    const upstream = await fetch(buildPowerMonthlyUrl({ lat, lon }, end), {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    if (!upstream.ok) {
      // Pass the status through so the client's rate-limit and error mapping
      // keeps working against the proxy exactly as it did against POWER.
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
      { message: "NASA POWER monthly request failed." },
      { status: 502, headers: { "Cache-Control": "no-store" } },
    );
  } finally {
    clearTimeout(timer);
  }
}
