"use client";

import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { useMemo, useRef } from "react";
import type { FieldChatContext } from "./types";

export type ChatMode = "pro" | "farmer";

interface SountKyiChatOptions {
  mode: ChatMode;
  chatId: string;
  language: "en" | "my";
  field?: FieldChatContext | null;
  onError?: (error: Error) => void;
  onFinish?: () => void;
}

/**
 * Owns the chat transport and its `useChat` wiring for both personas. The
 * current mode/language/field live in a ref refreshed on every render, so the
 * request body closure always serializes the latest selection without
 * rebuilding the transport. The chat id keeps the conversation scoped.
 */
export function useSountKyiChat({ mode, chatId, language, field, onError, onFinish }: SountKyiChatOptions) {
  const current = useRef({ mode, language, field });
  current.current = { mode, language, field };
  const transport = useMemo(
    () =>
      new DefaultChatTransport({
        api: "/api/chat",
        body: () => {
          const { field, language, mode } = current.current;
          return { mode, language, field: field ?? null };
        },
      }),
    [],
  );
  return useChat({
    id: chatId,
    messages: [] as UIMessage[],
    transport,
    onError,
    onFinish,
  });
}

/** Narrow local views over UIMessage parts (the SDK shape is intentionally loose). */

export interface ChatEvidence {
  id: string;
  label: string;
}

export interface ChatToolCall {
  name: string;
  state: string;
  output: Record<string, unknown> | null;
  errorText?: string;
}

export function messageText(message: UIMessage): string {
  const chunks: string[] = [];
  for (const part of message.parts as unknown[]) {
    const p = part as { type?: string; text?: string };
    if (p.type === "text" && typeof p.text === "string" && p.text.trim()) {
      chunks.push(p.text.trim());
    }
  }
  return chunks.join("\n\n");
}

export function messageReasoning(message: UIMessage): string {
  const chunks: string[] = [];
  for (const part of message.parts as unknown[]) {
    const p = part as { type?: string; text?: string };
    if (p.type === "reasoning" && typeof p.text === "string" && p.text.trim()) {
      chunks.push(p.text.trim());
    }
  }
  return chunks.join("\n\n");
}

export function messageTools(message: UIMessage): ChatToolCall[] {
  const tools: ChatToolCall[] = [];
  for (const part of message.parts as unknown[]) {
    const p = part as {
      type?: string;
      toolName?: string;
      state?: string;
      output?: unknown;
      errorText?: string;
    };
    if (typeof p.type === "string" && (p.type.startsWith("tool-") || p.type === "dynamic-tool")) {
      const name = p.toolName ?? (p.type.startsWith("tool-") ? p.type.slice("tool-".length) : "tool");
      const output = (p.output ?? null) as Record<string, unknown> | null;
      const state = p.state ?? (p.errorText ? "output-error" : output ? "output-available" : "input-available");
      tools.push({
        name,
        state,
        output,
        errorText: typeof p.errorText === "string" ? p.errorText : undefined,
      });
    }
  }
  return tools;
}

export function messageEvidence(message: UIMessage): ChatEvidence[] {
  const seen = new Set<string>();
  const out: ChatEvidence[] = [];
  for (const tool of messageTools(message)) {
    const output = tool.output;
    if (!output || typeof output !== "object") continue;
    const id = output["evidence_id"];
    const status = output["status"];
    if (typeof id === "string" && id && !seen.has(id)) {
      seen.add(id);
      out.push({ id, label: tool.name.replace(/_/g, " ") });
    }
    if (status && status !== "ok" && !seen.has(`${tool.name}:${status}`)) {
      seen.add(`${tool.name}:${status}`);
      out.push({ id: tool.name, label: String(status) });
    }
  }
  return out;
}
