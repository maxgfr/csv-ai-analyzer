"use client";

import {
  Check,
  Monitor,
  Moon,
  Palette as PaletteIcon,
  Sun,
} from "lucide-react";
import { PALETTES } from "~/lib/palettes";
import { useTheme, type ThemeMode } from "~/lib/theme";
import { Popover } from "./ui/Popover";

const MODES: { value: ThemeMode; icon: typeof Sun; label: string }[] = [
  { value: "light", icon: Sun, label: "Light" },
  { value: "auto", icon: Monitor, label: "System" },
  { value: "dark", icon: Moon, label: "Dark" },
];

/** Half the light accent, half the dark one, whatever theme is applied. */
function Swatch({ palette }: { palette: string }) {
  return (
    <span
      data-palette={palette}
      aria-hidden="true"
      className="border-line-strong flex size-5 shrink-0 overflow-hidden rounded-full border"
    >
      <span className="w-1/2 bg-(--accent-light)" />
      <span className="w-1/2 bg-(--accent-dark)" />
    </span>
  );
}

export function PaletteButtons({ className }: { className?: string }) {
  const { palette, setPalette } = useTheme();
  return (
    <div role="group" aria-label="Color theme" className={className}>
      {PALETTES.map(({ id, name }) => (
        <button
          key={id}
          type="button"
          aria-label={`${name} theme`}
          aria-pressed={palette === id}
          onClick={() => setPalette(id)}
          className="text-ui hover:bg-hover aria-pressed:bg-accent-soft flex h-8 items-center gap-2.5 rounded-lg px-2 text-left font-medium transition-colors pointer-coarse:h-10"
        >
          <Swatch palette={id} />
          <span className="flex-1">{name}</span>
          {palette === id && (
            <Check className="text-accent size-3.5" aria-hidden="true" />
          )}
        </button>
      ))}
    </div>
  );
}

/** Light or dark, and the color theme. */
export function ThemePicker() {
  const { mode, setMode } = useTheme();
  return (
    <Popover
      label="Theme"
      icon={<PaletteIcon aria-hidden="true" />}
      className="w-60"
    >
      {() => (
        <>
          <div
            role="group"
            aria-label="Light or dark"
            className="bg-selected flex rounded-lg p-0.5"
          >
            {MODES.map(({ value, icon: Icon, label }) => (
              <button
                key={value}
                type="button"
                aria-label={`Switch to ${label} theme`}
                aria-pressed={mode === value}
                onClick={() => setMode(value)}
                className="text-muted hover:text-foreground aria-pressed:bg-background aria-pressed:text-foreground flex h-7 flex-1 items-center justify-center gap-1.5 rounded-md text-xs font-medium transition-colors pointer-coarse:h-9"
              >
                <Icon className="size-3.5" aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>
          <PaletteButtons className="mt-2 flex flex-col gap-0.5" />
        </>
      )}
    </Popover>
  );
}
