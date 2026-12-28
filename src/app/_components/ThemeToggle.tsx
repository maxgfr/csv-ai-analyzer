"use client";

import { Sun, Moon, Monitor } from "lucide-react";
import { useTheme, type ThemeMode } from "~/lib/theme";

const modes: { value: ThemeMode; icon: typeof Sun; label: string }[] = [
  { value: "light", icon: Sun, label: "Light" },
  { value: "auto", icon: Monitor, label: "System" },
  { value: "dark", icon: Moon, label: "Dark" },
];

export function ThemeToggle() {
  const { mode, setMode } = useTheme();

  return (
    <div
      role="group"
      aria-label="Theme"
      className="border-line flex shrink-0 items-center rounded-lg border p-0.5"
    >
      {modes.map(({ value, icon: Icon, label }) => (
        <button
          key={value}
          type="button"
          onClick={() => setMode(value)}
          className="text-faint hover:text-foreground aria-pressed:bg-selected aria-pressed:text-foreground flex size-6 items-center justify-center rounded-md transition-colors pointer-coarse:size-8"
          title={label}
          aria-label={`Switch to ${label} theme`}
          aria-pressed={mode === value}
        >
          <Icon className="size-3.5" aria-hidden="true" />
        </button>
      ))}
    </div>
  );
}
