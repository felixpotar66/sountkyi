"use client";

import type { AtlasCopy } from "../../data/atlas-copy";
import type { NasaStatus } from "../../types";

/** No `language` prop here, so the loading label is a fixed bilingual string. */
const LOADING_LABEL = "Loading… / ဖွင့်နေသည်…";

function labelFor(status: NasaStatus, copy: AtlasCopy): string {
  if (status === "live") return copy.statusLive;
  if (status === "cached") return copy.statusCached;
  if (status === "unavailable") return copy.statusUnavailable;
  return LOADING_LABEL;
}

export function ContextStatusBadge({ status, copy }: { status: NasaStatus; copy: AtlasCopy }) {
  return (
    <span className={`context-status context-status--${status}`}>{labelFor(status, copy)}</span>
  );
}
