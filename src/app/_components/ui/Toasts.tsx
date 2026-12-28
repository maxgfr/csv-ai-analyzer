"use client";

import type { CSSProperties } from "react";
import { Toaster } from "sonner";
import { useTheme } from "~/lib/theme";

/**
 * Messages about what just happened, clear of the controls at the bottom of a
 * view: the pages of the table and, on a phone, the chat field. What is still
 * going on is shown where it happens, not here.
 */
export function Toasts() {
  const { resolved } = useTheme();
  return (
    <Toaster
      theme={resolved}
      position="bottom-center"
      offset={56}
      mobileOffset={{ bottom: 230, left: 12, right: 12 }}
      style={
        {
          "--normal-bg": "var(--raised)",
          "--normal-border": "var(--line-strong)",
          "--normal-text": "var(--foreground)",
          "--border-radius": "10px",
          fontFamily: "inherit",
        } as CSSProperties
      }
      toastOptions={{
        classNames: {
          description: "text-muted!",
          success: "[&_[data-icon]]:text-success",
          warning: "[&_[data-icon]]:text-warning",
          error: "[&_[data-icon]]:text-danger",
        },
      }}
    />
  );
}
