import type { FeatureCollection, MultiPolygon, Polygon } from "geojson";
import type { DistrictPrediction } from "./types";
import { pointInPolygonFeature, pointInRing } from "../geo";

export type DistrictShapes = FeatureCollection<
  Polygon | MultiPolygon,
  { id: string; name: string; label: [number, number] }
>;
export const atlasIds: Record<string, string> = {
  "MM-01": "sagaing",
  "MM-02": "bago",
  "MM-03": "magway",
  "MM-04": "mandalay",
  "MM-05": "tanintharyi",
  "MM-06": "yangon",
  "MM-07": "ayeyarwady",
  "MM-11": "kachin",
  "MM-12": "kayah",
  "MM-13": "kayin",
  "MM-14": "chin",
  "MM-15": "mon",
  "MM-16": "rakhine",
  "MM-17": "shan",
  "MM-18": "naypyitaw",
};
export const capitalDistricts = new Set(["det-khi-na-37", "oke-ta-ra-38"]);
export function placeId(d: Pick<DistrictPrediction, "id" | "region_id">) {
  return capitalDistricts.has(d.id) ? "naypyitaw" : d.region_id;
}
export function atlasCode(d: Pick<DistrictPrediction, "id" | "region_id">) {
  return Object.keys(atlasIds).find((code) => atlasIds[code] === placeId(d)) ?? "";
}

type Point = [number, number];
function side([x, y]: Point, [u, v]: Point, [a, b]: Point) {
  return (u - x) * (b - y) - (v - y) * (a - x);
}
// Check edge crossings as well as corner containment for long, narrow fields.
export function fieldDistricts(shapes: DistrictShapes, boundary: Point[]) {
  if (boundary.length < 3) return [];
  const xs = boundary.map((p) => p[0]),
    ys = boundary.map((p) => p[1]);
  const left = Math.min(...xs),
    right = Math.max(...xs),
    bottom = Math.min(...ys),
    top = Math.max(...ys);
  return shapes.features
    .filter(({ geometry: g }) => {
      const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
      if (pointInPolygonFeature(boundary[0][0], boundary[0][1], g)) return true;
      return polys.some((poly) =>
        poly.some((ring) => {
          for (let j = 1; j < ring.length; j++) {
            const a = ring[j - 1] as Point,
              b = ring[j] as Point;
            if (
              Math.max(a[0], b[0]) < left ||
              Math.min(a[0], b[0]) > right ||
              Math.max(a[1], b[1]) < bottom ||
              Math.min(a[1], b[1]) > top
            )
              continue;
            if (pointInRing(a[0], a[1], boundary)) return true;
            for (let i = 0; i < boundary.length; i++) {
              const c = boundary[i],
                d = boundary[(i + 1) % boundary.length];
              if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return true;
            }
          }
          return false;
        }),
      );
    })
    .map((f) => f.properties.id);
}
