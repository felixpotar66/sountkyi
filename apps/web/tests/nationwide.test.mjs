import { test } from "node:test";
import { strict as assert } from "node:assert";
import { registerHooks } from "node:module";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";

const base = new URL("../", import.meta.url);
const json = (path) => JSON.parse(readFileSync(new URL(path, base), "utf8"));
const data = (name) => json("public/data/national/" + name);

// Resolve the web app's TS aliases for Node's native type stripping.
registerHooks({
  resolve(spec, context, next) {
    if (
      (spec.startsWith("@/") || spec.startsWith(".")) &&
      !spec.includes("node_modules") &&
      !context.parentURL?.includes("node_modules") &&
      !/\.(ts|js|mjs|json)$/.test(spec)
    ) {
      const url = spec.startsWith("@/")
        ? new URL(spec.slice(2) + ".ts", base)
        : new URL(spec + ".ts", context.parentURL);
      return { url: url.href, shortCircuit: true };
    }
    return next(spec, context);
  },
});
const { fieldDistricts, atlasCode, atlasIds, capitalDistricts } = await import("../lib/data/places.ts");
const { weatherWindow, regionalOutlook } = await import("../lib/data/weather.ts");
const { marketRows, priceTrends } = await import("../lib/data/markets.ts");
const { buildRotationSet } = await import("../features/farming/lib/rotation.ts");
const { evidenceFor } = await import("../features/farming/lib/planning.ts");
const { buildChatTools } = await import("../features/chat/server/data-tools.ts");
const { EARTHNET, EARTHNET_TASKS, benchmarkEarthNet, runEarthNet } = await import("../lib/ai/earthnet.ts");
const models = json("public/data/models.json"), earthnetMetrics = json("../../ml/evaluation/earthnet_metrics.json");
const predictions = data("predictions.json"),
  forecast = data("forecast.json"),
  shapes = data("myanmar-districts.geojson");
const prices = json("public/data/farmer/prices.json"),
  calendars = json("lib/data/calendars.json");

test("one EarthNet checkpoint supplies nine guarded outputs for all 88 locations", () => {
  assert.equal(predictions.regions.length, 14);
  assert.equal(predictions.districts.length, 74);
  assert.equal(predictions.model.id, "sountkyi-earthnet-v1");
  assert.equal(predictions.model.id, models.earth_net.id);
  assert.equal(EARTHNET.model.id, predictions.model.id);
  assert.equal(EARTHNET_TASKS.length, 9);
  assert.equal(new Set(EARTHNET_TASKS).size, 9);
  assert.equal(EARTHNET.model.params, 4969);
  assert.equal(EARTHNET.layers.length, 3);
  const rawTraceErrors = [];
  const checksum = createHash("sha256").update(readFileSync(new URL("public/data/earthnet.json", base))).digest("hex");
  assert.equal(checksum, predictions.model.checkpoint_sha256);
  assert.equal(checksum, models.earth_net.checkpoint_sha256);
  assert.equal(checksum, earthnetMetrics.checkpoint_sha256);
  assert.equal(models.earth_net.test_metrics.score_mae, earthnetMetrics.test.score_mae);
  assert.deepEqual(models.earth_net.split.test_regions, ["chin", "mandalay", "rakhine"]);
  for (const row of [...predictions.regions, ...predictions.districts]) {
    assert.equal(Object.keys(row.model_input).length, 21, row.id);
    assert.ok(EARTHNET.feature_names.every((key) => Number.isFinite(row.model_input[key])), row.id);
    assert.equal(row.model_trace.id, predictions.model.id, row.id);
    assert.equal(row.model_trace.source, "earthnet+domain-guard", row.id);
    const inference = runEarthNet(row.model_input);
    const published = row.region_id ? {
      ...row.hazard,
      cci: row.crop.cci,
      pest: row.pest,
      yield_t_ha: row.yield.t_per_ha,
    } : {
      ...Object.fromEntries(Object.entries(row.hazard).map(([key, value]) => [key, value.score])),
      cci: row.crop.cci,
      pest: row.pest.score,
      yield_t_ha: row.yield.t_per_ha,
    };
    assert.deepEqual(inference.activations.map((values) => values.length), [21, 64, 48, 9], row.id);
    for (const task of EARTHNET_TASKS) {
      assert.ok(Number.isFinite(inference.scores[task]), `${row.id} ${task}`);
      assert.ok(Math.abs(inference.scores[task] - inference.reference[task]) <= EARTHNET.guard.tolerance[task] + 1e-8, `${row.id} ${task} guard`);
      assert.ok(Math.abs(inference.scores[task] - published[task]) <= (task === "yield_t_ha" ? 0.0051 : 0.0501), `${row.id} ${task} cached parity`);
      rawTraceErrors.push({ location: row.id, task, delta: Math.abs(inference.raw[task] - row.model_trace.raw_outputs[task]) });
    }
  }
  const worstRawTrace = rawTraceErrors.reduce((worst, row) => row.delta > worst.delta ? row : worst);
  assert.ok(worstRawTrace.delta <= 0.000071, JSON.stringify(worstRawTrace));
});

test("TypeScript national inference is measured and completes promptly", () => {
  const inputs = [...predictions.regions, ...predictions.districts].map((row) => row.model_input);
  const result = benchmarkEarthNet(inputs, 21);
  assert.equal(result.locations, 88);
  assert.equal(result.iterations, 21);
  assert.ok(result.medianMs > 0 && Number.isFinite(result.medianMs));
  assert.ok(result.p95Ms >= result.medianMs);
  assert.ok(result.medianMs < 1000, `National TypeScript batch took ${result.medianMs} ms`);
  console.log(`EarthNet TypeScript: ${result.medianMs.toFixed(3)} ms median / 88 locations (${result.p95Ms.toFixed(3)} ms p95)`);
});

test("each mapped district has a forecast, a planning region and a calendar", () => {
  assert.equal(predictions.districts.length, 74);
  assert.equal(new Set(predictions.districts.map(atlasCode)).size, 15);
  assert.equal(shapes.features.length, predictions.districts.length);
  for (const f of shapes.features) {
    const d = predictions.districts.find((d) => d.id === f.properties.id);
    assert.ok(d && atlasIds[atlasCode(d)] && calendars[d.region_id]);
    assert.equal(capitalDistricts.has(d.id), atlasCode(d) === "MM-18");
    assert.equal(weatherWindow(forecast.locations[d.id]).time.length, 16);
    const [x, y] = f.properties.label;
    assert.ok(
      fieldDistricts(shapes, [
        [x, y],
        [x + 0.001, y],
        [x, y + 0.001],
      ]).includes(d.id),
      d.id,
    );
  }
});
test("border crossings, holes and outside points never pick an unrelated district", () => {
  const shape = (id, x) => ({
    properties: { id },
    geometry: {
      type: "Polygon",
      coordinates: [
        [
          [x, 0],
          [x + 1, 0],
          [x + 1, 2],
          [x, 2],
          [x, 0],
        ],
      ],
    },
  });
  const a = shape("left", 0);
  a.geometry.coordinates.push([
    [0.2, 0.2],
    [0.2, 0.8],
    [0.8, 0.8],
    [0.8, 0.2],
    [0.2, 0.2],
  ]);
  const area = { features: [a, shape("middle", 1), shape("right", 2)] };
  assert.deepEqual(
    fieldDistricts(area, [
      [0.1, 1],
      [2.9, 1],
      [0.1, 1.2],
    ]),
    ["left", "middle", "right"],
  );
  assert.deepEqual(
    fieldDistricts(area, [
      [0.3, 0.3],
      [0.4, 0.3],
      [0.4, 0.5],
    ]),
    [],
  );
  assert.deepEqual(
    fieldDistricts(shapes, [
      [0, 0],
      [1, 1],
      [0, 1],
    ]),
    [],
  );
});
test("forecast excludes observations and rejects missing measurements", () => {
  for (const r of predictions.regions) {
    const w = weatherWindow(forecast.locations[r.id]);
    assert.equal(w.total, r.outlook[0].forecast_16d_rain_mm, r.name);
    assert.equal(weatherWindow({ ...w, rain_mm: [null, ...w.rain_mm.slice(1)] }), null);
    assert.equal(weatherWindow({ ...w, time: w.time.slice(1) }), null);
  }
});
test("rainfall reblending uses the original model terms only once", () => {
  const first = { base: { rain: 30, drought: 40, flood: 10 }, month: "2099-02", forecast_16d_rain_mm: 0 };
  const weather = { time: ["2099-01-01", ...Array(15).fill("2099-01-16")], total: 32 };
  const refreshed = regionalOutlook([first], weather);
  assert.equal(refreshed[0].flood, 30);
  assert.deepEqual(regionalOutlook(refreshed, weather), refreshed);
  assert.equal(regionalOutlook(refreshed, { ...weather, total: 0 })[0].drought, 60);
});
test("retail prices match both chat and planning, without proxy prices for missing regions", async () => {
  const row = marketRows(prices).find((r) => r.id === "rice");
  const tools = buildChatTools();
  const result = await tools.get_crop_prices.execute({ crop: "rice", region: row.region_id }, {});
  assert.equal(result.series[0].latest_price, row.latest_price);
  assert.equal(result.meta.price_type, "Retail");
  assert.deepEqual(priceTrends(prices, "missing"), {});
});
test("all districts retain summer water restrictions and valid rotation alternatives", () => {
  const setup = {
    currentCrop: "sesame",
    planningSeason: "summer",
    usualNext: { kind: "fallow" },
    previousCrop: "unknown",
    water: "rainfed",
    priorities: ["soil", "water"],
    drainage: "unsure",
    soilTexture: "loam",
  };
  for (const district of predictions.districts) {
    const e = evidenceFor(district, predictions.anchor_date, prices);
    assert.equal(buildRotationSet(setup, undefined, new Date(), e).alternatives.length, 0);
    const rotation = buildRotationSet(
      { ...setup, planningSeason: "post-monsoon" },
      undefined,
      new Date(),
      e,
    );
    assert.ok(rotation.alternatives.length);
    for (const plan of rotation.alternatives) assert.notEqual(plan.cropId, setup.currentCrop);
  }
});

test("crop tool and local ranking agree on the same district and inputs", async () => {
  const { rankForField } = await import("../features/farming/lib/planning.ts");
  const tools = buildChatTools();
  for (const district of predictions.districts) {
    const region = capitalDistricts.has(district.id) ? "Nay Pyi Taw" : district.region_id;
    const args = {
      region,
      district: district.id,
      soil: "loam",
      season: "post-monsoon",
      previous_crop: "sesame",
      water: "rainfed",
    };
    const response = await tools.recommend_crops.execute(args, {});
    const ranked = rankForField(
      { currentCrop: "sesame", planningSeason: args.season, soilTexture: args.soil, water: args.water },
      evidenceFor(district, predictions.anchor_date, prices),
    );
    assert.deepEqual(
      response.recommendations.map((r) => [r.crop, r.score]),
      ranked.filter((r) => r.fit !== "needs-irrigation").map((r) => [r.name, r.score]),
      district.id,
    );
  }
});

test("farmer opinions influence deterministic crop rankings and expose clear reasons", async () => {
  const { CROPS, recommendCrops } = await import("../lib/farmer/recommend.ts");
  assert.equal(Object.keys(CROPS).length, 20);
  const base = { regionId: "sagaing", season: "post-monsoon", water: "rainfed", soil: "loam", previousCrop: "sesame" };
  const ranked = recommendCrops(base);
  const preferred = recommendCrops({ ...base, farmerOpinion: "I prefer sorghum with low labour and less water" });
  assert.ok(preferred.find((crop) => crop.cropId === "sorghum").score > ranked.find((crop) => crop.cropId === "sorghum").score);
  assert.ok(preferred.find((crop) => crop.cropId === "sorghum").reasons.some((reason) => reason.kind === "farmerChoice"));
  assert.ok(preferred.find((crop) => crop.cropId === "sorghum").reasons.some((reason) => reason.kind === "priorityWater"));
  const avoided = recommendCrops({ ...base, farmerOpinion: "Avoid sorghum" });
  assert.ok(!avoided.find((crop) => crop.cropId === "sorghum").reasons.some((reason) => reason.kind === "farmerChoice"));
});

test("national scenarios reproduce the baseline and keep all six hazards bounded", async () => {
  const { BASELINE_DELTAS, runNationalWhatIf } = await import("../lib/scenarios.ts");
  for (const region of predictions.regions) {
    const baseline = runNationalWhatIf(region, BASELINE_DELTAS);
    assert.equal(baseline.cci, region.crop.cci);
    assert.equal(baseline.yieldTHa, region.yield.t_per_ha);
    assert.equal(baseline.productionT, region.yield.production_t);
    const wet = runNationalWhatIf(region, { rainPct: 60, tempC: 0, satPct: 25 });
    assert.ok(wet.hazards.flood >= baseline.hazards.flood, region.id);
    assert.ok(wet.hazards.drought <= baseline.hazards.drought, region.id);
    for (const hazard of predictions.hazards) {
      const adjusted = runNationalWhatIf(region, { ...BASELINE_DELTAS, hazardAdjustments: { [hazard.id]: 150 } });
      assert.equal(adjusted.hazards[hazard.id], 100);
      assert.ok(Object.values(adjusted.hazards).every((value) => value >= 0 && value <= 100));
    }
  }
});

test("investigations cover every region and resolve coordinates to district evidence", async () => {
  const { areaEvidence, pointDistrict, satelliteEvidence } = await import("../lib/server/national.ts");
  for (const region of predictions.regions) {
    const evidence = areaEvidence(predictions, region.id);
    assert.equal(evidence.region.id, region.id);
    assert.ok(evidence.rows.length > 0);
    assert.ok(evidence.rows.every((row) => row.region_id === region.id));
    assert.equal(Object.keys(evidence.hazards).length, 6);
  }
  assert.equal(areaEvidence(predictions, "not-a-region"), null);
  const feature = shapes.features[0];
  const district = pointDistrict(...feature.properties.label);
  assert.equal(district.id, feature.properties.id);
  const local = areaEvidence(predictions, district.id && predictions.districts.find((row) => row.id === district.id)?.region_id, district.id);
  assert.equal(local.rows.length, 1);
  assert.ok(satelliteEvidence(local.rows.map((row) => row.id)).months.length > 0);
});

test("assistant data tools expose nationwide model cards and the connected catalogue", async () => {
  const tools = buildChatTools();
  const cards = await tools.get_model_card.execute({ model: "all" }, {});
  assert.equal(cards.status, "ok");
  assert.ok(cards.national_suite.models.length >= 9);
  assert.equal(cards.earth_net_model.id, "sountkyi-earthnet-v1");
  assert.equal(cards.earth_net_model.architecture, EARTHNET.model.architecture);
  assert.equal(cards.earth_net_model.test_metrics.score_mae, earthnetMetrics.test.score_mae);
  assert.equal(cards.earth_net_model.test_metrics.yield_mae_t_per_ha, earthnetMetrics.test.yield_mae_t_per_ha);
  assert.equal(cards.earth_net_model.guard.tolerance.yield_t_ha, 0.05);
  assert.equal(cards.evidence_id, "sountkyi-earthnet-v1");
  assert.ok(cards.earth_net_model.limitations.length > 0);
  assert.equal("flood_model" in cards, false);
  assert.equal("bago_case" in cards, false);
  assert.equal("magway_case" in cards, false);
  const datasets = await tools.list_datasets.execute({}, {});
  assert.equal(datasets.status, "ok");
  assert.equal(datasets.count, 8);
  assert.equal(datasets.total_catalogued, 8);
  assert.ok(datasets.datasets.some((dataset) => dataset.id === "sountkyi-earthnet"));
  assert.ok(datasets.datasets.every((dataset) => !/sen1floods|flood-unet/.test(dataset.id)));
  assert.ok(datasets.datasets.every((dataset) => !/bago|magway/i.test(dataset.id)));
  assert.ok(datasets.datasets.every((dataset) => dataset.used_in.every((used) => !/^(?:bago|magway)/.test(used))));
});

test("stale or failed weather retrieval keeps the dated district forecast", async (t) => {
  const tools = buildChatTools();
  t.mock.method(globalThis, "fetch", async () => {
    throw new Error("offline");
  });
  const d = predictions.districts.find((d) => d.id === "taunggyi-55");
  const response = await tools.get_district_forecast.execute({ district: d.id }, {});
  assert.equal(response.rainfall.rain_mm, weatherWindow(forecast.locations[d.id]).total);
  assert.equal(response.anchor_date, predictions.anchor_date);
  assert.deepEqual(response.district, d);
});

const { parseDmh, parseMoi, localNotices } = await import("../lib/data/official.ts");
const { sampleArea, waterChange, vegetationTrend } = await import("../lib/data/satellite.ts");
test("satellite evidence covers each mapped district and keeps paired areas consistent", async () => {
  const meta = data("viirs/index.json");
  const tools = buildChatTools();
  assert.equal(meta.months.length, 36);
  assert.equal(meta.ids.length, 75);
  for (const d of predictions.districts) {
    const r = await tools.get_observations.execute({ district: d.id }, {});
    assert.equal(r.status, "ok");
    assert.ok(meta.ids.includes(d.id));
    assert.equal(r.cropland_ndvi.length, 36);
    assert.ok(r.cropland_ndvi.some((x) => x.ndvi > 0));
    if (r.paired_water) {
      assert.ok(r.paired_water.new_water_on_cropland_ha <= r.paired_water.new_water_ha);
      assert.ok(r.paired_water.new_water_ha <= r.paired_water.paired_ha);
    }
  }
  const capital = await tools.get_observations.execute({ region: "Nay Pyi Taw" }, {});
  assert.deepEqual(capital.cropland_ndvi, vegetationTrend(meta, [...capitalDistricts]));
  assert.equal(
    (await tools.get_observations.execute({ region: "Kachin", district: "taunggyi-55" }, {})).status,
    "not-found",
  );
  assert.equal(waterChange(255, 3), "gap");
  assert.equal(waterChange(1, 3), "persistent");
  assert.equal(waterChange(0, 1), "new");
  assert.equal(waterChange(2, 0), "receded");
  assert.ok(sampleArea(0) < sampleArea(1999));
});
test("DMH times are localized, and only official article paths can be published", () => {
  const listing =
    '<div class="views-row"><div class="views-field-title"><a href="/en/bulletin/123">Flood &amp; river</a><time datetime="2026-12-12T19:00:00Z"></time></div></div>';
  const parsed = parseDmh(listing, "flood-bulletin", "en");
  assert.equal(parsed[0].date, "2026-12-13");
  assert.equal(parsed[0].title, "Flood & river");
  assert.equal(
    parseDmh(listing.replace("/en/bulletin/123", "//other.example/en/bulletin/123"), "flood-bulletin", "en")
      .length,
    0,
  );
  const news =
    '<div class="card-title news-title"><a href="/moi:eng/news/123">Sowing maize</a><i class="fa fa-clock-o"></i> Dec 20, 2026</p><p class="card-text">Shan State</p>';
  const items = parseMoi(news, "en");
  assert.equal(items.length, 1);
  assert.equal(localNotices(items, "shan", "", "en")[0].mention, true);
  assert.equal(localNotices(items, "chin", "", "en")[0].mention, false);
  assert.equal(parseMoi(news.replace("Sowing maize", "Other news"), "en").length, 0);
});
test("official reports keep missing readings empty and filter stations offline", async (t) => {
  t.mock.method(globalThis, "fetch", async () => {
    throw Error("offline");
  });
  const reports = buildChatTools().get_official_reports;
  const response = await reports.execute({ region: "Kachin" }, {});
  assert.ok(response.stations_cm.length);
  assert.ok(response.stations_cm.every((s) => s.region === "kachin"));
  assert.equal(response.stations_cm.find((s) => s.station === "Bhamo").observed, null);
  assert.ok(response.publications.some((n) => n.source === "DMH"));
  assert.ok(response.publications.some((n) => n.source === "MOI"));
  assert.equal((await reports.execute({ region: "Nay Pyi Taw" }, {})).stations_cm.length, 0);
});

test("DMH agricultural observations cover every place and preserve trace rainfall", async () => {
  const { agroFor } = await import("../lib/data/official.ts");
  const agro = data("agromet.json");
  assert.equal(agro.zones.length, 20);
  for (const place of Object.values(atlasIds)) assert.ok(agroFor(agro, place).zones.length);
  assert.equal(agroFor(agro, "shan").zones.length, 3);
  assert.equal(agroFor(agro, "chin").zones[0].balance_mm, null);
  assert.equal(agroFor(agro, "kachin").zones[0].balance_mm, -11);
});
