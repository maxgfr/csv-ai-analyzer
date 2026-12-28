"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useState,
} from "react";

import { DEFAULT_PALETTE, isPalette, type Palette } from "./palettes";

export type ThemeMode = "light" | "dark" | "auto";

const THEME_MODES: readonly ThemeMode[] = ["light", "dark", "auto"];
const isThemeMode = (value: unknown): value is ThemeMode =>
  THEME_MODES.includes(value as ThemeMode);

interface ThemeContextValue {
  mode: ThemeMode;
  resolved: "light" | "dark";
  setMode: (mode: ThemeMode) => void;
  palette: Palette;
  setPalette: (palette: Palette) => void;
}

/**
 * localStorage key, named after the app: the old address, maxgfr.github.io, is
 * one origin for all the account's project pages. The anti-flash script in layout.tsx reads
 * the same key, then the legacy one.
 */
export const THEME_STORAGE_KEY = "csv-ai-analyzer:theme";
/** The color theme, next to the light or dark mode. Read by the same script. */
export const PALETTE_STORAGE_KEY = "csv-ai-analyzer:palette";
/** The localStorage key older versions used. */
export const LEGACY_THEME_KEY = "csv-ai-theme";

/** Saved theme, migrating the key older versions used. */
function loadThemeMode(): ThemeMode {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (isThemeMode(stored)) return stored;
    const legacy = window.localStorage.getItem(LEGACY_THEME_KEY);
    if (isThemeMode(legacy)) {
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, legacy);
        window.localStorage.removeItem(LEGACY_THEME_KEY);
      } catch {
        // Full: the old key keeps the choice until the move succeeds
      }
      return legacy;
    }
  } catch {
    // Storage blocked: follow the system preference
  }
  return "auto";
}

function loadPalette(): Palette {
  try {
    const stored = window.localStorage.getItem(PALETTE_STORAGE_KEY);
    if (isPalette(stored)) return stored;
  } catch {
    // Storage blocked: keep the default theme
  }
  return DEFAULT_PALETTE;
}

const ThemeContext = createContext<ThemeContextValue>({
  mode: "auto",
  resolved: "dark",
  setMode: () => {},
  palette: DEFAULT_PALETTE,
  setPalette: () => {},
});

function resolveTheme(mode: ThemeMode, systemDark: boolean): "light" | "dark" {
  if (mode === "auto") return systemDark ? "dark" : "light";
  return mode;
}

function applyTheme(resolved: "light" | "dark") {
  const html = document.documentElement;
  html.classList.toggle("dark", resolved === "dark");
  html.classList.toggle("light", resolved === "light");
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  // Start like the server render ("auto", dark), then read the browser before
  // paint: the landing is pre-rendered, so the first client render must match it
  const [mode, setModeState] = useState<ThemeMode>("auto");
  const [palette, setPaletteState] = useState<Palette>(DEFAULT_PALETTE);
  const [systemDark, setSystemDark] = useState(true);
  useLayoutEffect(() => {
    setModeState(loadThemeMode());
    setPaletteState(loadPalette());
    setSystemDark(window.matchMedia("(prefers-color-scheme: dark)").matches);
  }, []);

  const resolved = resolveTheme(mode, systemDark);

  const setMode = useCallback((next: ThemeMode) => {
    setModeState(next);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Storage blocked: the choice lasts for this page only
    }
  }, []);

  const setPalette = useCallback((next: Palette) => {
    setPaletteState(next);
    document.documentElement.dataset.palette = next;
    try {
      window.localStorage.setItem(PALETTE_STORAGE_KEY, next);
    } catch {
      // Storage blocked: the choice lasts for this page only
    }
  }, []);

  // Listen for system preference changes
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const handler = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener("change", handler);
    return () => mq.removeEventListener("change", handler);
  }, []);

  // Apply class to <html> whenever resolved theme changes
  useEffect(() => {
    applyTheme(resolved);
  }, [resolved]);

  return (
    <ThemeContext.Provider
      value={{ mode, resolved, setMode, palette, setPalette }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
