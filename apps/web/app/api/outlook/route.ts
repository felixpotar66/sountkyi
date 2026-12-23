import { refreshWeather } from "@/lib/data/location-weather.server";

export async function GET(request: Request) {
  try {
    const id = new URL(request.url).searchParams.get("place") ?? "";
    const weather = await refreshWeather(id);
    return weather
      ? Response.json(weather, { headers: { "Cache-Control": "no-store" } })
      : new Response(null, { status: 404 });
  } catch {
    return new Response(null, { status: 503 });
  }
}
