export type WeightUnit = "viss" | "kg";

export const VISS_IN_KG = 1.63293;
export const KG_IN_VISS = 0.6124;
export const VISS_PER_TONNE = 612.4;
export const CANONICAL_PRICE_UNIT = "MMK/kg";

export const WEIGHT_UNIT_OPTIONS: {
  id: WeightUnit;
  label: string;
  shortLabel: string;
}[] = [
  { id: "viss", label: "Viss (ပိဿာ)", shortLabel: "MMK/viss" },
  { id: "kg", label: "Kilogram (kg)", shortLabel: "MMK/kg" },
];

export function toCanonicalPricePerKg(
  value: number,
  sourceUnit: "MMK / tonne" | "MMK / kg",
): number {
  return sourceUnit === "MMK / kg" ? value : value / 1000;
}

export function pricePerKgToDisplay(valuePerKg: number, unit: WeightUnit): number {
  return unit === "kg" ? valuePerKg : valuePerKg * VISS_IN_KG;
}

export function weightUnitShort(unit: WeightUnit): string {
  return unit === "kg" ? "MMK/kg" : "MMK/viss";
}

export function weightUnitLabel(unit: WeightUnit): string {
  return unit === "kg" ? "MMK / kg" : "MMK / viss";
}

export function weightUnitName(unit: WeightUnit): string {
  return unit === "kg" ? "Kilogram (kg)" : "Viss (ပိဿာ)";
}

const PRICE_FORMATTER = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 0,
});

export function formatPriceInUnit(valuePerKg: number, unit: WeightUnit): string {
  return PRICE_FORMATTER.format(pricePerKgToDisplay(valuePerKg, unit));
}

export function formatPriceWithUnit(valuePerKg: number, unit: WeightUnit): string {
  return `${formatPriceInUnit(valuePerKg, unit)} ${weightUnitShort(unit)}`;
}

export function formatAxisPrice(value: number): string {
  if (Math.abs(value) >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(2)}M`;
  }

  if (Math.abs(value) >= 1_000) {
    return `${(value / 1_000).toFixed(1)}k`;
  }

  return `${Math.round(value)}`;
}
