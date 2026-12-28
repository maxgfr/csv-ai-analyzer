"use client";

import { useState, useEffect, useRef } from "react";
import { useFocusTrap } from "~/lib/use-focus-trap";
import { Maximize2, Minimize2 } from "lucide-react";
import { IconButton } from "./ui/Button";
import { cx } from "./ui/cx";

interface FullscreenCardProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * Content with a button, in its top right corner, that opens it over the whole
 * screen. The content leaves room for the button (`pr-11` on its first row).
 */
export function FullscreenCard({
  children,
  className = "",
}: FullscreenCardProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useFocusTrap(containerRef, isFullscreen);

  useEffect(() => {
    if (!isFullscreen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsFullscreen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [isFullscreen]);

  // Always render the same tree structure so children keep their React identity
  // and never lose state. We toggle CSS classes instead of using a portal.
  return (
    <div
      ref={containerRef}
      role={isFullscreen ? "dialog" : undefined}
      aria-modal={isFullscreen || undefined}
      aria-label={isFullscreen ? "Fullscreen view" : undefined}
      data-fullscreen={isFullscreen || undefined}
      className={cx(
        "group flex flex-col",
        isFullscreen
          ? "bg-background fixed inset-0 z-[100] overflow-auto"
          : `relative ${className}`,
      )}
    >
      <IconButton
        label={isFullscreen ? "Exit Fullscreen" : "Enter Fullscreen"}
        onClick={() => setIsFullscreen(!isFullscreen)}
        className="absolute top-2.5 right-2 z-20"
      >
        {isFullscreen ? (
          <Minimize2 aria-hidden="true" />
        ) : (
          <Maximize2 aria-hidden="true" />
        )}
      </IconButton>
      {children}
    </div>
  );
}
