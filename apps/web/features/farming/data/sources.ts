export const SOURCES = {
  fao: {
    title: "FAO Crop Calendar by Country, Crop and Activity",
    url: "https://data.apps.fao.org/catalog/dataset/crop-calendar-by-country-crop-and-activity",
    license: "CC BY 4.0",
    area: "Myanmar, AEZ MMR002 — B. Central Dry Zone",
    recordDate: "2021-02-26",
  },
  power: {
    title: "NASA POWER — Monthly meteorology",
    docsUrl: "https://power.larc.nasa.gov/docs/services/api/",
    methodologyUrl: "https://power.larc.nasa.gov/docs/methodology/",
    hydrologyUrl: "https://power.larc.nasa.gov/docs/methodology/data/sources_hydrology/",
    parameters: "PRECTOTCORR, T2M",
    community: "AG",
    resolution: "Approximately 0.5° × 0.625°",
  },
  imerg: {
    title: "NASA GPM IMERG through NASA POWER (daily)",
    gpmUrl: "https://gpm.nasa.gov/data/imerg",
    docsUrl: "https://power.larc.nasa.gov/docs/methodology/data/sources_hydrology/",
    parameter: "IMERG_PRECTOT",
    resolution: "Approximately 0.1° (about 10 km)",
  },
  geoBoundaries: {
    title: "geoBoundaries — Myanmar ADM1, Magway outline (approximate coverage aid)",
    url: "https://www.geoboundaries.org/",
    license: "CC BY 4.0",
  },
  esri: {
    title: "Esri World Imagery",
    url: "https://www.arcgis.com/home/item.html?id=10df2279f9684e4a9f6a7f08febac2a9",
    attribution:
      "Tiles © Esri — Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community",
  },
  osm: {
    title: "OpenStreetMap",
    url: "https://www.openstreetmap.org/copyright",
    attribution: "© OpenStreetMap contributors",
  },
  nominatim: {
    title: "Nominatim place search",
    url: "https://nominatim.org/",
    usage: "https://operations.osmfoundation.org/policies/nominatim/",
  },
  market: {
    title: "Market snapshots — see individual rows",
    url: "https://www.yangoncommodityexchange.com/",
  },
} as const;

export const FOOTER_SOURCE_LINKS = [
  { label: "FAO Crop Calendar", url: SOURCES.fao.url },
  { label: "NASA POWER", url: SOURCES.power.docsUrl },
  { label: "GPM IMERG", url: SOURCES.imerg.gpmUrl },
  { label: "YCE market prices", url: SOURCES.market.url },
];
