import { createDeepSeek } from "@ai-sdk/deepseek";
import { isStepCount } from "ai";
import {
  DEEPSEEK_MODEL,
  MAX_OUTPUT_TOKENS,
  MAX_TOOL_STEPS,
  pauseChat,
  readUpstreamMessage,
} from "./limits";

/** Share transport, quotas and model settings. Upstream errors stay request-local. */
export function deepSeekOptions(apiKey: string, request: Request, onFailure: (message: string) => void) {
  const client = createDeepSeek({
    apiKey,
    fetch: async (input, init) => {
      const response = await fetch(input, init);
      if (!response.ok) {
        const message = await readUpstreamMessage(response.clone(), response.status);
        onFailure(message);
        if ([401, 402, 403].includes(response.status)) pauseChat(message, response.status);
      }
      return response;
    },
  });
  return {
    model: client.responses(DEEPSEEK_MODEL),
    abortSignal: request.signal,
    maxRetries: 0,
    maxOutputTokens: MAX_OUTPUT_TOKENS,
    stopWhen: isStepCount(MAX_TOOL_STEPS),
    providerOptions: { deepseek: { thinking: { type: "enabled" }, reasoningEffort: "low" } },
  };
}
