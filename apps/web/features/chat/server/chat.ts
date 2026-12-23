import { deepSeekOptions } from "@/features/chat/server/deepseek";
import { convertToModelMessages, streamText, validateUIMessages, type UIMessage } from "ai";
import { farmerInstructions, proInstructions } from "./prompts";
import { requestSchema, inlineImageBytes } from "./validation";
import {
  CHAT_PAUSED_MESSAGE,
  MAX_PHOTOS,
  MAX_RAW_JSON_BYTES,
  MAX_TEXT_CHARS,
  NO_KEY_MESSAGE,
  TOO_LARGE_MESSAGE,
  exceedsUtf8Budget,
  readChatBlock,
} from "./limits";
import { buildChatTools } from "./data-tools";

// One chat handler, two personas: the professional analyst and the farmer
// advisor. Conversations and photos are never persisted; the only durable
// state is the in-process availability flag.
export async function handleChat(request: Request) {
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

    const messages = await validateUIMessages({ messages: input.messages as UIMessage[] });
    const latest = messages.at(-1);
    if (!latest || latest.role !== "user")
      return Response.json({ message: "Send a valid question." }, { status: 400 });
    const latestText = latest.parts
      .filter((p) => p.type === "text")
      .map((p) => (p as { text?: string }).text ?? "")
      .join("\n");

    let photoCount = 0;
    for (const message of messages) {
      if (message.role !== "user" && message.role !== "assistant")
        return Response.json({ message: "Invalid conversation role." }, { status: 400 });
      for (const part of message.parts) {
        if (part.type === "text" && (part as { text: string }).text.length > MAX_TEXT_CHARS)
          return Response.json({ message: "Please send a shorter question." }, { status: 400 });
        if (part.type === "file") {
          if (input.mode === "pro")
            return Response.json(
              { message: "Photos are supported in the farmer advisor only." },
              { status: 400 },
            );
          photoCount += 1;
          const filePart = part as { url?: string; mediaType?: string };
          if (typeof filePart.url === "string" && filePart.mediaType)
            inlineImageBytes(filePart.url, filePart.mediaType);
        }
      }
    }
    if (photoCount > MAX_PHOTOS)
      return Response.json(
        { message: "Too many photos. Clear the chat before starting again." },
        { status: 400 },
      );

    let upstreamMessage = "";

    const instructions =
      input.mode === "pro"
        ? proInstructions(input.language, latestText)
        : farmerInstructions(input.language, latestText, input.field);

    const result = streamText({
      ...deepSeekOptions(aiKey, request, (message) => {
        upstreamMessage = message;
      }),
      instructions,
      messages: await convertToModelMessages(messages),
      tools: buildChatTools(),
    });

    return result.toUIMessageStreamResponse({
      originalMessages: messages,
      sendReasoning: true,
      headers: { "Cache-Control": "no-store" },
      onError: (error) => {
        console.error("Chat execution failed", error);
        return upstreamMessage || "AI could not finish this answer. Please try again.";
      },
    });
  } catch (error) {
    if (request.signal.aborted) return new Response(null, { status: 499 });
    const message = error instanceof Error ? error.message : "Chat unavailable.";
    const bad = /image|photo|conversation|valid question|shorter question/i.test(message);
    return Response.json({ message }, { status: bad ? 400 : 500 });
  }
}
