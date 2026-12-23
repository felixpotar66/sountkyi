"use client";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ArrowUpRight, Landmark } from "lucide-react";
import { usePublicJson } from "@/lib/data/hooks";
import { agroFor, type AgroMet, localNotices, type Rivers, type Notice } from "@/lib/data/official";
export function useOfficial(area: string, regionMy: string, my: boolean) {
  const agro = usePublicJson<AgroMet>("/data/national/agromet.json").data;
  const rivers = usePublicJson<Rivers>("/data/national/rivers.json").data;
  const archive = usePublicJson<Notice[]>("/data/national/announcements.json").data;
  const live = useQuery({
    queryKey: ["announcements"],
    staleTime: 900000,
    retry: false,
    initialDataUpdatedAt: 0,
    initialData: () => {
      try {
        return (
          (JSON.parse(localStorage.getItem("sountkyi:announcements") ?? "null") as Notice[]) || undefined
        );
      } catch {
        return undefined;
      }
    },
    queryFn: async () => {
      const r = await fetch("/api/announcements");
      if (!r.ok) throw Error("Feed unavailable");
      const news: Notice[] = await r.json();
      try {
        localStorage.setItem("sountkyi:announcements", JSON.stringify(news));
      } catch {}
      return news;
    },
  });
  const items = localNotices(live.data ?? archive ?? [], area, regionMy, my ? "my" : "en");
  const stations = rivers?.stations.filter((s) => !area || s.region === area) ?? [];
  return { rivers, stations, items, agro: agro && agroFor(agro, area) };
}
export function OfficialPanel({
  area,
  regionMy,
  my,
  compact = false,
}: {
  area: string;
  regionMy: string;
  my: boolean;
  compact?: boolean;
}) {
  const { rivers, stations, items, agro } = useOfficial(area, regionMy, my);
  const [more, setMore] = useState(false),
    [filter, setFilter] = useState("");
  const tr = (a: string, b: string) => (my ? b : a);
  const news = items.filter((n) => !filter || n.source === filter);
  const rising = stations.filter((s) => s.change !== null && s.change > 0).length;
  const measured = stations.filter((s) => s.change !== null).length;
  return (
    <section className={"panel min-w-0 p-4 " + (compact ? "mt-4" : "sm:p-5")}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 font-semibold">
          <Landmark size={18} className="text-accent-strong" />
          {tr("Government reports & news", "အစိုးရထုတ်ပြန်ချက်နှင့် သတင်းများ")}
        </h2>
        <div className="flex gap-1">
          {["", "DMH", "MOI"].map((v) => (
            <button
              key={v}
              className="obs-button"
              aria-pressed={v === filter}
              onClick={() => {
                setFilter(v);
                setMore(false);
              }}
            >
              {v || tr("All", "အားလုံး")}
            </button>
          ))}
        </div>
      </div>
      {agro && filter !== "MOI" && (
        <div className="mt-4 rounded-xl border border-line p-3">
          <a
            className="text-sm font-semibold text-accent-strong underline"
            target="_blank"
            rel="noreferrer"
            href={agro.source}
          >
            {tr("DMH · Agricultural weather", "မိုးဇလ · စိုက်ပျိုးမိုးလေဝသ")} ↗
          </a>
          <span className="ml-2 text-xs text-muted">
            {agro.from} – {agro.through}
          </span>
          <div className="mt-2 max-h-56 overflow-x-auto overflow-y-auto">
            <table className="w-full min-w-[36rem] whitespace-nowrap text-right text-xs tabular-nums">
              <thead className="sticky top-0 bg-panel-2">
                <tr>
                  {[
                    tr("DMH zone", "ဒေသ"),
                    tr("Rain", "မိုး") + " mm",
                    tr("vs normal", "ပုံမှန်နှင့်ကွာခြားမှု"),
                    tr("Humidity", "စိုထိုင်းဆ"),
                    tr("Low – high", "အနိမ့် – အမြင့်") + " °C",
                    "ET mm",
                    tr("Rain − ET", "မိုး − ET") + " mm",
                  ].map((h) => (
                    <th key={h} className="p-2 first:text-left">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {agro.zones.map((z) => (
                  <tr key={z.zone} className="border-b border-line">
                    <td className="p-2 text-left">{z.zone}</td>
                    <td className="p-2">{z.trace ? tr("Trace", "အနည်းငယ်") : z.rain_mm}</td>
                    <td className="p-2">
                      {z.rain_departure_pct > 0 ? "+" : ""}
                      {z.rain_departure_pct}%
                    </td>
                    <td className="p-2">{z.humidity_pct}%</td>
                    <td className="p-2">
                      {((z.min_f - 32) / 1.8).toFixed(1)} – {((z.max_f - 32) / 1.8).toFixed(1)}
                    </td>
                    <td className="p-2">{z.et_mm}</td>
                    <td className="p-2 font-semibold">{z.balance_mm ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs leading-5 text-muted">
            {tr(
              "Ten-day totals by reporting zone. Rain minus evapotranspiration (ET) shows the atmospheric water balance.",
              "၁၀ ရက်တာ ဒေသအလိုက် မိုးရေချိန်မှ ရေငွေ့ပျံမှုကို နုတ်ထားသည်။",
            )}{" "}
            <a className="underline" href={agro.url} target="_blank" rel="noreferrer">
              DMH PDF ↗
            </a>
          </p>
        </div>
      )}
      <div className={compact ? "" : "mt-3 grid gap-5 xl:grid-cols-2"}>
        <div className="min-w-0">
          {news.slice(0, more ? news.length : compact ? 2 : 4).map((n) => (
            <a
              key={n.url}
              href={n.url}
              target="_blank"
              rel="noreferrer"
              className="block border-b border-line py-3 hover:text-accent-strong"
            >
              <div className="flex gap-2 text-xs text-muted">
                {n.source} · {n.date}
                {n.mention && (
                  <span className="text-accent-strong">{tr("Mentions region", "ဒေသအမည်ပါသည်")}</span>
                )}
                <ArrowUpRight size={15} className="ml-auto shrink-0" />
              </div>
              <p className="mt-1 text-sm font-semibold">{n.title}</p>
              {n.summary && (
                <p className={"mt-1 text-xs leading-5 text-muted " + (more ? "" : "line-clamp-3")}>
                  {n.summary}
                </p>
              )}
            </a>
          ))}
          {news.length > (compact ? 2 : 4) && (
            <button
              className="mt-3 text-xs font-semibold text-accent-strong"
              onClick={() => setMore(!more)}
            >
              {more
                ? tr("Show less", "အနည်းငယ်သာပြရန်")
                : tr("All releases", "ထုတ်ပြန်ချက်အားလုံး") + " (" + news.length + ")"}
            </button>
          )}
        </div>
        {rivers && filter !== "MOI" && (
          <div className="mt-3 min-w-0">
            <a
              href={rivers.url}
              target="_blank"
              rel="noreferrer"
              className="text-sm font-semibold text-accent-strong underline"
            >
              DMH · {tr("Regional river stations", "ဒေသအလိုက် မြစ်ရေစခန်းများ")} ↗
            </a>
            <p className="mt-1 text-xs leading-5 text-muted">
              {rivers.day} · 12:30 MMT · cm ·{" "}
              {measured
                ? tr("Rising", "ရေတက်နေသောစခန်း") + " " + rising + " / " + measured
                : tr("No stations in this regional extract", "ဤဒေသအတွက် စခန်းမပါပါ")}
            </p>
            {stations.length > 0 && (
              <div className="mt-3 max-h-72 overflow-x-auto overflow-y-auto">
                <table className="w-full min-w-[20rem] text-left text-xs tabular-nums">
                  <thead className="sticky top-0 bg-panel-2">
                    <tr>
                      {[
                        tr("Station", "စခန်း"),
                        tr("Level", "ရေမှတ်"),
                        "Δ 24h",
                        tr("Next 24h", "နောက် ၂၄ နာရီ"),
                      ].map((h) => (
                        <th className="p-2" key={h}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {stations.map((r) => (
                      <tr key={r.river + r.station} className="border-b border-line">
                        <td className="p-2">
                          {r.station}
                          <span className="block text-muted">{r.river}</span>
                        </td>
                        <td className="p-2">{r.observed ?? "—"}</td>
                        <td className="p-2">
                          {(r.change ?? 0) > 0 ? "+" : ""}
                          {r.change ?? "—"}
                        </td>
                        <td className="p-2">{r.forecast ?? "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="mt-3 text-xs leading-5 text-muted">
              {tr(
                "DMH · Department of Meteorology and Hydrology. MOI · Ministry of Information. Region mentions appear first, followed by the national feed. Dates are publication dates.",
                "မိုးဇလဦးစီးဌာနနှင့် ပြန်ကြားရေးဝန်ကြီးဌာန ထုတ်ပြန်ချက်များတွင် ဒေသအမည်ပါသည်များကို အရင်ပြသည်။ ရက်စွဲများမှာ ထုတ်ပြန်ရက်ဖြစ်သည်။",
              )}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
