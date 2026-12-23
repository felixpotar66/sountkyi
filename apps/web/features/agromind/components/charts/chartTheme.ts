import type { CSSProperties } from "react";

export const CHART_COLORS = {
  forest: "var(--accent)",
  green: "var(--agri)",
  sage: "var(--water)",
  lightSage: "var(--panel-3)",
  harvest: "var(--hazard)",
  cream: "var(--panel-2)",
  grid: "var(--line)",
  axis: "var(--muted)",
  ink: "var(--ink-strong)",
};

export const chartTooltipStyle: CSSProperties = {
  borderRadius: 6,
  border: "1px solid var(--line)",
  background: "var(--card)",
  boxShadow: "var(--farm-shadow)",
  fontSize: 12,
  padding: "10px 12px",
};

export const chartTooltipLabelStyle: CSSProperties = {
  color: CHART_COLORS.ink,
  fontWeight: 600,
  marginBottom: 4,
};

export const chartLegendStyle: CSSProperties = {
  color: CHART_COLORS.axis,
  fontSize: 11,
  paddingTop: 10,
};
