import { imageBytes, MAX_INLINE_IMAGE_BYTES } from "./validation";

// Pure client-side photo pipeline: no React, no page state. A picked plant
// photo is downscaled and re-encoded before it becomes an inline data URL so
// the chat payload stays within the request budget.

const PHOTO_MAX_DIMENSION = 1280;

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read photo."));
    };
    img.src = url;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  type: string,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/**
 * Downscale and re-encode a plant photo to a max 1280px JPEG/WebP before it is
 * turned into a data URL, so the inline payload stays within the request budget.
 * Quality/dimensions are stepped down until the encoded bytes fit ~1 MB.
 */
export async function preparePhoto(file: File): Promise<File> {
  const img = await loadImage(file);
  const canvas = document.createElement("canvas");
  const draw = (maxDim: number) => {
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Could not process photo.");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  };

  let blob: Blob | null = null;
  const attempts = [
    [PHOTO_MAX_DIMENSION, 0.82],
    [PHOTO_MAX_DIMENSION, 0.7],
    [1024, 0.65],
    [800, 0.6],
  ] as const;
  for (const [maxDim, quality] of attempts) {
    draw(maxDim);
    const webp = await canvasToBlob(canvas, "image/webp", quality);
    blob =
      webp && webp.type === "image/webp" ? webp : await canvasToBlob(canvas, "image/jpeg", quality);
    if (blob && blob.size <= MAX_INLINE_IMAGE_BYTES) break;
  }
  if (!blob) throw new Error("Could not process photo.");
  imageBytes(new Uint8Array(await blob.arrayBuffer()), blob.type);
  const base = file.name.replace(/\.[^.]+$/, "");
  const ext = blob.type === "image/webp" ? ".webp" : ".jpg";
  return new File([blob], `${base}${ext}`, { type: blob.type });
}
