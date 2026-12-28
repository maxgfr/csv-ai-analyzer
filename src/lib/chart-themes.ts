import type { ChartTheme } from "csv-charts-ai/charts";
import type { Palette } from "./palettes";

/**
 * Series colors, in an order where neighbours stay apart for color-blind
 * readers, the last one and the first one included. The two modes have their own
 * steps of the same hues. Written in hex: the exported images keep them as is.
 */
const LIGHT_SERIES = [
  "#257de0",
  "#f47230",
  "#00b894",
  "#f2a600",
  "#ee7fac",
  "#008a17",
  "#6a4ce2",
  "#ec4647",
];
const DARK_SERIES = [
  "#338ced",
  "#e76624",
  "#00a888",
  "#d28e05",
  "#e24d8b",
  "#0aac23",
  "#9887ef",
  "#eb6263",
];

/** Where each theme starts in the series, so that its charts match it. */
const FIRST_SERIES: Record<Palette, number> = {
  cobalt: 0,
  clay: 1,
  berry: 4,
  forest: 5,
  graphite: 0,
};

const SHARED = { uniformBars: true, background: "transparent" };
const DARK: ChartTheme = {
  ...SHARED,
  colors: DARK_SERIES,
  cardBackground: "#0f1218",
  border: "#262a33",
  text: "#ecedf1",
  textMuted: "#a6aab4",
  textDimmed: "#8f949f",
  gridStroke: "#2a2e38",
  tooltipBackground: "#171a21",
  tooltipBorder: "1px solid #3b404c",
  accentPrimary: "#338ced",
  accentSecondary: "#e76624",
  accentSuccess: "#a6aab4",
  accentDanger: "#eb6263",
};
const LIGHT: ChartTheme = {
  ...SHARED,
  colors: LIGHT_SERIES,
  cardBackground: "#fafafc",
  border: "#e2e4ea",
  text: "#191b22",
  textMuted: "#535762",
  textDimmed: "#666a76",
  gridStroke: "#e9ebf0",
  tooltipBackground: "#ffffff",
  tooltipBorder: "1px solid #c8ccd6",
  accentPrimary: "#257de0",
  accentSecondary: "#f47230",
  accentSuccess: "#535762",
  accentDanger: "#ec4647",
};

export function chartTheme(
  mode: "light" | "dark",
  palette: Palette,
): ChartTheme {
  const base = mode === "light" ? LIGHT : DARK;
  const start = FIRST_SERIES[palette];
  const colors = [...base.colors.slice(start), ...base.colors.slice(0, start)];
  return { ...base, colors, accentPrimary: colors[0]! };
}

/** Each color of a dark chart, with the light one that stands for it on paper. */
export const DARK_TO_LIGHT: [string, string][] = [
  ...DARK_SERIES.map((dark, i): [string, string] => [dark, LIGHT_SERIES[i]!]),
  ...(
    ["text", "textMuted", "textDimmed", "gridStroke", "cardBackground"] as const
  ).map((key): [string, string] => [DARK[key], LIGHT[key]]),
];
