import area from "@turf/area";
import centroid from "@turf/centroid";
import kinks from "@turf/kinks";
import { polygon } from "@turf/helpers";
import type { Feature, Polygon } from "geojson";
import type { Boundary, LatLon } from "../types";

export const SQUARE_METERS_PER_ACRE = 4046.8564224;
export const MIN_FIELD_ACRES = 0.1;
export const MAX_FIELD_ACRES = 5000;
/** Boundaries beyond this many corners add storage weight and tap noise, not precision. */
export const MAX_BOUNDARY_POINTS = 100;

export const MYANMAR_CENTER: LatLon = { lat: 19.5, lon: 96 };

export type GeoError =
  | "invalid-coordinates"
  | "few-points"
  | "too-many-points"
  | "duplicate-points"
  | "self-intersection"
  | "zero-area"
  | "too-small"
  | "too-large";

export interface BoundaryValidation {
  valid: boolean;
  errors: GeoError[];
  boundary: Boundary;
  areaAcres: number;
  centroid: LatLon;
  vertexCount: number;
  distinctVertexCount: number;
}


export function closeRing(boundary: Boundary): Boundary {
  if (boundary.length === 0) return [];
  const first = boundary[0];
  const last = boundary[boundary.length - 1];
  if (!first || !last) return [];
  const [firstLon, firstLat] = first;
  const [lastLon, lastLat] = last;
  if (firstLon === lastLon && firstLat === lastLat) return [...boundary];
  return [...boundary, [firstLon, firstLat]];
}

export function boundaryToPolygon(boundary: Boundary): Feature<Polygon> {
  return polygon([closeRing(boundary)]);
}

export function calculateAreaSqMeters(boundary: Boundary): number {
  if (boundary.length < 3) return 0;
  return area(boundaryToPolygon(boundary));
}

export function squareMetersToAcres(sqMeters: number): number {
  return sqMeters / SQUARE_METERS_PER_ACRE;
}

export function calculateAreaAcres(boundary: Boundary): number {
  return squareMetersToAcres(calculateAreaSqMeters(boundary));
}

export function calculateCentroid(boundary: Boundary): LatLon {
  if (boundary.length === 0) return { ...MYANMAR_CENTER };
  if (boundary.length < 3) {
    const lon = boundary.reduce((sum, p) => sum + p[0], 0) / boundary.length;
    const lat = boundary.reduce((sum, p) => sum + p[1], 0) / boundary.length;
    return { lat, lon };
  }
  const center = centroid(boundaryToPolygon(boundary));
  const [lon = MYANMAR_CENTER.lon, lat = MYANMAR_CENTER.lat] = center.geometry.coordinates;
  return { lat, lon };
}

export function hasSelfIntersection(boundary: Boundary): boolean {
  if (boundary.length < 4) return false;
  return kinks(boundaryToPolygon(boundary)).features.length > 0;
}


export function recognizeField(boundary: Boundary): BoundaryValidation {
  const vertexCount = boundary.length;
  const distinct = new Set(boundary.map(([lon, lat]) => `${lon.toFixed(7)},${lat.toFixed(7)}`));
  const distinctVertexCount = distinct.size;
  const errors: GeoError[] = [];

  if (
    boundary.some(
      ([lon, lat]) =>
        !Number.isFinite(lon) || !Number.isFinite(lat) || Math.abs(lat) > 90 || Math.abs(lon) > 180,
    )
  ) {
    errors.push("invalid-coordinates");
  }
  if (distinctVertexCount < 3) errors.push("few-points");
  if (vertexCount > MAX_BOUNDARY_POINTS) errors.push("too-many-points");
  if (distinctVertexCount !== vertexCount) errors.push("duplicate-points");

  const areaSqMeters = calculateAreaSqMeters(boundary);
  const areaAcres = squareMetersToAcres(areaSqMeters);

  if (distinctVertexCount >= 3 && areaSqMeters <= 0.01) errors.push("zero-area");
  if (areaSqMeters > 0.01 && areaAcres < MIN_FIELD_ACRES) errors.push("too-small");
  if (areaAcres > MAX_FIELD_ACRES) errors.push("too-large");
  if (
    distinctVertexCount >= 4 &&
    !errors.includes("invalid-coordinates") &&
    hasSelfIntersection(boundary)
  ) {
    errors.push("self-intersection");
  }

  const centroid = calculateCentroid(boundary);

  return {
    valid: errors.length === 0,
    errors,
    boundary,
    areaAcres,
    centroid,
    vertexCount,
    distinctVertexCount,
  };
}

export function formatBoundaryForStorage(boundary: Boundary): Boundary {
  return boundary.map(([lon, lat]) => [Number(lon.toFixed(7)), Number(lat.toFixed(7))]);
}

export interface LocalFieldShape {
  /** Local [x, z] coordinates in a roughly 8-unit-wide scene. */
  points: [number, number][];
  width: number;
  depth: number;
  scale: number;
  centroid: LatLon;
}

/** A normalized, non-surveyed diorama shape derived from the drawn field polygon. */
export function fieldLocalShape(boundary: Boundary): LocalFieldShape {
  const center = calculateCentroid(boundary);
  const cosLat = Math.cos((center.lat * Math.PI) / 180);
  const raw = boundary.map(([lon, lat]) => {
    const x = (lon - center.lon) * 111_320 * cosLat;
    const north = (lat - center.lat) * 110_574;
    return [x, -north] as [number, number];
  });

  const xs = raw.map((p) => p[0]);
  const zs = raw.map((p) => p[1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minZ = Math.min(...zs);
  const maxZ = Math.max(...zs);
  const widthMeters = Math.max(1, maxX - minX);
  const depthMeters = Math.max(1, maxZ - minZ);
  const span = Math.max(widthMeters, depthMeters);
  const scale = 8 / span;

  const points = raw.map(([x, z]) => [
    (x - (minX + maxX) / 2) * scale,
    (z - (minZ + maxZ) / 2) * scale,
  ]) as [number, number][];

  return {
    points,
    width: widthMeters * scale,
    depth: depthMeters * scale,
    scale,
    centroid: center,
  };
}

export function pointInPolygon2D(x: number, z: number, points: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const a = points[i];
    const b = points[j];
    if (!a || !b) continue;
    const [xi, zi] = a;
    const [xj, zj] = b;
    const intersects = zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi;
    if (intersects) inside = !inside;
  }
  return inside;
}
