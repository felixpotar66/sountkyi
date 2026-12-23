import fs from "node:fs";
import path from "node:path";
import type { FeatureCollection, MultiPolygon, Polygon } from "geojson";
import type { NationalPredictions } from "@/lib/data/types";
import type { Satellite } from "@/lib/data/satellite";
import { vegetationTrend } from "@/lib/data/satellite";
import { pointInPolygonFeature } from "@/lib/geo";

export function readPublicData<T>(relative: string): T | null {
  try {
    return JSON.parse(fs.readFileSync(path.join(process.cwd(), "public", "data", relative), "utf8")) as T;
  } catch {
    return null;
  }
}

export function areaEvidence(predictions: NationalPredictions, regionId?: string, districtId?: string) {
  const region = predictions.regions.find((row) => row.id === regionId);
  const district = predictions.districts.find((row) => row.id === districtId && (!region || row.region_id === region.id));
  if ((regionId && !region) || (districtId && !district)) return null;
  const rows = predictions.districts.filter((row) => district ? row.id === district.id : !region || row.region_id === region.id);
  const average = (read: (row: NationalPredictions["districts"][number]) => number) => rows.reduce((sum, row) => sum + read(row), 0) / (rows.length || 1);
  const hazards = Object.fromEntries(predictions.hazards.map((hazard) => [hazard.id, district ? district.hazard[hazard.id] : region ? region.hazard[hazard.id].score : Number(average((row) => row.hazard[hazard.id]).toFixed(1))]));
  const place = district ? `${district.name}, ${predictions.regions.find((row) => row.id === district.region_id)?.name}` : region?.name ?? "Myanmar";
  return {
    place,
    region,
    district,
    rows,
    summary: {
      scope: district ? "district" : region ? "region" : "national",
      districts: rows.length,
      cropConditionIndex: district ? district.crop.cci : region ? region.crop.cci : predictions.national.mean_cci,
      cropAnomaly: district ? district.crop.anomaly : region ? region.crop.anomaly : Number((predictions.regions.reduce((sum, row) => sum + row.crop.anomaly, 0) / (predictions.regions.length || 1)).toFixed(3)),
      pestRisk: district ? district.pest : region ? region.pest.score : Number(average((row) => row.pest).toFixed(1)),
      productionTonnes: district ? district.yield.production_t : region ? region.yield.production_t : predictions.national.production_forecast_t,
      yieldTonnesPerHectare: district ? district.yield.t_per_ha : region ? region.yield.t_per_ha : Number((predictions.regions.reduce((sum, row) => sum + row.yield.t_per_ha, 0) / (predictions.regions.length || 1)).toFixed(2)),
      croplandHectares: district ? district.cropland_ha : region ? region.cropland_ha : predictions.regions.reduce((sum, row) => sum + row.cropland_ha, 0),
      rain90mm: region?.crop.rain90_mm ?? null,
      meanTemperatureC: region?.crop.tmean30_c ?? null,
    },
    hazards,
    leadingDistricts: [...rows].sort((a, b) => b.composite.score - a.composite.score).slice(0, 5),
    alertDistricts: predictions.national.alerts.filter((row) => rows.some((districtRow) => districtRow.id === row.district_id)).slice(0, 8),
  };
}

export function pointDistrict(lon: number, lat: number) {
  const shapes = readPublicData<FeatureCollection<Polygon | MultiPolygon, { id: string; name: string }>>("national/myanmar-districts.geojson");
  return shapes?.features.find((feature) => pointInPolygonFeature(lon, lat, feature.geometry))?.properties;
}

export function satelliteEvidence(ids: string[]) {
  const satellite = readPublicData<Satellite>("national/viirs/index.json");
  if (!satellite) return null;
  const trend = vegetationTrend(satellite, ids).reverse().filter((row) => row.ndvi !== null);
  return {
    layer: satellite.layers.ndvi,
    source: "NASA GIBS · VIIRS NOAA-20 monthly NDVI",
    months: trend,
    latest: trend.at(-1) ?? null,
    yearChange: trend.length >= 13 && trend.at(-1) && trend.at(-13) ? Number((trend.at(-1)!.ndvi! - trend.at(-13)!.ndvi!).toFixed(3)) : null,
  };
}
