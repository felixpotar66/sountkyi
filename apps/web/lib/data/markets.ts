export type MarketData = {
  meta: { price_type: string; coverage_end: string; publisher: string };
  crops: Array<{
    id: string;
    label: string;
    label_my: string;
    unit_label: string;
    match: string[];
    regions: Array<{
      region_id: string;
      region: string;
      latest_month: string;
      latest_price: number;
      trend_pct: number | null;
      outlook_pct: number | null;
    }>;
  }>;
};

export function marketRows(data?: MarketData | null, regionId?: string) {
  return (data?.crops ?? []).flatMap((c) =>
    c.regions
      .filter((r) => (!regionId || r.region_id === regionId) && Number.isFinite(r.latest_price))
      .map((r) => ({
        id: c.id,
        crop: c.label,
        crop_my: c.label_my,
        match: c.match,
        unit: c.unit_label,
        region: r.region,
        region_id: r.region_id,
        latest_month: r.latest_month,
        latest_price: r.latest_price,
        trend_pct: r.trend_pct,
        outlook_pct: r.outlook_pct,
      })),
  );
}
export function priceTrends(data: MarketData | null | undefined, regionId: string) {
  const trends: Record<string, number> = {};
  for (const row of marketRows(data, regionId)) {
    if (typeof row.trend_pct === "number" && Number.isFinite(row.trend_pct))
      for (const id of row.match) trends[id] = row.trend_pct;
  }
  return trends;
}
