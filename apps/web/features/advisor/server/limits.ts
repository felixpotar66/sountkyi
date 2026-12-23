import {
  DEEPSEEK_MODEL,
  MAX_OUTPUT_TOKENS,
  MAX_RAW_JSON_BYTES,
  MAX_TOOL_STEPS,
  TOO_LARGE_MESSAGE,
} from "@/features/chat/server/limits";

// Advisor-specific limits ported from Nasa2 (FieldWise).
export { DEEPSEEK_MODEL, MAX_OUTPUT_TOKENS, MAX_RAW_JSON_BYTES, MAX_TOOL_STEPS, TOO_LARGE_MESSAGE };

export const MAX_ADVISOR_PHOTOS = 8;
export const EXTERNAL_FETCH_TIMEOUT_MS = 18_000;

/** Runs an external fetch with a bounded timeout while honouring request abort. */
export async function fetchExternal(
  url: string,
  init: RequestInit,
  parentSignal: AbortSignal,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), EXTERNAL_FETCH_TIMEOUT_MS);
  const onParentAbort = () => controller.abort();
  if (parentSignal.aborted) controller.abort();
  else parentSignal.addEventListener("abort", onParentAbort, { once: true });
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
    parentSignal.removeEventListener("abort", onParentAbort);
  }
}
