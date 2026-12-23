/** Small geodesic helpers used by the AOI / measurement tools (no external GIS dependencies). */

export type LngLat = [number, number];

/** PNPOLY ray casting: is (lon, lat) inside a lon/lat ring? */
export function pointInRing(lon: number, lat: number, ring: LngLat[]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Point-in-feature for GeoJSON Polygon / MultiPolygon coordinates (rings[0] outer, rest holes). */
export function pointInPolygonFeature(lon: number, lat: number, geometry: { type: string; coordinates: unknown }): boolean {
  const polys: LngLat[][][] =
    geometry.type === "Polygon"
      ? [geometry.coordinates as LngLat[][]]
      : geometry.type === "MultiPolygon"
        ? (geometry.coordinates as LngLat[][][])
        : [];
  for (const rings of polys) {
    if (!rings.length) continue;
    if (pointInRing(lon, lat, rings[0]) && !rings.slice(1).some((h) => pointInRing(lon, lat, h))) return true;
  }
  return false;
}

const R_EARTH_KM = 6371.0088;

export function haversineKm(a: LngLat, b: LngLat): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b[1] - a[1]);
  const dLon = toRad(b[0] - a[0]);
  const la1 = toRad(a[1]);
  const la2 = toRad(b[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dLon / 2) ** 2;
  return 2 * R_EARTH_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function lineLengthKm(points: LngLat[]): number {
  let total = 0;
  for (let i = 1; i < points.length; i++) total += haversineKm(points[i - 1], points[i]);
  return total;
}

/**
 * Area of a lon/lat polygon using a local equirectangular projection centred on the polygon.
 * Accurate to well under 0.5 % for AOIs up to a few hundred kilometres — adequate for the demo AOI tool.
 */
export function polygonAreaKm2(points: LngLat[]): number {
  if (points.length < 3) return 0;
  const lat0 = (points.reduce((s, p) => s + p[1], 0) / points.length) * (Math.PI / 180);
  const kx = Math.cos(lat0);
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const [lon1, lat1] = points[i];
    const [lon2, lat2] = points[(i + 1) % points.length];
    const x1 = (lon1 * Math.PI) / 180 * kx * R_EARTH_KM;
    const y1 = (lat1 * Math.PI) / 180 * R_EARTH_KM;
    const x2 = (lon2 * Math.PI) / 180 * kx * R_EARTH_KM;
    const y2 = (lat2 * Math.PI) / 180 * R_EARTH_KM;
    sum += x1 * y2 - x2 * y1;
  }
  return Math.abs(sum) / 2;
}

/** Remove consecutive duplicate points (e.g. produced by the double-click that finishes drawing). */
export function dedupePoints(points: LngLat[], minDistKm = 0.02): LngLat[] {
  const out: LngLat[] = [];
  for (const p of points) {
    if (!out.length || haversineKm(out[out.length - 1], p) >= minDistKm) out.push(p);
  }
  return out;
}
