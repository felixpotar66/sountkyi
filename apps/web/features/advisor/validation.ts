import { z } from "zod";

// Inline plant photos are re-encoded client-side; bound the decoded bytes to
// ~1 MB so a whole conversation stays under the 3.5 MB raw JSON budget.
export const MAX_INLINE_IMAGE_BYTES = 1024 * 1024;
const MAX_INLINE_DATA_URL_CHARS = Math.ceil((MAX_INLINE_IMAGE_BYTES * 4) / 3) + 64;

export const farmContextSchema = z
  .object({
    id: z.string(),
    name: z.string().max(200),
    district: z.string().max(100).optional(),
    districtId: z.string().max(100).optional(),
    modelRegion: z.string().max(60).optional(),
    plan: z
      .object({
        season: z.enum(["monsoon", "post-monsoon", "summer"]),
        date: z.string().max(20).optional(),
        waterRequired: z.boolean(),
        alternatives: z.array(z.string().max(50)).max(2),
      })
      .optional(),
    crop: z.string().max(200).nullable(),
    lat: z.number().min(-90).max(90),
    lon: z.number().min(-180).max(180),
    areaAcres: z.number().nonnegative(),
    water: z.string().nullable(),
    soil: z.string().nullable(),
  })
  .nullable();
export const requestSchema = z.object({
  language: z.enum(["en", "my"]),
  mode: z.enum(["disease", "pest", "disaster"]),
  farm: farmContextSchema,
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
    !((type === "image/jpeg" && jpeg) || (type === "image/png" && png) || (type === "image/webp" && webp))
  )
    throw new Error("Choose a valid JPG, PNG or WebP image.");
}
