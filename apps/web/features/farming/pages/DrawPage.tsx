"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import { RouteLoading } from "@/features/farming/route-loading";
import { Button } from "@/features/farming/ui/button";
import { useCallback, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "@/features/farming/navigation";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  MapPin,
  Pencil,
  RotateCcw,
  Search,
  Sprout,
  Trash2,
  Undo2,
} from "lucide-react";
const FieldMap = dynamic(() => import("../components/map/FieldMap").then((m) => m.FieldMap), {
  ssr: false,
  loading: () => <div className="route-fallback">Loading map…</div>,
});
import { InlineNotice } from "../components/ui";
import { regionLabel, REGION_NAMES } from "../lib/atlas";
import { usePublicJson } from "@/lib/data/hooks";
import { atlasCode, atlasIds, fieldDistricts, type DistrictShapes } from "@/lib/data/places";
import type { NationalPredictions } from "@/lib/data/types";
import { useLocalWeather } from "@/features/national/useLocalWeather";
import { ATLAS_COPY } from "../data/atlas-copy";
import { useApp } from "../lib/AppContext";
import { formatNumber } from "../lib/dates";
import { formatBoundaryForStorage, recognizeField } from "../lib/geo";
import { useI18n } from "../lib/useI18n";
import type { Boundary, FieldFarm, LatLon } from "../types";
const notebookLandscape = "/data/farmer/img/field-notebook.jpg";

interface NominatimResult {
  lat: string;
  lon: string;
  display_name: string;
  type?: string | undefined;
}

interface SearchFocus extends LatLon {
  districtId?: string;
  zoom?: number;
  nonce: number;
}

export default function DrawPage() {
  const [params] = useSearchParams();
  const { activeFarm, ready } = useApp();
  const isEditMode = params.get("edit") === "1";

  // Editing needs the saved farm, which only exists after localStorage
  // hydration. Holding the page at a loading fallback until `ready` lets the
  // boundary initialize from the saved farm on a hard reload of /draw?edit=1
  // instead of silently starting a blank drawing (and saving a duplicate).
  if (isEditMode && !ready) {
    return <RouteLoading variant="map" />;
  }

  return (
    <DrawPageContent
      key={isEditMode ? `edit:${activeFarm?.id ?? "none"}` : "new"}
      isEditMode={isEditMode}
    />
  );
}

function DrawPageContent({ isEditMode }: { isEditMode: boolean }) {
  const { t, language } = useI18n();
  const { activeFarm, saveFarm, patchFarm, newFarmId } = useApp();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const isEditing = isEditMode && Boolean(activeFarm);
  const code = params.get("region") ?? "";
  const iso = isEditing ? (activeFarm?.regionCode ?? "") : Object.hasOwn(REGION_NAMES, code) ? code : "";
  const shapes = usePublicJson<DistrictShapes>("/data/national/myanmar-districts.geojson");
  const predictions = usePublicJson<NationalPredictions>("/data/national/predictions.json");
  const [choice, setChoice] = useState(isEditing ? (activeFarm?.districtId ?? "") : "");
  const my = language === "my";
  const copy = ATLAS_COPY[language];

  const [points, setPoints] = useState<Boundary>(() =>
    isEditing && activeFarm ? activeFarm.boundary.map(([lon, lat]) => [lon, lat]) : [],
  );
  const [fieldName, setFieldName] = useState(isEditing && activeFarm ? activeFarm.name : "");
  const [drawing, setDrawing] = useState(() => !isEditing);
  const [attempted, setAttempted] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<NominatimResult[]>([]);
  const [searchStatus, setSearchStatus] = useState<"idle" | "searching" | "done" | "offline" | "error">("idle");
  const [searchFocus, setSearchFocus] = useState<SearchFocus | null>(null);
  const searchCache = useRef<Map<string, NominatimResult[]>>(new Map());
  const searchNonce = useRef(0);
  // Monotonic token so re-selecting the same place still re-triggers the map
  // focus effect (pure during render; incremented only from event handlers).
  const nextSearchNonce = () => {
    searchNonce.current += 1;
    return searchNonce.current;
  };

  const validation = useMemo(() => recognizeField(points), [points]);
  const areaAcres = points.length >= 3 ? validation.areaAcres : 0;
  const showErrors = attempted || points.length >= 3;
  const errorMessages = showErrors ? validation.errors.map((error) => t(`draw.error.${error}`)) : [];
  const ids = useMemo(
    () => (shapes.data && validation.valid ? fieldDistricts(shapes.data, points) : []),
    [shapes.data, points, validation.valid],
  );
  const matches = predictions.data?.districts.filter((d) => ids.includes(d.id)) ?? [];
  const first = matches[0];
  const needsChoice = matches.length > 1 || (first && iso && atlasCode(first) !== iso);
  const district = needsChoice ? matches.find((d) => d.id === choice) : first;
  const regionCode = district ? atlasCode(district) : iso;
  const districtId = district?.id;
  const areas = predictions.data?.districts.filter((d) => !iso || atlasCode(d) === iso) ?? [];
  const weather = useLocalWeather(districtId ?? searchFocus?.districtId ?? atlasIds[iso]);
  const canSave = validation.valid && !!district;

  const addPoint = useCallback((lat: number, lon: number) => {
    setChoice("");
    setPoints((current) => [...current, [lon, lat]]);
  }, []);

  const updatePoints = useCallback((next: Boundary) => {
    setChoice("");
    setPoints(next);
  }, []);

  const useField = () => {
    setAttempted(true);
    if (!canSave) return;
    const name = fieldName.trim();
    // Round before persisting: raw double-precision coordinates bloat every
    // save of the whole farm list for no measurement benefit at field scale.
    const boundary = formatBoundaryForStorage(validation.boundary);
    const now = new Date().toISOString();

    if (isEditing && activeFarm) {
      patchFarm(activeFarm.id, (farm) => ({
        ...farm,
        name,
        boundary,
        centroid: validation.centroid,
        areaAcres: validation.areaAcres,
        districtId,
        regionCode,
        evidence: farm.districtId === districtId ? farm.evidence : undefined,
        updatedAt: now,
      }));
      navigate(activeFarm.setup ? "/results" : "/setup");
      return;
    }

    const farm: FieldFarm = {
      id: newFarmId(),
      name,
      boundary,
      centroid: validation.centroid,
      areaAcres: validation.areaAcres,
      districtId,
      regionCode,
      isDemo: false,
      createdAt: now,
      updatedAt: now,
    };
    saveFarm(farm);
    navigate("/setup");
  };

  const searchPlaces = async (event: React.FormEvent) => {
    event.preventDefault();
    const query = searchQuery.trim();
    if (!query || searchStatus === "searching") return;
    const cached = searchCache.current.get(query);
    if (cached) {
      setSearchResults(cached);
      setSearchStatus("done");
      return;
    }
    setSearchStatus("searching");
    try {
      const url = new URL("https://nominatim.openstreetmap.org/search");
      url.searchParams.set("format", "jsonv2");
      url.searchParams.set("q", query);
      url.searchParams.set("limit", "5");
      url.searchParams.set("countrycodes", "mm");
      url.searchParams.set("accept-language", language === "my" ? "my,en" : "en,my");
      // Nominatim has no SLA; a hanging request must not pin the button in a
      // "searching" state forever.
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10_000);
      let response: Response;
      try {
        response = await fetch(url, {
          headers: { Accept: "application/json" },
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timer);
      }
      if (!response.ok) throw new Error("search failed");
      const raw = (await response.json()) as NominatimResult[];
      const results = Array.isArray(raw) ? raw.slice(0, 5) : [];
      searchCache.current.set(query, results);
      setSearchResults(results);
      setSearchStatus("done");
    } catch {
      const needle = query.toLowerCase().replaceAll(" ", "");
      const localMatches: NominatimResult[] = [];
      for (const feature of shapes.data?.features ?? []) {
        const name = feature.properties.name;
        const [lon, lat] = feature.properties.label;
        const dMeta = predictions.data?.districts.find((d) => d.id === feature.properties.id);
        const rIso = dMeta ? atlasCode(dMeta) : "";
        const rLabel = rIso ? regionLabel(rIso, language) : "";
        const rEn = rIso ? REGION_NAMES[rIso]?.[0] ?? "" : "";
        const rMy = rIso ? REGION_NAMES[rIso]?.[1] ?? "" : "";
        const hay = `${name} ${rEn} ${rMy}`.toLowerCase().replaceAll(" ", "");
        if (hay.includes(needle)) {
          localMatches.push({
            lat: String(lat),
            lon: String(lon),
            display_name: rLabel ? `${name} · ${rLabel}` : name,
            type: "district",
          });
        }
        if (localMatches.length >= 6) break;
      }
      if (localMatches.length > 0) {
        setSearchResults(localMatches);
        setSearchStatus("offline");
      } else {
        setSearchResults([]);
        setSearchStatus("error");
      }
    }
  };

  const focusResult = (result: NominatimResult) => {
    const lat = Number(result.lat);
    const lon = Number(result.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
    setSearchFocus({ lat, lon, nonce: nextSearchNonce() });
  };

  return (
    <>
      <main id="main" className="draw-page">
        <div className="draw-layout">
          <div className="draw-map-column">
            <FieldMap
              points={points}
              drawing={drawing}
              onPointsChange={updatePoints}
              onAddPoint={addPoint}
              focusTarget={searchFocus}
              regionCode={iso}
            />
          </div>
          <aside className="draw-panel" aria-labelledby="draw-title">
            <div className="draw-panel-scroll">
              <div className="draw-panel-head">
                <p className="eyebrow">
                  <Sprout size={22} aria-hidden="true" />
                  {t("draw.area")} · {formatNumber(areaAcres, language, 2)} {t("common.acres")}
                </p>
                <h1 id="draw-title" className="display">
                  {isEditing ? t("draw.editTitle") : t("draw.title")}
                </h1>
                <p>{t("draw.subtitle")}</p>
              </div>

              <section className="field-presets">
                <div className="field-presets-head">
                  <strong>
                    {regionLabel(regionCode, language)}
                    {district && " · " + district.name}
                  </strong>
                  {!isEditing && (
                    <Link to="/" className="field-preset-link">
                      {copy.changeRegion}
                    </Link>
                  )}
                </div>
                {!points.length && areas.length > 0 && (
                  <select
                    className="text-input mt-2"
                    aria-label={my ? "ခရိုင်သို့ သွားရန်" : "Zoom to district"}
                    value={searchFocus?.districtId ?? ""}
                    onChange={(event) => {
                      const feature = shapes.data?.features.find(
                        (f) => f.properties.id === event.target.value,
                      );
                      if (!feature) return;
                      const [lon, lat] = feature.properties.label;
                      setSearchFocus({
                        lon,
                        lat,
                        nonce: nextSearchNonce(),
                        districtId: feature.properties.id,
                        zoom: 11,
                      });
                    }}
                  >
                    <option value="" disabled>
                      {my ? "ခရိုင်သို့ သွားရန်" : "Zoom to district"}
                    </option>
                    {areas.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                )}
                {weather && (
                  <p className="field-hint">
                    {weather.name} · {my ? "မိုးရေချိန်" : "Rainfall"} · {weather.time[0]} –{" "}
                    {weather.time.at(-1)} · {weather.total} mm
                  </p>
                )}
              </section>
              <form className="place-search" onSubmit={searchPlaces} role="search">
                <label htmlFor="place-search" className="field-label">
                  {t("draw.searchLabel")}
                </label>
                <div className="place-search-row">
                  <input
                    id="place-search"
                    className="text-input"
                    type="search"
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                    placeholder={t("draw.searchPlaceholder")}
                    autoComplete="off"
                  />
                  <Button
                    variant="ghost"
                    type="submit"
                    className="btn btn-secondary place-search-btn"
                    aria-label={searchStatus === "searching" ? t("draw.searching") : t("draw.searchButton")}
                    title={t("draw.searchButton")}
                    disabled={searchStatus === "searching" || !searchQuery.trim()}
                  >
                    {searchStatus === "searching" ? (
                      <Loader2 className="spin" size={17} aria-hidden="true" />
                    ) : (
                      <Search size={17} aria-hidden="true" />
                    )}
                  </Button>
                </div>
                <p className="field-hint">{t("draw.searchAttribution")}</p>
              </form>

              <div className="search-results" aria-live="polite">
                {searchStatus === "offline" && (
                  <p className="field-hint">
                    {my
                      ? "အင်တာနက်မရှိသဖြင့် ပြည်တွင်းခရိုင်စာရင်းမှ ရှာဖွေပြသထားပါသည်။"
                      : "Offline · showing matching bundled Myanmar districts."}
                  </p>
                )}
                {searchStatus === "error" && <p className="error-text">{t("draw.searchError")}</p>}
                {searchStatus === "done" && searchResults.length === 0 && (
                  <p className="field-hint">{t("draw.searchNoResults")}</p>
                )}
                {searchResults.length > 0 && (
                  <ul aria-label={t("draw.placeSearchLabel")}>
                    {searchResults.map((result) => (
                      <li key={`${result.lat}-${result.lon}-${result.display_name}`}>
                        <Button variant="ghost" type="button" onClick={() => focusResult(result)}>
                          <MapPin size={15} aria-hidden="true" />
                          <span>{result.display_name}</span>
                        </Button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="draw-stats">
                <div>
                  <Sprout size={22} aria-hidden="true" />
                  <div>
                    <span className="draw-stat-label">{t("draw.area")}</span>
                    <strong>
                      {formatNumber(areaAcres, language, 2)} <small>{t("common.acres")}</small>
                    </strong>
                  </div>
                </div>
                <div>
                  <MapPin size={22} aria-hidden="true" />
                  <div>
                    <span className="draw-stat-label">{t("draw.corners")}</span>
                    <strong>{formatNumber(points.length, language, 0)}</strong>
                  </div>
                </div>
              </div>

              {errorMessages.length > 0 && (
                <div className="draw-errors" role="alert">
                  <div className="draw-errors-title">
                    <AlertTriangle size={17} aria-hidden="true" />
                    <span>{t("draw.boundaryIssues")}</span>
                  </div>
                  <ul>
                    {errorMessages.map((message) => (
                      <li key={message}>{message}</li>
                    ))}
                  </ul>
                </div>
              )}

              {validation.valid && !district && (
                <div className="field-presets" role="status">
                  {matches.length ? (
                    <>
                      <p>{my ? "စိုက်ခင်းအတွက် ခရိုင်ရွေးပါ" : "Choose the district for this field"}</p>
                      {matches.map((d) => (
                        <button
                          key={d.id}
                          type="button"
                          className="btn btn-secondary"
                          onClick={() => setChoice(d.id)}
                        >
                          {regionLabel(atlasCode(d), language)} · {d.name}
                        </button>
                      ))}
                    </>
                  ) : shapes.isLoading || predictions.isLoading ? (
                    copy.loading
                  ) : (
                    <p>
                      {my
                        ? "ခရိုင်နယ်နိမိတ်ကို စစ်ဆေးပါ"
                        : "No district match. Check the boundary or reload the map."}
                    </p>
                  )}
                </div>
              )}
              {canSave && !drawing && (
                <InlineNotice tone="success" title={t("draw.readyTitle")}>
                  {t("draw.readyBody")}
                </InlineNotice>
              )}

              <div className="draw-controls">
                {drawing ? (
                  <>
                    <Button
                      variant="ghost"
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setDrawing(false)}
                      disabled={points.length < 3}
                    >
                      <CheckCircle2 size={16} aria-hidden="true" />
                      {t("draw.done")}
                    </Button>
                    <Button
                      variant="ghost"
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => updatePoints(points.slice(0, -1))}
                      disabled={points.length === 0}
                    >
                      <Undo2 size={16} aria-hidden="true" />
                      {t("draw.undo")}
                    </Button>
                  </>
                ) : (
                  <>
                    <Button
                      variant="ghost"
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setDrawing(true)}
                    >
                      <Pencil size={16} aria-hidden="true" />
                      {t("draw.start")}
                    </Button>
                    <Button
                      variant="ghost"
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => {
                        updatePoints([]);
                        setDrawing(true);
                        setAttempted(false);
                      }}
                    >
                      <RotateCcw size={16} aria-hidden="true" />
                      {t("draw.redraw")}
                    </Button>
                  </>
                )}
                <Button
                  variant="ghost"
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    updatePoints([]);
                    setDrawing(true);
                    setAttempted(false);
                  }}
                  disabled={points.length === 0}
                >
                  <Trash2 size={16} aria-hidden="true" />
                  {t("draw.clear")}
                </Button>
              </div>

              <details className="draw-optional-details" open={isEditing || undefined}>
                <summary>{t("draw.fieldName")}</summary>
                <div className="field draw-name-field">
                  <label htmlFor="field-name">{t("draw.fieldName")}</label>
                  <input
                    id="field-name"
                    className="text-input"
                    value={fieldName}
                    onChange={(event) => setFieldName(event.target.value)}
                    placeholder={t("draw.fieldNamePlaceholder")}
                    maxLength={80}
                  />
                </div>
              </details>
            </div>

            <div className="draw-panel-actions">
              <Button
                variant="ghost"
                type="button"
                className="btn btn-primary btn-block"
                onClick={useField}
                disabled={!canSave}
              >
                {isEditing ? t("draw.updateField") : t("draw.useField")}
                <ArrowRight size={17} aria-hidden="true" />
              </Button>
              <p className="fine-print draw-saved-note">
                {isEditing ? t("draw.editHint") : t("draw.savedNote")} {t("draw.centroidNote")}
              </p>
              <Image
                className="draw-landscape"
                src={notebookLandscape}
                alt=""
                width={1536}
                height={512}
                sizes="420px"
              />
            </div>
          </aside>
        </div>
      </main>
    </>
  );
}
