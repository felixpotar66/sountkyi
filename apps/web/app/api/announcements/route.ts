import { notices } from "@/lib/data/notices.server";
export async function GET() {
  return Response.json(await notices(), { headers: { "Cache-Control": "public, max-age=900" } });
}
