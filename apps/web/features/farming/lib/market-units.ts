import type { MarketReference } from "../types";

/**
 * Cross-crop price comparability.
 *
 * Market references are stored in their published unit (viss, basket, ton) and
 * displayed verbatim; comparing crops across different units needs a
 * normalization layer. Only conversions already documented in this app are
 * used: 1 viss = 1.63293 kg (see features/agromind/lib/priceUnits.ts, from the
 * imported viss conversion). Basket sizes vary by crop and market and have no
 * standard conversion, so basket prices are NEVER normalized — the caller must
 * show them with their own unit and a not-directly-comparable note.
 */
export const KGS_PER_VISS = 1.63293;

export interface NormalizedTonneRange {
  min: number;
  max: number;
}

/** MMK price range normalized to MMK/tonne, or null when no honest conversion exists. */
export function normalizePriceRangeToTonne(ref: MarketReference): NormalizedTonneRange | null {
  if (ref.currency !== "MMK") return null;
  if (ref.unit === "ton") return { min: ref.priceMin, max: ref.priceMax };
  if (ref.unit === "viss") {
    return {
      min: (ref.priceMin / KGS_PER_VISS) * 1000,
      max: (ref.priceMax / KGS_PER_VISS) * 1000,
    };
  }
  return null; // basket: no standard conversion
}

/** True when the reference's unit can be normalized for cross-crop comparison. */
export function isComparableUnit(unit: MarketReference["unit"]): boolean {
  return unit === "viss" || unit === "ton";
}
