/** The color themes. Their colors are in src/styles/globals.css, by `data-palette`. */
export const PALETTES = [
  { id: "cobalt", name: "Cobalt" },
  { id: "forest", name: "Forest" },
  { id: "clay", name: "Clay" },
  { id: "berry", name: "Berry" },
  { id: "graphite", name: "Graphite" },
] as const;

export type Palette = (typeof PALETTES)[number]["id"];

export const DEFAULT_PALETTE: Palette = "cobalt";

export const isPalette = (value: unknown): value is Palette =>
  PALETTES.some(({ id }) => id === value);
