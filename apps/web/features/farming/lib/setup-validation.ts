export function hasCurrentCrop(
  crop: string | undefined,
  referenceName: string | undefined,
): boolean {
  return Boolean(crop || referenceName?.trim());
}

/**
 * Key-order-insensitive JSON serialization. Two objects with the same
 * content compare equal regardless of property order, so a reordered setup
 * draft never looks like a content change (which would wipe saved scenarios).
 * Undefined-valued keys are dropped, matching JSON.stringify semantics.
 */
export function stableJsonStringify(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(stableJsonStringify).join(",")}]`;
  }
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, entryValue]) => entryValue !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
      .map(([key, entryValue]) => `${JSON.stringify(key)}:${stableJsonStringify(entryValue)}`);
    return `{${entries.join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}
