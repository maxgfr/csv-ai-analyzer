import type { KeyboardEvent, ReactNode } from "react";
import { cx } from "./cx";

export interface TabItem<Id extends string> {
  id: Id;
  label: string;
  icon?: ReactNode;
  /** Shown after the label, not part of the tab's name. */
  badge?: ReactNode;
  className?: string;
}

/**
 * A row of tabs. Tab `x` controls the element with the id `${idPrefix}-panel-x`,
 * or `${idPrefix}-panel` when one panel shows them all.
 */
export function Tabs<Id extends string>({
  label,
  idPrefix,
  tabs,
  active,
  onChange,
  singlePanel = false,
  className,
}: {
  label: string;
  idPrefix: string;
  tabs: TabItem<Id>[];
  active: Id;
  onChange: (id: Id) => void;
  singlePanel?: boolean;
  className?: string;
}) {
  // Arrow keys move between the tabs that are on screen, as in the ARIA pattern
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    const shown = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]'),
    ).filter((tab) => tab.offsetParent !== null);
    const index = shown.indexOf(document.activeElement as HTMLElement);
    if (index < 0) return;
    event.preventDefault();
    const next = shown[(index + step + shown.length) % shown.length]!;
    next.focus();
    next.click();
  };
  return (
    <div
      role="tablist"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={cx("flex items-center gap-0.5", className)}
    >
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          role="tab"
          id={`${idPrefix}-tab-${tab.id}`}
          aria-label={tab.label}
          aria-selected={active === tab.id}
          aria-controls={
            singlePanel ? `${idPrefix}-panel` : `${idPrefix}-panel-${tab.id}`
          }
          tabIndex={active === tab.id ? 0 : -1}
          onClick={() => onChange(tab.id)}
          className={cx(
            "text-ui text-muted hover:text-foreground aria-selected:bg-accent-soft aria-selected:text-accent inline-flex h-7 items-center gap-1.5 rounded-lg px-2 font-medium transition-colors sm:px-2.5 pointer-coarse:h-9 [&_svg]:size-3.5 [&_svg]:max-sm:hidden",
            tab.className,
          )}
        >
          {tab.icon}
          {tab.label}
          {tab.badge}
        </button>
      ))}
    </div>
  );
}

/** Two or more exclusive choices that change what is shown just below. */
export function Segmented<Value extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: Value; label: string; count?: number }[];
  value: Value;
  onChange: (value: Value) => void;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="bg-selected flex flex-wrap rounded-lg p-0.5"
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className="text-muted hover:text-foreground aria-pressed:bg-background aria-pressed:text-foreground h-6 rounded-md px-2 text-xs font-medium transition-colors pointer-coarse:h-8"
        >
          {option.label}
          {option.count !== undefined && (
            <span className="ml-1.5 font-normal tabular-nums">
              {option.count}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}
