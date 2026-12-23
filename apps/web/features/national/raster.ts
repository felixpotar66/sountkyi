import { sampleArea, waterChange, type Satellite, type Product } from "@/lib/data/satellite";
const width = 1000,
  height = 2000;
const PIXEL_CACHE_LIMIT = 12;
const DIFF_CACHE_LIMIT = 8;

const pixelCache = new Map<string, Uint8ClampedArray>();
type CompareResult = {
  images: HTMLCanvasElement[];
  totals: {
    area: number;
    valid: number;
    crop: number;
    pairedCrop: number;
    new: number;
    persistent: number;
    receded: number;
    cropNew: number;
    flagged: number;
    pre: number;
    post: number;
    decline: number;
    gain: number;
    preCrop: number;
    postCrop: number;
  };
  left: number;
  top: number;
  bounds: number[];
};
const diffCache = new Map<string, CompareResult>();

function setBounded<K, V>(map: Map<K, V>, key: K, value: V, limit: number) {
  if (map.has(key)) map.delete(key);
  map.set(key, value);
  while (map.size > limit) {
    const oldest = map.keys().next().value;
    if (oldest === undefined) break;
    map.delete(oldest);
  }
}

async function pixels(path: string, signal: AbortSignal) {
  const cached = pixelCache.get(path);
  if (cached) {
    setBounded(pixelCache, path, cached, PIXEL_CACHE_LIMIT);
    return cached;
  }
  const response = await fetch(path, { signal });
  if (!response.ok) throw Error("Missing scene");
  const bitmap = await createImageBitmap(await response.blob(), { colorSpaceConversion: "none" });
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  if (bitmap.width !== width || bitmap.height !== height) throw Error("Invalid raster");
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  const data = ctx.getImageData(0, 0, width, height).data;
  if (!data.some((x) => x)) throw Error("Empty scene");
  setBounded(pixelCache, path, data, PIXEL_CACHE_LIMIT);
  return data;
}
export const root = "/data/national/viirs/";
function rgb(d: Uint8ClampedArray, i: number) {
  return d[i] * 65536 + d[i + 1] * 256 + d[i + 2];
}
export function available(meta: Satellite, kind: Product) {
  return kind === "flood" ? meta.dates : [0, 2, 8, 12, 14, 20, 24, 26, 32].map((i) => meta.months[i]);
}
export async function compare(
  meta: Satellite,
  ids: string[],
  kind: Product,
  first: string,
  last: string,
  signal: AbortSignal,
  clip?: [number, number, number, number],
): Promise<CompareResult> {
  const cacheKey = [ids.slice().sort().join(","), kind, first, last, clip ? clip.join(",") : ""].join("|");
  const cachedDiff = diffCache.get(cacheKey);
  if (cachedDiff) {
    setBounded(diffCache, cacheKey, cachedDiff, DIFF_CACHE_LIMIT);
    return cachedDiff;
  }
  const flood = kind === "flood";
  const image = (date: string) =>
    pixels(
      available(meta, kind).includes(date)
        ? root + kind + "-" + date + ".png"
        : "/api/nasa/viirs?kind=" + kind + "&day=" + date,
      signal,
    );
  const [mask, cover, a, b] = await Promise.all([
    pixels(root + "mask.png", signal),
    pixels(root + "cover-" + meta.cover + ".png", signal),
    image(first),
    image(last),
  ]);
  signal.throwIfAborted();
  const selected = Uint8Array.from(meta.ids, (id) => Number(!!id && ids.includes(id)));
  const legend = new Map(
    Object.entries(meta[kind]).map(([color, value]) => {
      const [r, g, b] = color.split(",").map(Number);
      return [r * 65536 + g * 256 + b, value] as const;
    }),
  );
  const frames = [new ImageData(width, height), new ImageData(width, height), new ImageData(width, height)];
  const totals = {
    area: 0,
    valid: 0,
    crop: 0,
    pairedCrop: 0,
    new: 0,
    persistent: 0,
    receded: 0,
    cropNew: 0,
    flagged: 0,
    pre: 0,
    post: 0,
    decline: 0,
    gain: 0,
    preCrop: 0,
    postCrop: 0,
  };
  let left = width,
    right = 0,
    top = height,
    bottom = 0;
  const colors = { new: 0xff7964, persistent: 0x42b3e3, receded: 0xffc763, land: 0x284651, gap: 0x424b58 };
  for (let y = 0; y < height; y++) {
    const ha = sampleArea(y);
    for (let x = 0; x < width; x++) {
      const i = 4 * (y * width + x);
      if (!selected[mask[i]] || (clip && (x < clip[0] || y < clip[1] || x > clip[2] || y > clip[3])))
        continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
      const crop = rgb(cover, i) === 0xfaef73;
      const v = (d: Uint8ClampedArray) => (d[i + 3] ? legend.get(rgb(d, i)) : flood ? 0 : undefined);
      const p = v(a),
        q = v(b);
      totals.area += ha;
      if (crop) totals.crop += ha;
      let change = colors.gap;
      if (p !== undefined && q !== undefined && p !== 255 && q !== 255) {
        totals.valid += ha;
        if (crop) totals.pairedCrop += ha;
        if (flood) {
          const state = waterChange(p, q);
          change = colors[state];
          if (state === "new") {
            totals.new += ha;
            if (crop) totals.cropNew += ha;
          }
          if (state === "persistent") totals.persistent += ha;
          if (state === "receded") totals.receded += ha;
          if (q === 3 || q === 2) totals.flagged += ha;
          if (p) totals.pre += ha;
          if (q) totals.post += ha;
        } else {
          const delta = q - p;
          change = delta < -0.1 ? 0xed8765 : delta > 0.1 ? 0x42dca4 : 0x527074;
          totals.pre += ha * p;
          totals.post += ha * q;
          if (crop) {
            totals.preCrop += ha * p;
            totals.postCrop += ha * q;
            if (delta < -0.1) totals.decline += ha;
            if (delta > 0.1) totals.gain += ha;
          }
        }
      }
      for (let j = 0; j < 3; j++) {
        const d = frames[j].data,
          src = j === 0 ? a : b;
        const color = j === 2 ? change : src[i + 3] ? rgb(src, i) : flood ? colors.land : colors.gap;
        d[i] = color >> 16;
        d[i + 1] = (color >> 8) & 255;
        d[i + 2] = color & 255;
        d[i + 3] = 255;
      }
    }
    if (y % 250 === 249) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
      signal.throwIfAborted();
    }
  }
  if (right <= left) throw Error("No district");
  const images = frames.map((f) => {
    const c = document.createElement("canvas");
    c.width = right - left + 1;
    c.height = bottom - top + 1;
    c.getContext("2d")!.putImageData(f, -left, -top);
    return c;
  });
  const bounds = [92 + left * 0.01, 29 - (bottom + 1) * 0.01, 92 + (right + 1) * 0.01, 29 - top * 0.01].map(
    (n) => Number(n.toFixed(2)),
  );
  const out: CompareResult = { images, totals, left, top, bounds };
  setBounded(diffCache, cacheKey, out, DIFF_CACHE_LIMIT);
  return out;
}
