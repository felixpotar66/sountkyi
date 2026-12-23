/** Field context shared between the farmer UI and the chat transport. */
export interface FieldChatContext {
  id: string;
  name: string;
  district: string | null;
  region: string | null;
  crop: string | null;
  lat: number;
  lon: number;
  areaHa: number | null;
  water: "rainfed" | "irrigated" | "not-sure" | null;
  soil: "sandy" | "loam" | "clay" | null;
}
