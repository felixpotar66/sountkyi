import type { Boundary } from "../types";

/**
 * Illustrative sample fields inside the Magway ADM1 coverage polygon.
 *
 * These are NOT surveyed parcels and NOT real farmers' land. They exist only
 * so a visitor arriving from the 3D atlas can pick a field without drawing
 * one. All geometry is validated with `recognizeField()` before it is saved,
 * and every field is clearly labelled as a sample in the UI.
 */
export interface SampleField {
  id: string;
  name: { en: string; my: string };
  note: { en: string; my: string };
  boundary: Boundary;
}

/** Convex six-vertex plot around a lon/lat centre (degrees). */
function plot(center: [number, number], width: number, height: number): Boundary {
  const [cx, cy] = center;
  const w = width / 2;
  const h = height / 2;
  return [
    [cx - w, cy - h / 1.5],
    [cx, cy - h],
    [cx + w, cy - h / 1.5],
    [cx + w, cy + h / 1.5],
    [cx, cy + h],
    [cx - w, cy + h / 1.5],
  ];
}

export const MAGWAY_SAMPLE_FIELDS: SampleField[] = [
  {
    id: "sample-township",
    name: { en: "Township sample", my: "မြို့နယ် နမူနာကွက်" },
    note: { en: "Near Magway Township", my: "မကွေးမြို့နယ်အနီး" },
    boundary: plot([95.0248, 20.0948], 0.0016, 0.0013),
  },
  {
    id: "sample-north",
    name: { en: "Northern plot", my: "မြောက်ပိုင်းကွက်" },
    note: { en: "North of the township", my: "မြို့နယ် မြောက်ဘက်" },
    boundary: plot([95.0312, 20.1021], 0.0015, 0.0012),
  },
  {
    id: "sample-west",
    name: { en: "Western plot", my: "အနောက်ပိုင်းကွက်" },
    note: { en: "West of the township", my: "မြို့နယ် အနောက်ဘက်" },
    boundary: plot([95.0163, 20.0889], 0.0017, 0.0011),
  },
  {
    id: "sample-east",
    name: { en: "Eastern plot", my: "အရှေ့ပိုင်းကွက်" },
    note: { en: "East of the township", my: "မြို့နယ် အရှေ့ဘက်" },
    boundary: plot([95.0431, 20.1107], 0.0014, 0.0013),
  },
];
