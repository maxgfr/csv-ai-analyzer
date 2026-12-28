"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useFocusTrap } from "~/lib/use-focus-trap";
import { IconButton } from "./Button";
import { cx } from "./cx";

/**
 * A modal dialog. Mount it to open it: Escape, the close button and a click
 * outside call `onClose`. Only its content scrolls, so the footer never moves.
 */
export function Dialog({
  title,
  closeLabel = "Close",
  onClose,
  header,
  footer,
  className,
  children,
}: {
  title: string;
  closeLabel?: string;
  onClose: () => void;
  /** Under the title, above the scrolling content. */
  header?: ReactNode;
  footer?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const titleId = useId();
  const ref = useRef<HTMLDivElement>(null);
  useFocusTrap(ref, true);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // Only this dialog: a fullscreen view under it stays open
      e.stopPropagation();
      onClose();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return createPortal(
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/60 p-3 sm:p-6"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={cx(
          "animate-appear border-line-strong bg-raised flex max-h-full w-full flex-col overflow-hidden rounded-xl border",
          className,
        )}
      >
        <div className="border-line shrink-0 border-b py-3 pr-3 pl-5">
          <div className="flex items-center justify-between gap-3">
            <h2 id={titleId} className="min-w-0 truncate font-semibold">
              {title}
            </h2>
            <IconButton label={closeLabel} onClick={onClose}>
              <X aria-hidden="true" />
            </IconButton>
          </div>
          {header}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-5">{children}</div>
        {footer && (
          <div className="border-line flex shrink-0 flex-wrap items-center gap-2 border-t px-5 py-3">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
