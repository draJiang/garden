export const HIGHLIGHT_COLORS = ["blue", "green", "amber", "rose"] as const;
export type HighlightColor = (typeof HIGHLIGHT_COLORS)[number];
export const DEFAULT_HIGHLIGHT_COLOR: HighlightColor = "amber";
export type ColorScheme = "light" | "dark";

export interface HighlightColorSwatch {
  fill: string;
  border: string;
  check: string;
}

export interface HighlightColorMeta {
  id: HighlightColor;
  label: string;
  swatch: Record<ColorScheme, HighlightColorSwatch>;
  marker: Record<ColorScheme, string>;
  bar: Record<ColorScheme, string>;
}

const HIGHLIGHT_COLOR_SET = new Set<string>(HIGHLIGHT_COLORS);

const LIGHT_AMBER_MARKER_INK = "#f8ebb5";

export const HIGHLIGHT_COLOR_PALETTE: Record<HighlightColor, HighlightColorMeta> = {
  blue: {
    id: "blue",
    label: "Blue",
    swatch: {
      light: { fill: "#dceafe", border: "#2563eb", check: "#171717" },
      dark: { fill: "#1e3352", border: "#60a5fa", check: "#f5f5f5" },
    },
    marker: {
      light: "#dceafe",
      dark: "#1e3352",
    },
    bar: {
      light: "#2563eb",
      dark: "#60a5fa",
    },
  },
  green: {
    id: "green",
    label: "Green",
    swatch: {
      light: { fill: "#d8f5e3", border: "#15803d", check: "#171717" },
      dark: { fill: "#1a3827", border: "#4ade80", check: "#f5f5f5" },
    },
    marker: {
      light: "#d8f5e3",
      dark: "#1a3827",
    },
    bar: {
      light: "#15803d",
      dark: "#4ade80",
    },
  },
  amber: {
    id: "amber",
    label: "Amber",
    swatch: {
      light: { fill: "#fbecc4", border: "#b45309", check: "#171717" },
      dark: { fill: "#3b2c15", border: "#fbbf24", check: "#f5f5f5" },
    },
    marker: {
      light: LIGHT_AMBER_MARKER_INK,
      dark: "#574315",
    },
    bar: {
      light: "#f59e0b",
      dark: "#fbbf24",
    },
  },
  rose: {
    id: "rose",
    label: "Rose",
    swatch: {
      light: { fill: "#fce0e5", border: "#be123c", check: "#171717" },
      dark: { fill: "#3e1d28", border: "#fb7185", check: "#f5f5f5" },
    },
    marker: {
      light: "#fce0e5",
      dark: "#3e1d28",
    },
    bar: {
      light: "#be123c",
      dark: "#fb7185",
    },
  },
};

export function isHighlightColor(value: unknown): value is HighlightColor {
  return typeof value === "string" && HIGHLIGHT_COLOR_SET.has(value);
}

export function highlightColorOf(value: unknown): HighlightColor {
  return isHighlightColor(value) ? value : DEFAULT_HIGHLIGHT_COLOR;
}

export function highlightColorLabel(color: HighlightColor): string {
  return HIGHLIGHT_COLOR_PALETTE[color].label;
}

export function highlightMarkerInk(
  color: HighlightColor,
  scheme: ColorScheme,
): string {
  return HIGHLIGHT_COLOR_PALETTE[color].marker[scheme];
}

export function highlightBarColor(
  color: unknown,
  scheme: ColorScheme,
): string {
  return HIGHLIGHT_COLOR_PALETTE[highlightColorOf(color)].bar[scheme];
}
