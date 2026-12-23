export type Product = "ndvi" | "flood";
export type Satellite = {
  water: Record<string, number[]>;
  ids: (string | null)[];
  layers: Record<Product | "cover", string>;
  dates: string[];
  months: string[];
  cover: string;
  ndvi: Record<string, number>;
  flood: Record<string, number>;
  series: [number, number][][];
};
export function vegetationTrend(meta: Satellite, ids: string[]) {
  const indices = meta.ids.flatMap((id, i) => (id && ids.includes(id) ? [i] : []));
  return meta.series.map((row, i) => {
    let sum = 0,
      weight = 0;
    for (const j of indices) {
      sum += row[j][0];
      weight += row[j][1];
    }
    return { month: meta.months[i].slice(0, 7), ndvi: weight ? Number((sum / weight).toFixed(3)) : null };
  });
}
export function waterChange(pre: number, post: number) {
  if (pre === 255 || post === 255) return "gap";
  if (!pre && post) return "new";
  if (pre && !post) return "receded";
  return post ? "persistent" : "land";
}
export function sampleArea(y: number) {
  const rad = Math.PI / 180;
  // Spherical area in hectares of one 0.01-degree WMS cell.
  return (
    (6371008.8 ** 2 *
      rad *
      0.01 *
      (Math.sin((29 - y * 0.01) * rad) - Math.sin((29 - (y + 1) * 0.01) * rad))) /
    10000
  );
}
export const products = { flood: "VIIRS_Combined_Flood_3-Day", ndvi: "VIIRS_NOAA20_L3_NDVI_Monthly" };
export function gibsUrl(kind: Product, day: string) {
  return (
    "https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&LAYERS=" +
    products[kind] +
    "&CRS=EPSG:4326&BBOX=9,92,29,102&WIDTH=1000&HEIGHT=2000&FORMAT=image/png&TRANSPARENT=TRUE&TIME=" +
    day
  );
}
