export type BasemapId = "satellite" | "street";

export interface BasemapConfig {
  id: BasemapId;
  url: string;
  attribution: string;
  maxZoom: number;
}

export const BASEMAPS: Record<BasemapId, BasemapConfig> = {
  satellite: {
    id: "satellite",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    attribution:
      "Tiles © Esri — Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community",
    maxZoom: 19,
  },
  street: {
    id: "street",
    url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution: "© OpenStreetMap contributors",
    maxZoom: 19,
  },
};

export const DEFAULT_BASEMAP: BasemapId = "satellite";
export const MAP_CENTER: [number, number] = [19.5, 96];
export const MAP_ZOOM = 5;
