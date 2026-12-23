import { marketRows, priceTrends, type MarketData } from "@/lib/data/markets";
import { agroFor, type AgroMet, localNotices, type Rivers } from "@/lib/data/official";
import { notices } from "@/lib/data/notices.server";
import { vegetationTrend, type Satellite } from "@/lib/data/satellite";
import { capitalDistricts, placeId } from "@/lib/data/places";
import { refreshWeather } from "@/lib/data/location-weather.server";
import { regionalOutlook, weatherWindow, type ForecastFile } from "@/lib/data/weather";
import fs from "node:fs";
import path from "node:path";
import { tool } from "ai";
import { z } from "zod";
import type { NationalPredictions } from "@/lib/data/types";
import type { ModelsFile } from "@/lib/engine-types";
import { defaultSeason, recommendCrops } from "@/lib/farmer/recommend";

/** Read a JSON asset from /public/data (server-side only). Returns null when absent. */
function readPublicJson<T>(rel: string): T | null {
  try {
    const fp = path.join(process.cwd(), "public", "data", rel);
    return JSON.parse(fs.readFileSync(fp, "utf8")) as T;
  } catch {
    return null;
  }
}

const REGION_NAMES: Record<string, string> = {
  ayeyarwady: "Ayeyarwady",
  bago: "Bago",
  chin: "Chin",
  kachin: "Kachin",
  kayah: "Kayah",
  kayin: "Kayin",
  magway: "Magway",
  mandalay: "Mandalay",
  mon: "Mon",
  rakhine: "Rakhine",
  sagaing: "Sagaing",
  shan: "Shan",
  tanintharyi: "Tanintharyi",
  yangon: "Yangon",
};

function findRegion(predictions: NationalPredictions, query: string) {
  const q = query.trim().toLowerCase();
  return (
    predictions.regions.find((r) => r.id === q) ??
    predictions.regions.find((r) => r.name.toLowerCase() === q) ??
    predictions.regions.find((r) => r.name_my === query.trim()) ??
    predictions.regions.find((r) => r.name.toLowerCase().includes(q) && q.length >= 3) ??
    null
  );
}

function regionSummary(predictions: NationalPredictions, regionId: string) {
  const r = predictions.regions.find((x) => x.id === regionId);
  if (!r) return null;
  const districts = predictions.districts.filter((d) => d.region_id === regionId);
  return {
    region: r.id,
    name: r.name,
    name_my: r.name_my,
    cropland_ha: r.cropland_ha,
    dominant_crops: r.dominant_crops,
    composite: r.composite,
    hazard: r.hazard,
    crop: r.crop,
    yield: r.yield,
    pest: r.pest,
    outlook: r.outlook,
    confidence_pct: r.confidence_pct,
    districts: districts.map((d) => ({
      name: d.name,
      composite: d.composite.score,
      top: d.composite.top,
      cci: d.crop.cci,
    })),
    evidence_id: `national-${r.id}`,
  };
}

const nationwideDatasetIds = new Set([
  "nasa-gibs-viirs", "geoboundaries-mmr", "sountkyi-earthnet",
  "open-meteo-national", "usgs-earthquake-catalog", "firms-viirs-fires",
  "sountkyi-national-params", "wfp-food-prices",
]);
const marketData = () => readPublicJson<MarketData>("farmer/prices.json");
const isCapital = (name: string) =>
  ["naypyitaw", "naypyidaw", "နေပြည်တော်"].includes(name.toLowerCase().replaceAll(" ", ""));
async function weatherFor(id: string) {
  return (
    (await refreshWeather(id).catch(() => null)) ??
    weatherWindow(readPublicJson<ForecastFile>("national/forecast.json")?.locations[id])
  );
}
async function rainFor(id: string) {
  const window = await weatherFor(id);
  return (
    window && {
      source: "Open-Meteo",
      from: window.time[0],
      through: window.time.at(-1),
      rain_mm: window.total,
    }
  );
}

/**
 * Builds the SountKyi data tools bound to one chat request. Every tool reads
 * the bundled national prediction layer or official and satellite records from /public/data and
 * returns figures with an evidence id the UI can render as a citation chip.
 */
export function buildChatTools() {
  const getPredictions = () => readPublicJson<NationalPredictions>("national/predictions.json");

  return {
    get_national_summary: tool({
      description:
        "Nationwide prediction summary for Myanmar: season production forecast, mean crop condition, districts on alert, hazard-class ranking, anchor date. Use for any country-wide question.",
      inputSchema: z.object({}),
      execute: async () => {
        const predictions = getPredictions();
        if (!predictions)
          return {
            status: "unavailable",
            reason: "The national prediction layer has not been generated yet.",
          };
        const topAlerts = predictions.national.alerts.slice(0, 8).map((a) => ({
          district: a.district,
          region: REGION_NAMES[a.region_id] ?? a.region_id,
          hazard: a.hazard,
          score: a.score,
          level: a.level,
        }));
        return {
          status: "ok",
          anchor_date: predictions.anchor_date,
          national: { ...predictions.national, regions_with_deep_dive: undefined },
          alerts: topAlerts,
          regions: predictions.regions.map((r) => ({
            id: r.id,
            name: r.name,
            composite: r.composite.score,
            cci: r.crop.cci,
          })),
          evidence_id: "national-prediction-layer",
        };
      },
    }),

    get_region_forecast: tool({
      description:
        "Full prediction for one of the 14 states/regions: hazard profile (flood, drought, cyclone, earthquake, wildfire, landslide), crop condition index, yield forecast, pest risk and 3-month outlook. Input is a region id (e.g. 'bago') or name (e.g. 'Magway' or 'မကွေး').",
      inputSchema: z.object({ region: z.string().describe("Region id or name, English or Burmese") }),
      execute: async ({ region }) => {
        const predictions = getPredictions();
        if (!predictions)
          return {
            status: "unavailable",
            reason: "The national prediction layer has not been generated yet.",
          };
        if (isCapital(region))
          return {
            status: "ok",
            region: "Nay Pyi Taw",
            anchor_date: predictions.anchor_date,
            districts: predictions.districts.filter((d) => capitalDistricts.has(d.id)),
            rainfall: await rainFor("naypyitaw"),
          };
        const r = findRegion(predictions, region);
        if (!r)
          return {
            status: "not-found",
            available: Object.values(REGION_NAMES),
            reason: `No region matched '${region}'.`,
          };
        const w = await weatherFor(r.id);
        return {
          status: "ok",
          ...regionSummary(predictions, r.id),
          anchor_date: predictions.anchor_date,
          outlook: regionalOutlook(r.outlook, w),
          rainfall: w && { from: w.time[0], through: w.time.at(-1), rain_mm: w.total },
        };
      },
    }),

    get_district_forecast: tool({
      description:
        "District-level predictions (74 districts): composite risk, hazard scores, crop condition, yield. Pass a district name (e.g. 'Taungoo') and optionally a region to disambiguate; or pass only a region to list its districts.",
      inputSchema: z.object({
        district: z.string().optional(),
        region: z.string().optional(),
      }),
      execute: async ({ district, region }) => {
        const predictions = getPredictions();
        if (!predictions)
          return {
            status: "unavailable",
            reason: "The national prediction layer has not been generated yet.",
          };
        if (!district && !region)
          return { status: "bad-request", reason: "Pass a district name or a region." };
        if (region && isCapital(region) && !district)
          return {
            status: "ok",
            region: "Nay Pyi Taw",
            districts: predictions.districts.filter((d) => capitalDistricts.has(d.id)),
          };
        if (region && !district) {
          const r = findRegion(predictions, region);
          if (!r) return { status: "not-found", reason: `No region matched '${region}'.` };
          const districts = predictions.districts.filter((d) => d.region_id === r.id);
          return {
            status: "ok",
            region: r.id,
            districts: districts.map((d) => ({ ...d })),
            evidence_id: `national-${r.id}`,
          };
        }
        const q = district!.trim().toLowerCase();
        const regionObj = region ? findRegion(predictions, region) : null;
        if (region && !regionObj && !isCapital(region)) return { status: "not-found" };
        const pool =
          region && isCapital(region)
            ? predictions.districts.filter((d) => capitalDistricts.has(d.id))
            : regionObj
              ? predictions.districts.filter((d) => d.region_id === regionObj.id)
              : predictions.districts;
        const d =
          pool.find((x) => x.id === q || x.name.toLowerCase() === q) ??
          (q.length >= 3 ? pool.find((x) => x.name.toLowerCase().includes(q)) : undefined) ??
          null;
        if (!d)
          return {
            status: "not-found",
            reason: `No district matched '${district}'.`,
            available: pool.map((x) => x.name).slice(0, 40),
          };
        const rp = predictions.regions.find((x) => x.id === d.region_id);
        const [rainfall, regional] = await Promise.all([rainFor(d.id), weatherFor(d.region_id)]);
        return {
          status: "ok",
          district: d,
          anchor_date: predictions.anchor_date,
          rainfall,
          region: rp
            ? {
                id: rp.id,
                name: rp.name,
                composite: rp.composite,
                crop: rp.crop,
                yield: rp.yield,
                pest: rp.pest,
                outlook: regionalOutlook(rp.outlook, regional),
              }
            : null,
          evidence_id: `national-${d.id}`,
        };
      },
    }),

    get_hazard_context: tool({
      description:
        "Recent significant earthquakes (USGS catalog) and historical cyclone corridors affecting Myanmar. Use for earthquake or cyclone questions.",
      inputSchema: z.object({}),
      execute: async () => {
        const ctx = readPublicJson<{
          earthquakes_recent: { mag: number; place: string; time_ms: number }[];
          earthquake_count_since_2000: number;
          cyclone_history: {
            name: string;
            date: string;
            region: string;
            category: number;
            impact: string;
          }[];
        }>("national/hazards.json");
        if (!ctx) return { status: "unavailable", reason: "Hazard context has not been generated yet." };
        return {
          status: "ok",
          earthquakes_recent: ctx.earthquakes_recent.slice(0, 6).map((q) => ({
            magnitude: q.mag,
            place: q.place,
            date: new Date(q.time_ms).toISOString().slice(0, 10),
          })),
          earthquake_count_since_2000: ctx.earthquake_count_since_2000,
          cyclone_history: ctx.cyclone_history,
          evidence_id: "usgs-catalog",
        };
      },
    }),

    get_observations: tool({
      description:
        "Satellite observations for a region or district, or all Myanmar. Paired flood and cropland change in hectares, and monthly cropland NDVI. Accepts region id or name, district id or exact name.",
      inputSchema: z.object({ region: z.string().optional(), district: z.string().optional() }),
      execute: async ({ region, district }) => {
        const data = getPredictions(),
          meta = readPublicJson<Satellite>("national/viirs/index.json");
        if (!data || !meta) return { status: "unavailable" };
        const area = region ? (isCapital(region) ? "naypyitaw" : findRegion(data, region)?.id) : "";
        if (region && !area) return { status: "not-found" };
        const ids = data.districts
          .filter(
            (d) =>
              (!area || placeId(d) === area) &&
              (!district || [d.name.toLowerCase(), d.id].includes(district.toLowerCase())),
          )
          .map((d) => d.id);
        if (!ids.length || (district && ids.length > 1)) return { status: "not-found" };
        const idx = ids.map((id) => meta.ids.indexOf(id));
        const water = Object.fromEntries(
          Object.entries(meta.water).map(([key, values]) => [
            key,
            Math.round(idx.reduce((s, j) => s + values[j], 0)),
          ]),
        );
        return {
          status: "ok",
          area,
          district,
          baseline: meta.dates[1],
          observation: meta.dates[0],
          paired_water: water.paired_ha ? water : null,
          cropland_ndvi: vegetationTrend(meta, ids),
          source: meta.layers,
          grid_degrees: 0.01,
          evidence_id: "NASA-GIBS",
        };
      },
    }),
    get_official_reports: tool({
      description:
        "Myanmar government publications, agriculture news, DMH bulletins and dated river station observations. Region mentions are ranked first. Station coverage is regional.",
      inputSchema: z.object({ region: z.string().optional(), language: z.enum(["my", "en"]).optional() }),
      execute: async ({ region, language }) => {
        const data = getPredictions(),
          rivers = readPublicJson<Rivers>("national/rivers.json"),
          agro = readPublicJson<AgroMet>("national/agromet.json");
        if (!data || !rivers) return { status: "unavailable" };
        const selected = region ? findRegion(data, region) : null;
        const area = region ? (isCapital(region) ? "naypyitaw" : selected?.id) : "";
        if (region && !area) return { status: "not-found" };
        return {
          status: "ok",
          area,
          agricultural_weather: agro && agroFor(agro, area ?? ""),
          stations_cm: rivers.stations.filter((s) => !area || s.region === area),
          observed_day: rivers.day,
          station_source: rivers.url,
          publications: localNotices(
            await notices(),
            area ?? "",
            area === "naypyitaw" ? "နေပြည်တော်" : (selected?.name_my ?? ""),
            language ?? "en",
          ).slice(0, 12),
          evidence_id: "DMH-MOI",
        };
      },
    }),
    get_model_card: tool({
      description:
        "EarthNet v1's shared neural checkpoint, nine task heads, domain guards, spatial-holdout fidelity metrics, measured inference speed and method limitations. Include national for task-specific domain formulas.",
      inputSchema: z.object({
        model: z.enum(["all", "earthnet", "national"]).optional(),
      }),
      execute: async ({ model = "all" }) => {
        const modelsFile = readPublicJson<ModelsFile>("models.json");
        if (!modelsFile) {
          return { status: "unavailable", reason: "The EarthNet model card has not been generated yet." };
        }
        const earthNet = modelsFile.earth_net;
        const out: Record<string, unknown> = {
          status: "ok",
          updated_at: modelsFile.updated_at,
          evidence_id: "sountkyi-earthnet-v1",
        };
        if (model === "all" || model === "earthnet") {
          out["earth_net_model"] = {
            id: earthNet.id,
            name: earthNet.name,
            version: earthNet.version,
            status: earthNet.status,
            framework: earthNet.framework,
            architecture: earthNet.architecture,
            params: earthNet.params,
            checkpoint_sha256: earthNet.checkpoint_sha256,
            trained_at: earthNet.trained_at,
            dataset: earthNet.dataset,
            input: earthNet.input,
            split: earthNet.split,
            test_metrics: earthNet.test_metrics,
            latest_snapshot: earthNet.latest_snapshot,
            benchmark: earthNet.benchmark,
            guard: earthNet.guard,
            limitations: earthNet.limitations,
          };
        }
        if (model === "all" || model === "national") out["national_suite"] = modelsFile.national ?? null;
        return out;
      },
    }),
    list_datasets: tool({
      description:
        "Full catalog of datasets bundled in SountKyi with provider, licence, resolution, acquisition/retrieval dates and data kind (observed vs derived). Optional query filters by id, name, provider or licence.",
      inputSchema: z.object({
        query: z.string().optional().describe("Optional filter substring"),
      }),
      execute: async ({ query }) => {
        const catalog = readPublicJson<{
          generated_at?: string;
          count?: number;
          notes?: string[];
          datasets?: {
            id: string;
            name: string;
            provider: string;
            license: string;
            resolution?: string | null;
            acquired_at?: string | null;
            retrieved_at?: string | null;
            data_kind?: string;
            coverage?: string;
            used_in?: string[];
            note?: string;
          }[];
        }>("datasets.json");
        if (!catalog || !Array.isArray(catalog.datasets)) {
          return {
            status: "unavailable",
            reason: "Dataset catalog (datasets.json) has not been generated yet.",
          };
        }
        const q = query?.trim().toLowerCase() ?? "";
        const rows = catalog.datasets
          .filter(
            (d) =>
              nationwideDatasetIds.has(d.id) &&
              (!q ||
              [d.id, d.name, d.provider, d.license, d.data_kind, d.coverage].some((v) =>
                v?.toLowerCase().includes(q),
              )),
          )
          .map((d) => ({
            id: d.id,
            name: d.name,
            provider: d.provider,
            license: d.license,
            resolution: d.resolution ?? null,
            acquired_at: d.acquired_at ?? null,
            retrieved_at: d.retrieved_at ?? null,
            data_kind: d.data_kind ?? "observed",
            coverage: d.coverage ?? null,
            used_in: d.used_in?.filter((used) => !used.startsWith("bago") && !used.startsWith("magway")) ?? [],
          }));
        return {
          status: rows.length ? "ok" : "not-found",
          generated_at: catalog.generated_at ?? null,
          count: rows.length,
          total_catalogued: nationwideDatasetIds.size,
          datasets: rows,
          notes: catalog.notes ?? [],
          evidence_id: "datasets",
        };
      },
    }),
    get_crop_prices: tool({
      description:
        "WFP retail market prices and outlook: pass a crop name (optional) and/or region (optional) to get the current MMK price, recent trend and outlook. Omit both for the full list.",
      inputSchema: z.object({
        crop: z.string().optional(),
        region: z.string().optional(),
      }),
      execute: async ({ crop, region }) => {
        const prices = marketData();
        if (!prices) return { status: "unavailable" };
        const q = crop?.trim().toLowerCase() ?? "";
        const area = region?.trim().toLowerCase();
        const predictions = getPredictions();
        const regionId = area && predictions ? findRegion(predictions, area)?.id : undefined;
        const filtered = marketRows(prices).filter(
          (row) =>
            (!q ||
              [row.id, row.crop, row.crop_my, ...row.match].some((v) =>
                v?.toLowerCase().replaceAll("-", " ").includes(q.replaceAll("-", " ")),
              )) &&
            (!area || row.region_id === regionId || row.region.toLowerCase() === area),
        );
        return {
          status: filtered.length ? "ok" : "not-found",
          meta: prices.meta,
          series: filtered.slice(0, 15),
          evidence_id: "wfp-food-prices",
        };
      },
    }),

    recommend_crops: tool({
      description:
        "What to plant now for a region or district: pass region (id or name), the farmer's water source, soil texture and previous crop. Returns ranked crops with sow/harvest windows, fit and reason codes.",
      inputSchema: z.object({
        region: z.string().describe("Region id or name"),
        water: z.enum(["rainfed", "irrigated", "not-sure"]).optional(),
        soil: z.enum(["sandy", "loam", "clay"]).optional(),
        previous_crop: z.string().optional(),
        district: z.string().optional(),
        season: z.enum(["monsoon", "summer", "post-monsoon"]).optional(),
        priorities: z.array(z.enum(["soil", "water", "uncertainty", "cost", "market"])).max(5).optional(),
        drainage: z.enum(["fast", "normal", "waterlogged", "unsure"]).optional(),
        labor_constraint: z.boolean().optional(),
        equipment_constraint: z.boolean().optional(),
        farmer_opinion: z.string().max(600).optional(),
      }),
      execute: async ({ region, water, soil, previous_crop, district, season, priorities, drainage, labor_constraint, equipment_constraint, farmer_opinion }) => {
        const predictions = getPredictions();
        if (!predictions) {
          return {
            status: "unavailable",
            reason: "The national prediction layer has not been generated yet.",
          };
        }
        const capital = isCapital(region);
        if (capital && !district)
          return {
            status: "district-required",
            available: predictions.districts.filter((d) => capitalDistricts.has(d.id)).map((d) => d.name),
          };
        const r = findRegion(predictions, capital ? "mandalay" : region);
        if (!r) return { status: "not-found", available: Object.values(REGION_NAMES) };
        const d = district
          ? predictions.districts.find(
              (item) =>
                item.region_id === r.id &&
                (!capital || capitalDistricts.has(item.id)) &&
                [item.id, item.name.toLowerCase()].includes(district.trim().toLowerCase()),
            )
          : undefined;
        if (district && !d) return { status: "not-found" };
        if ((season ?? defaultSeason()) === "summer" && water !== "irrigated")
          return { status: "water-required", season: "summer", recommendations: [] };
        const recommendations = recommendCrops({
          season,
          regionId: r.id,
          regionName: r.name,
          water: water ?? null,
          soil: soil ?? null,
          previousCrop: previous_crop ?? null,
          hazards: d?.hazard ?? Object.fromEntries(Object.entries(r.hazard).map(([id, value]) => [id, value.score])),
          priorities,
          drainage,
          laborConstraint: labor_constraint,
          equipmentConstraint: equipment_constraint,
          farmerOpinion: farmer_opinion,
          priceTrends: priceTrends(marketData(), r.id),
        });
        return {
          status: "ok",
          region: r.id,
          district: d?.name,
          anchor_date: predictions.anchor_date,
          season: season ?? defaultSeason(),
          recommendations: recommendations
            .filter((c) => c.fit !== "needs-irrigation")
            .map((rec) => ({
              crop: rec.name,
              crop_my: rec.nameMy,
              fit: rec.fit,
              score: rec.score,
              sow_window: rec.window?.sow ?? null,
              harvest_window: rec.window?.harvest ?? null,
              reasons: rec.reasons.map((x) => x.kind),
            })),
          evidence_id: "crop-calendar",
        };
      },
    }),
  };
}
