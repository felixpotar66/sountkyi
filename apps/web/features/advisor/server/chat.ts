import { deepSeekOptions } from "@/features/chat/server/deepseek";
import { convertToModelMessages, streamText, validateUIMessages, type UIMessage } from "ai";
import { z } from "zod";
import { advisorInstructions } from "./prompt";
import { requestSchema, inlineImageBytes } from "../validation";
import { MAX_ADVISOR_PHOTOS, MAX_RAW_JSON_BYTES, TOO_LARGE_MESSAGE } from "./limits";
import {
  CHAT_PAUSED_MESSAGE,
  NO_KEY_MESSAGE,
  exceedsUtf8Budget,
  readChatBlock,
} from "@/features/chat/server/limits";
import { buildAdvisorTools } from "./tools";

// Public, account-free farmer advisor chat, ported from Nasa2 (FieldWise) and
// adapted to SountKyi: DeepSeek-only, in-process availability gate (no
// Supabase), no article-search tools. Conversations and photos are never
// persisted server-side.
export async function handleAdvisor(request: Request) {
  const aiKey = process.env["DEEPSEEK_API_KEY"];
  if (!aiKey) return Response.json({ message: NO_KEY_MESSAGE }, { status: 503 });
  try {
    const raw = await request.text();
    if (exceedsUtf8Budget(raw, MAX_RAW_JSON_BYTES))
      return Response.json({ message: TOO_LARGE_MESSAGE }, { status: 413 });
    const input = requestSchema.parse(JSON.parse(raw));

    // Availability gate: pauses after upstream auth failures and self-heals.
    const block = readChatBlock();
    if (block.blocked)
      return Response.json(
        { message: block.reason ? `${CHAT_PAUSED_MESSAGE} ${block.reason}` : CHAT_PAUSED_MESSAGE },
        { status: block.status ?? 403 },
      );

    // The SDK's structural validator throws its own error types on malformed
    // input; map any of them to a clean 400 instead of leaking a 500.
    let messages: UIMessage[];
    try {
      messages = await validateUIMessages({ messages: input.messages as UIMessage[] });
    } catch {
      return Response.json({ message: "Send a valid question or plant photo." }, { status: 400 });
    }
    const latest = messages.at(-1);
    if (
      !latest ||
      latest.role !== "user" ||
      latest.parts.some((p) => p.type !== "text" && p.type !== "file")
    )
      return Response.json({ message: "Send a question or plant photo." }, { status: 400 });
    let photoCount = 0;
    for (const message of messages) {
      if (message.role !== "user" && message.role !== "assistant")
        return Response.json({ message: "Invalid conversation role." }, { status: 400 });
      if (message.role === "user" && message.parts.some((p) => p.type !== "text" && p.type !== "file"))
        return Response.json({ message: "Invalid user message." }, { status: 400 });
      for (const part of message.parts) {
        if (
          part.type === "text" &&
          (part as { text?: string }).text &&
          (part as { text: string }).text.length > 20000
        )
          return Response.json({ message: "Please send a shorter question." }, { status: 400 });
        if (part.type === "file") {
          photoCount += 1;
          const filePart = part as unknown as { url?: string; mediaType?: string };
          if (typeof filePart.url === "string" && filePart.mediaType)
            inlineImageBytes(filePart.url, filePart.mediaType);
        }
      }
    }
    if (photoCount > MAX_ADVISOR_PHOTOS)
      return Response.json(
        { message: "Too many photos. Clear the chat before starting again." },
        { status: 400 },
      );

    let upstreamMessage = "";

    const latestText = latest.parts
      .filter((p) => p.type === "text")
      .map((p) => (p as { text?: string }).text ?? "")
      .join("\n");

    // Exact field coordinates stay in the observation tool, outside model instructions.
    const farm = input.farm;
    const context = farm && {
      district: farm.district,
      districtId: farm.districtId,
      modelRegion: farm.modelRegion,
      areaAcres: farm.areaAcres,
      crop: farm.crop,
      soil: farm.soil,
      water: farm.water,
      plan: farm.plan,
    };
    const result = streamText({
      ...deepSeekOptions(aiKey, request, (message) => {
        upstreamMessage = message;
      }),
      instructions: advisorInstructions(input.language, input.mode, context, latestText),
      messages: await convertToModelMessages(messages),
      tools: buildAdvisorTools({ request, input }),
    });

    return result.toUIMessageStreamResponse({
      originalMessages: messages,
      sendReasoning: true,
      headers: { "Cache-Control": "no-store" },
      onError: (error) => {
        console.error("Advisor execution failed", error);
        return upstreamMessage || "AI could not finish this answer. Please try again.";
      },
    });
  } catch (error) {
    if (request.signal.aborted) return new Response(null, { status: 499 });
    return Response.json(
      { message: error instanceof Error ? error.message : "Advisor unavailable." },
      {
        status:
          error instanceof z.ZodError ||
          error instanceof SyntaxError ||
          (error instanceof Error && /image|photo|conversation/i.test(error.message))
            ? 400
            : 500,
      },
    );
  }
}
