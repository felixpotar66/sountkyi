import { z } from "zod";

// Inline plant photos are re-encoded client-side; bound the decoded bytes to
// ~1 MB so a whole conversation stays under the 3.5 MB raw JSON budget.
export const MAX_INLINE_IMAGE_BYTES = 1024 * 1024;
const MAX_INLINE_DATA_URL_CHARS = Math.ceil((MAX_INLINE_IMAGE_BYTES * 4) / 3) + 64;

/** Saved-field context supplied by the farmer UI (unverified farmer input). */
export const fieldContextSchema = z
  .object({
    id: z.string(),
    name: z.string().max(200),
    district: z.string().max(120).nullable(),
    region: z.string().max(120).nullable(),
    crop: z.string().max(200).nullable(),
    lat: z.number().min(-90).max(90),
    lon: z.number().min(-180).max(180),
    areaHa: z.number().nonnegative().nullable(),
    water: z.enum(["rainfed", "irrigated", "not-sure"]).nullable(),
    soil: z.enum(["sandy", "loam", "clay"]).nullable(),
  })
  .nullable();

export const requestSchema = z.object({
  mode: z.enum(["pro", "farmer"]),
  language: z.enum(["en", "my"]),
  field: fieldContextSchema,
  messages: z.array(z.unknown()).min(1).max(200),
});

export function inlineImageBytes(url: string, type: string) {
  const prefix = `data:${type};base64,`;
  if (!url.startsWith(prefix) || url.length > MAX_INLINE_DATA_URL_CHARS)
    throw new Error("Choose a valid inline plant photo smaller than 1 MB.");
  let binary: string;
  try {
    binary = atob(url.slice(prefix.length));
  } catch {
    throw new Error("Invalid photo encoding.");
  }
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  imageBytes(bytes, type);
  return bytes;
}

export function imageBytes(bytes: Uint8Array, type: string) {
  if (bytes.length === 0 || bytes.length > MAX_INLINE_IMAGE_BYTES)
    throw new Error("Choose an image smaller than 1 MB.");
  const jpeg = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  const png = bytes[0] === 137 && bytes[1] === 80 && bytes[2] === 78 && bytes[3] === 71;
  const webp =
    new TextDecoder().decode(bytes.slice(0, 4)) === "RIFF" &&
    new TextDecoder().decode(bytes.slice(8, 12)) === "WEBP";
  if (
    !(
      (type === "image/jpeg" && jpeg) ||
      (type === "image/png" && png) ||
      (type === "image/webp" && webp)
    )
  )
    throw new Error("Choose a valid JPG, PNG or WebP image.");
}
