// Constants and pure helpers for the SountKyi chat handler (pro analyst +
// farmer advisor), ported from the Anyar/FieldWise DeepSeek integration and
// adapted to a single in-process availability gate. Nothing here holds request
// state, so the byte budget, upstream-error parsing and pause semantics stay
// reusable and testable in isolation.

export const DEEPSEEK_MODEL = "deepseek-flash";

// Keep generous but bounded budgets: a whole conversation stays well under the
// Next.js 4.5 MB body cap even with inline photos.
export const MAX_RAW_JSON_BYTES = Math.floor(3.5 * 1024 * 1024);
export const MAX_PHOTOS = 8;
export const MAX_OUTPUT_TOKENS = 3000;
export const MAX_TOOL_STEPS = 10;
export const MAX_TEXT_CHARS = 20_000;

export const TOO_LARGE_MESSAGE =
  "This conversation is too large to send. Clear the chat or send smaller photos and try again. " +
  "စကားဝိုင်း ကြီးနေပါသည် — ရှင်းလင်းပြီး ပြန်စမ်းကြည့်ပါ။";

export const NO_KEY_MESSAGE =
  "AI chat is not configured on this server. Add DEEPSEEK_API_KEY to apps/web/.env.local and restart. " +
  "AI စကားဝိုင်း မလုပ်ဆောင်နိုင်ပါ — DEEPSEEK_API_KEY ကို apps/web/.env.local တွင် ထည့်ပြီး ပြန်စတင်ပါ။";

// Fixed bilingual prefix so a paused chat never surfaces raw vendor error text
// as the whole user-facing message; the upstream reason is appended as
// secondary detail only.
export const CHAT_PAUSED_MESSAGE =
  "AI access is paused and resumes automatically once the pause expires. " +
  "AI အသုံးပြုခွင့်ကို ယာယီရပ်ဆိုင်းထားပြီး သတ်မှတ်ချိန်ပြည့်ပါက အလိုအလျောက် ပြန်လည်ရနိုင်မည်။";

export const PAUSE_TTL_HOURS = 168; // 7 days, matches the FieldWise gateway default.

interface PauseState {
  blocked: boolean;
  reason?: string;
  status?: number;
  blockedAt?: number;
}

// In-process availability gate: pauses on upstream 401/402/403 and self-heals
// after the TTL. A server restart clears it, which is fine — the gate fails
// open and never takes the app down with it.
const pauseState: PauseState = { blocked: false };

export function readChatBlock(): PauseState {
  if (pauseState.blocked) {
    const ageHours = (Date.now() - (pauseState.blockedAt ?? 0)) / 3_600_000;
    if (ageHours >= PAUSE_TTL_HOURS) {
      pauseState.blocked = false;
      pauseState.reason = undefined;
      pauseState.status = undefined;
    }
  }
  return { ...pauseState };
}

export function pauseChat(reason: string, status: number): void {
  pauseState.blocked = true;
  pauseState.reason = reason;
  pauseState.status = status;
  pauseState.blockedAt = Date.now();
}

/** UTF-8 byte length check without allocating a copy of the whole body. */
export function exceedsUtf8Budget(value: string, budget: number): boolean {
  // UTF-8 is never shorter than the UTF-16 code-unit count (fast ASCII path).
  if (value.length > budget) return true;
  let bytes = 0;
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code < 0x80) bytes += 1;
    else if (code < 0x800) bytes += 2;
    else if (code >= 0xd800 && code <= 0xdbff && i + 1 < value.length) {
      const next = value.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        bytes += 4;
        i += 1;
      } else bytes += 3;
    } else bytes += 3;
    if (bytes > budget) return true;
  }
  return false;
}

/** Read a bounded, human-safe message from an upstream error response. */
export async function readUpstreamMessage(response: Response, status: number): Promise<string> {
  const fallback = `DeepSeek request failed (${status}).`;
  try {
    const text = await response.text();
    if (!text) return fallback;
    try {
      const data = JSON.parse(text) as { message?: unknown; error?: { message?: unknown } | string };
      const message = data.error
        ? typeof data.error === "string"
          ? data.error
          : typeof data.error.message === "string"
            ? data.error.message
            : undefined
        : typeof data.message === "string"
          ? data.message
          : undefined;
      if (message && message.length <= 300) return message;
      if (message) return `${message.slice(0, 297)}…`;
    } catch {
      if (text.length <= 300 && /^[\x20-\x7E\u1000-\u109F]*$/.test(text)) return text;
    }
    return fallback;
  } catch {
    return fallback;
  }
}
