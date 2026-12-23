export type AgroMet = {
  from: string;
  through: string;
  source: string;
  url: string;
  zones: {
    zone: string;
    region: string;
    rain_mm: number | null;
    trace: boolean;
    rain_departure_pct: number;
    rainy_days_max: number;
    max_f: number;
    min_f: number;
    humidity_pct: number;
    et_mm: number;
  }[];
};
export function agroFor(agro: AgroMet, area: string) {
  return {
    ...agro,
    zones: agro.zones
      .filter((z) => !area || z.region === area)
      .map((z) => ({ ...z, balance_mm: z.rain_mm === null ? null : z.rain_mm - z.et_mm })),
  };
}
export type Notice = {
  title: string;
  url: string;
  date: string;
  source: "DMH" | "MOI";
  category: string;
  language: "my" | "en";
  summary: string;
};
export type Station = {
  region: string;
  station: string;
  river: string;
  observed: number | null;
  change: number | null;
  forecast: number | null;
  minimum: number | null;
};
export type Rivers = { day: string; source: string; url: string; stations: Station[] };
export const dmh = "https://www.moezala.gov.mm";
export const moi = "https://www.moi.gov.mm";
export const feeds = [
  "daily-weather-forecast",
  "agro-met-bulletin",
  "daily-water-level-forecast",
  "flood-bulletin",
  "heavy-rainfall-warning",
  "cyclone-warning",
  "10days-weather-forecast",
];
const clean = (str: string) =>
  str
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#0?39;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ")
    .trim();
export function parseDmh(html: string, category: string, language: "my" | "en") {
  const records: Notice[] = [];
  for (const row of html.split('class="views-row"').slice(1)) {
    const match = row.match(
      /views-field-title[^]*?<a href="(\/(?:index\.php\/)?(?:en|my)\/(?:forecast|bulletin|warning)\/\d+)"[^>]*>([^]*?)<\/a>[^]*?<time datetime="([^"]+)"/,
    );
    if (!match || !match[1].includes("/" + language + "/") || !Number.isFinite(Date.parse(match[3])))
      continue;
    const title = clean(match[2]).slice(0, 180);
    if (category === "daily-weather-forecast" && language === "en" && !/daily weather/i.test(title))
      continue;
    records.push({
      title,
      url: dmh + match[1],
      date: new Date(Date.parse(match[3]) + 23400000).toISOString().slice(0, 10),
      source: "DMH",
      category,
      language,
      summary: "",
    });
    break;
  }
  return records;
}
export function parseMoi(html: string, language: "my" | "en") {
  const records: Notice[] = [];
  for (const card of html.split('class="card-title news-title"').slice(1)) {
    const match = card.match(
      /href="(\/(?:moi:eng\/)?(?:index\.php\/)?news\/\d+)"[^>]*>([^]*?)<\/a>[^]*?fa-clock-o"><\/i>\s*([A-Za-z]+ \d+, \d{4})<\/p>[^]*?class="card-text[^"]*">([^]*?)<\/p>/,
    );
    if (!match) continue;
    const title = clean(match[2]),
      summary = clean(match[4]);
    if (
      !/agricult|farmer|irrigat|crop|paddy|\brice\b|maize|beans|pulses|sesame|harvest|flood|earthquake|cyclone|rainfall|drought|livestock|စိုက်ပျိုး|သီးနှံ|ဆည်မြောင်း|ရေကြီး|မိုးလေဝသ|ငလျင်|ဆန်စပါး|မွေးမြူ/i.test(
        title + " " + summary,
      )
    )
      continue;
    const issued = Date.parse(match[3] + " UTC");
    if (Number.isFinite(issued))
      records.push({
        title: title.slice(0, 190),
        url: moi + match[1],
        date: new Date(issued).toISOString().slice(0, 10),
        source: "MOI",
        category: "news",
        language,
        summary: summary.slice(0, 320),
      });
  }
  return records;
}
export function localNotices(items: Notice[], region: string, nameMy: string, language: "en" | "my") {
  const relevant = (n: Notice) => {
    const s = n.title + " " + n.summary;
    return (
      Boolean(region) &&
      ((nameMy && s.includes(nameMy)) ||
        new RegExp(
          "\\b" +
            (region === "naypyitaw"
              ? "nay ?pyi ?[td]aw"
              : region === "tanintharyi"
                ? "tanintha[r]?yi"
                : region) +
            "\\b",
          "i",
        ).test(s))
    );
  };
  const ordered = [...items].sort(
    (a, b) =>
      Number(b.language === language) - Number(a.language === language) || b.date.localeCompare(a.date),
  );
  return ordered
    .filter((n, i) => n.source === "MOI" || ordered.findIndex((x) => x.category === n.category) === i)
    .map((n) => ({ ...n, mention: !!relevant(n) }))
    .sort((a, b) => Number(b.mention) - Number(a.mention) || b.date.localeCompare(a.date));
}

async function page(url: string) {
  const response = await fetch(url, {
    signal: AbortSignal.timeout(7000),
    redirect: "error",
    cache: "no-store",
  });
  if (!response.ok) throw new Error("Source unavailable");
  return (await response.text()).slice(0, 500000);
}
export async function fetchNotices() {
  const jobs = (["en", "my"] as const).flatMap((language) => [
    ...feeds.map(async (category) => {
      const rows = parseDmh(await page(dmh + "/" + language + "/" + category), category, language);
      const n = rows[0];
      if (n && ["daily-weather-forecast", "flood-bulletin"].includes(category)) {
        try {
          const article = (await page(n.url)).split("<article")[1]?.split("</article>")[0] ?? "";
          const body = clean(article.split("field-name-body").pop()?.split(">").slice(1).join(">") ?? "");
          const start =
            category === "daily-weather-forecast"
              ? body.search(/FORECAST VALID|မိုးလေဝသခန့်မှန်းချက်/i)
              : 0;
          if (start >= 0)
            n.summary = body
              .slice(start, start + 450)
              .split(/STATE OF THE SEA/i)[0]
              .trim();
        } catch {
          /* Retain the dated listing if the article cannot load. */
        }
      }
      return rows;
    }),
    ...[0, 1, 2].map(async (i) =>
      parseMoi(await page(moi + (language === "en" ? "/moi:eng" : "") + "/news?page=" + i), language),
    ),
  ]);
  const result = await Promise.allSettled(jobs);
  return result.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
}
