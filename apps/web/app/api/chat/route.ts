import { handleChat } from "@/features/chat/server/chat";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Streaming chat for both personas: POST { mode: "pro" | "farmer", language, field, messages }. */
export async function POST(request: Request) {
  return handleChat(request);
}
