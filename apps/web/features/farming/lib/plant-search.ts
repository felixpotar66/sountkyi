import { z } from "zod";

export const plantQuerySchema = z.string().trim().min(2).max(80);
export interface PlantPicture {
  id: number;
  name: string;
  description: string;
  image: string;
  source: string;
}

const pageSchema = z.object({
  pageid: z.number(),
  title: z.string(),
  extract: z.string().optional(),
  fullurl: z.string().url(),
  index: z.number().optional(),
  thumbnail: z.object({ source: z.string().url() }).optional(),
});

const myanmarPlants: Record<string, string> = {
  သရက်: "Mango",
  သရက်သီး: "Mango",
  ငှက်ပျော: "Banana",
  ငှက်ပျောသီး: "Banana",
  ငှက်ပျောသီးပင်: "Banana",
  သင်္ဘော: "Papaya",
  သင်္ဘောသီး: "Papaya",
  ဖရဲ: "Watermelon",
  ဖရဲသီး: "Watermelon",
  နာနတ်: "Pineapple",
  နာနတ်သီး: "Pineapple",
  လိမ္မော်: "Orange (fruit)",
  လိမ္မော်သီး: "Orange (fruit)",
  ပန်းသီး: "Apple",
  စပျစ်: "Grape",
  စပျစ်သီး: "Grape",
  မာလကာ: "Guava",
  မာလကာသီး: "Guava",
  အုန်း: "Coconut",
  အုန်းသီး: "Coconut",
  ဒူးရင်း: "Durian",
  ဒူးရင်းသီး: "Durian",
  ပိန္နဲ: "Jackfruit",
  ပိန္နဲသီး: "Jackfruit",
  ထောပတ်သီး: "Avocado",
  သံပုရာ: "Lime (fruit)",
  သံပုရာသီး: "Lime (fruit)",
  သံပုယို: "Lemon",
  သံပုယိုသီး: "Lemon",
  မင်းဂွတ်: "Mangosteen",
  မင်းဂွတ်သီး: "Mangosteen",
  ကြက်မောက်: "Rambutan",
  ကြက်မောက်သီး: "Rambutan",
  နဂါးမောက်: "Dragon fruit",
  နဂါးမောက်သီး: "Dragon fruit",
  စတော်ဘယ်ရီ: "Strawberry",
  စပါး: "Rice",
  ဆန်: "Rice",
  ပြောင်း: "Maize",
  ပြောင်းဖူး: "Maize",
  ပဲတီစိမ်း: "Mung bean",
  မတ်ပဲ: "Vigna mungo",
  ကုလားပဲ: "Chickpea",
  မြေပဲ: "Peanut",
  နှမ်း: "Sesame",
  ပဲစင်းငုံ: "Pigeon pea",
  ခရမ်းချဉ်: "Tomato",
  ခရမ်းချဉ်သီး: "Tomato",
  ခရမ်းသီး: "Eggplant",
  အာလူး: "Potato",
  ကြက်သွန်နီ: "Onion",
  ကြက်သွန်ဖြူ: "Garlic",
  ငရုတ်: "Chili pepper",
  ငရုတ်သီး: "Chili pepper",
  သခွား: "Cucumber",
  သခွားသီး: "Cucumber",
  ဖရုံ: "Pumpkin",
  ဖရုံသီး: "Pumpkin",
  မုန်လာဥနီ: "Carrot",
  ဂေါ်ဖီ: "Cabbage",
};

export function resolvePlantQuery(query: string): string {
  const term = plantQuerySchema
    .parse(query)
    .normalize("NFC")
    .replace(/[\u200B-\u200D\uFEFF]/g, "");
  const compact = term.replace(/\s/g, "");
  return myanmarPlants[compact] ?? myanmarPlants[compact.replace(/(?:အပင်|ပင်)$/, "")] ?? term;
}

async function translateMyanmarPlant(term: string, signal: AbortSignal): Promise<string | null> {
  const url = new URL("https://my.wikipedia.org/w/api.php");
  const params = {
    action: "query",
    format: "json",
    origin: "*",
    generator: "search",
    gsrsearch: term,
    gsrlimit: "5",
    prop: "langlinks",
    lllang: "en",
    lllimit: "5",
  };
  Object.entries(params).forEach(([key, value]) => url.searchParams.set(key, value));
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error("Picture search unavailable");
  const result = z
    .object({
      query: z
        .object({
          pages: z.record(
            z.string(),
            z.object({
              index: z.number().optional(),
              langlinks: z.array(z.object({ "*": z.string() })).optional(),
            }),
          ),
        })
        .optional(),
    })
    .parse(await response.json());
  const page = Object.values(result.query?.pages ?? {})
    .sort((a, b) => (a.index ?? 99) - (b.index ?? 99))
    .find((page) => page.langlinks?.length);
  return page?.langlinks?.[0]?.["*"] ?? null;
}

export function plantPicturesFromResponse(data: unknown): PlantPicture[] {
  const parsed = z
    .object({ query: z.object({ pages: z.record(z.string(), pageSchema) }).optional() })
    .parse(data);
  return Object.values(parsed.query?.pages ?? {})
    .sort((a, b) => (a.index ?? 99) - (b.index ?? 99))
    .filter(
      (page) =>
        page.thumbnail &&
        /\b(fruit|plant|crop|vegetable|tree|seed|grain|legume|flowering|cereal|edible)\b/i.test(
          page.extract ?? "",
        ),
    )
    .flatMap((page) =>
      page.thumbnail
        ? [
            {
              id: page.pageid,
              name: page.title,
              description: page.extract ?? "",
              image: page.thumbnail.source,
              source: page.fullurl,
            },
          ]
        : [],
    )
    .slice(0, 4);
}

export async function searchPlantPictures(
  query: string,
  signal: AbortSignal,
): Promise<PlantPicture[]> {
  let term = resolvePlantQuery(query);
  if (/[\u1000-\u109F\uAA60-\uAA7F]/.test(term)) {
    const translated = await translateMyanmarPlant(term, signal);
    if (!translated) return [];
    term = translated;
  }
  const url = new URL("https://en.wikipedia.org/w/api.php");
  const params = {
    action: "query",
    format: "json",
    origin: "*",
    generator: "search",
    gsrsearch: term,
    gsrlimit: "10",
    prop: "pageimages|extracts|info",
    piprop: "thumbnail",
    pithumbsize: "500",
    exintro: "1",
    explaintext: "1",
    exchars: "500",
    inprop: "url",
  };
  Object.entries(params).forEach(([key, value]) => url.searchParams.set(key, value));
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error("Picture search unavailable");
  return plantPicturesFromResponse(await response.json());
}
