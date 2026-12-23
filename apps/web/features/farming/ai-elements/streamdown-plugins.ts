import type { PluginConfig } from "streamdown";

/**
 * Mermaid, KaTeX, Shiki and the CJK line-breaker are multi-megabyte extras.
 * An agriculture advisor almost never emits a fenced code block or a diagram,
 * so importing them at module scope made every advisor visit download them.
 *
 * Plugins are now fetched only once a message actually contains rich markdown,
 * and cached for the rest of the session.
 */
let cachedPlugins: PluginConfig | null = null;
let pending: Promise<PluginConfig> | null = null;

export const EMPTY_PLUGINS: PluginConfig = {};

/** Cheap, allocation-free check used during streaming. */
export function needsRichPlugins(text: string): boolean {
  return text.includes("```") || text.includes("$$");
}

export function loadRichPlugins(): Promise<PluginConfig> {
  if (cachedPlugins) return Promise.resolve(cachedPlugins);
  if (pending) return pending;

  pending = Promise.all([
    import("@streamdown/code"),
    import("@streamdown/math"),
    import("@streamdown/mermaid"),
    import("@streamdown/cjk"),
  ])
    .then(([code, math, mermaid, cjk]) => {
      cachedPlugins = {
        cjk: cjk.cjk,
        code: code.code,
        math: math.math,
        mermaid: mermaid.mermaid,
      };
      return cachedPlugins;
    })
    .catch(() => {
      // A failed optional chunk must never break the chat: plain markdown still renders.
      pending = null;
      return EMPTY_PLUGINS;
    });

  return pending;
}
