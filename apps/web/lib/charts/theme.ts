import type { MapTheme } from "@/lib/data/types";

export const CHART_PALETTE = {
  dark: {
    text: "#A9B6B0",
    faint: "#8C9B95",
    ink: "#E3EAE6",
    grid: "rgba(148,163,184,0.12)",
    axis: "#3A4656",
    tooltipBg: "#151B1A",
    tooltipBorder: "#43534C",
    accent: "#C0EF78",
    agri: "#53CE99",
    agriStrong: "#77DEAE",
    hazard: "#F1B467",
    hazardStrong: "#FBBF24",
    water: "#62C8FA",
    critical: "#F87171",
    neutral: "#64748B",
    panel: "#151B1A",
  },
  light: {
    text: "#506158",
    faint: "#66756E",
    ink: "#213029",
    grid: "rgba(51,65,85,0.12)",
    axis: "#C3CFDC",
    tooltipBg: "#FFFFFF",
    tooltipBorder: "#B4C0CE",
    accent: "#3B681B",
    agri: "#1F7A5C",
    agriStrong: "#166149",
    hazard: "#B45309",
    hazardStrong: "#92400E",
    water: "#036E9D",
    critical: "#B91C1C",
    neutral: "#94A3B8",
    panel: "#FFFFFF",
  },
} as const;

export function chartTheme(theme: MapTheme) {
  return CHART_PALETTE[theme];
}

export function baseTooltip(theme: MapTheme) {
  const c = CHART_PALETTE[theme];
  return {
    backgroundColor: c.tooltipBg,
    borderColor: c.tooltipBorder,
    borderWidth: 1,
    padding: [8, 10] as [number, number],
    textStyle: { color: c.ink, fontSize: 11 },
    extraCssText: "border-radius:6px;box-shadow:0 10px 30px rgba(0,0,0,.35);",
  };
}
