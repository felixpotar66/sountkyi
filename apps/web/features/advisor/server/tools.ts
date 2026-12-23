import { tool } from "ai";
import { z } from "zod";
import type { z as zod } from "zod";
import { soilUrl, parseSoil } from "@/features/farming/lib/soil-moisture";
import { buildChatTools } from "@/features/chat/server/data-tools";
import { requestSchema } from "../validation";
import { fetchExternal } from "./limits";

interface AdvisorToolsOptions {
  /** Incoming request; external tool fetches abort with its signal. */
  request: Request;
  /** Parsed advisor request body; farmObservations reads the selected farm. */
  input: zod.infer<typeof requestSchema>;
}

/**
 * Builds the advisor evidence tools bound to one request: NASA POWER field
 * observations (from Nasa2) plus SountKyi's national forecast, price and crop
 * recommendation tools. The Nasa2 article-search tools (officialSources,
 * greenwaySources) are intentionally not included.
 */
export function buildAdvisorTools({ request, input }: AdvisorToolsOptions) {
  return {
    ...buildChatTools(),
    farmObservations: tool({
      description:
        "Read dated historical NASA POWER soil wetness, rainfall and temperature observations for the currently selected field. Not a forecast or official warning.",
      inputSchema: z.object({}).strict(),
      execute: async () => {
        const farm = input.farm;
        if (!farm)
          return {
            status: "unavailable",
            reason: "No field selected",
          };
        const query = soilUrl(farm.lat, farm.lon);
        const source = "https://power.larc.nasa.gov/";
        try {
          const fetched = await fetchExternal(query, {}, request.signal);
          if (!fetched.ok) return { status: "unavailable", source };
          const days = parseSoil(await fetched.json()).slice(-7);
          return {
            status: days.length ? "available" : "unavailable",
            district: farm.district,
            observationType:
              "NASA POWER GEOS model historical daily estimates; coarse grid, not SMAP or direct field measurement",
            retrievedAt: new Date().toISOString(),
            source,
            wetnessUnits: "dimensionless 0–1 index",
            days,
          };
        } catch {
          return { status: "unavailable", source };
        }
      },
    }),
  };
}
