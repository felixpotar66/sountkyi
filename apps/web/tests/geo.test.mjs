import test from "node:test";
import assert from "node:assert/strict";
import { dedupePoints, haversineKm, lineLengthKm, polygonAreaKm2 } from "../lib/geo.ts";
import { clamp, fmtInt, fmtNum, fmtSigned } from "../lib/utils.ts";

test("haversine: identical points are 0 km", () => {
  assert.equal(haversineKm([96.4341, 18.9429], [96.4341, 18.9429]), 0);
});

test("haversine: one degree of latitude is ~111.2 km", () => {
  const d = haversineKm([96.0, 18.0], [96.0, 19.0]);
  assert.ok(Math.abs(d - 111.19) < 0.3, `got ${d}`);
});

test("lineLengthKm sums segments and ignores single-point lines", () => {
  assert.equal(lineLengthKm([[96, 18]]), 0);
  const a = haversineKm([96.0, 18.0], [96.5, 18.0]);
  const b = haversineKm([96.5, 18.0], [96.5, 18.5]);
  const total = lineLengthKm([[96.0, 18.0], [96.5, 18.0], [96.5, 18.5]]);
  assert.ok(Math.abs(total - (a + b)) < 1e-9);
});

test("polygonAreaKm2: 0.1° square on the equator ≈ 123.6 km²", () => {
  const area = polygonAreaKm2([[0, 0], [0.1, 0], [0.1, 0.1], [0, 0.1]]);
  assert.ok(Math.abs(area - 123.64) < 0.6, `got ${area}`);
});

test("polygonAreaKm2: 0.5° square at 19°N ≈ 2922 km² (cos-latitude scaling)", () => {
  const lat = 19;
  const area = polygonAreaKm2([[96, lat - 0.25], [96.5, lat - 0.25], [96.5, lat + 0.25], [96, lat + 0.25]]);
  const expected = (0.5 * 111.195) * (0.5 * 111.195 * Math.cos((lat * Math.PI) / 180));
  assert.ok(Math.abs(area - expected) / expected < 0.01, `got ${area}, expected ~${expected}`);
});

test("polygonAreaKm2: fewer than 3 points → 0 and orientation-independent", () => {
  assert.equal(polygonAreaKm2([]), 0);
  assert.equal(polygonAreaKm2([[96, 18], [96.2, 18.2]]), 0);
  const cw = polygonAreaKm2([[96, 18], [96, 18.4], [96.5, 18.4], [96.5, 18]]);
  const ccw = polygonAreaKm2([[96, 18], [96.5, 18], [96.5, 18.4], [96, 18.4]]);
  assert.ok(Math.abs(cw - ccw) < 1e-6 && cw > 0);
});

test("dedupePoints removes the duplicated vertex created by a finishing double-click", () => {
  const pts = [[96.0, 18.0], [96.2, 18.0], [96.2, 18.0], [96.2, 18.3]];
  const out = dedupePoints(pts);
  assert.equal(out.length, 3);
});

test("formatting helpers", () => {
  assert.equal(fmtInt(14444.1), "14,444");
  assert.equal(fmtNum(0.5332, 2), "0.53");
  assert.equal(fmtSigned(0.0243, 2), "+0.02");
  assert.equal(fmtSigned(-0.2, 2), "−0.20");
  assert.equal(clamp(5, 0, 3), 3);
});
