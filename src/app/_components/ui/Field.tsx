import type { ComponentProps, ReactNode } from "react";
import { cx } from "./cx";

const CONTROL =
  "rounded-lg border border-line-strong bg-background text-foreground transition-colors placeholder:text-faint hover:border-faint focus-visible:border-accent focus-visible:outline-1 focus-visible:outline-offset-0 disabled:cursor-not-allowed disabled:opacity-50";

const SIZES = {
  sm: "h-7 px-2 text-xs pointer-coarse:h-9",
  md: "h-8 px-2.5 text-ui pointer-coarse:h-10",
};

type Sized<T> = Omit<T, "size"> & { size?: keyof typeof SIZES };

export function Input({
  size = "md",
  className,
  ...props
}: Sized<ComponentProps<"input">>) {
  return <input className={cx(CONTROL, SIZES[size], className)} {...props} />;
}

export function Select({
  size = "md",
  className,
  ...props
}: Sized<ComponentProps<"select">>) {
  return (
    <select
      className={cx(CONTROL, SIZES[size], "pr-1", className)}
      {...props}
    />
  );
}

/** A label above its control, with an optional hint below. */
export function Field({
  label,
  htmlFor,
  hint,
  className,
  children,
}: {
  label: ReactNode;
  htmlFor: string;
  hint?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cx("flex flex-col gap-1.5", className)}>
      <label htmlFor={htmlFor} className="text-ui font-medium">
        {label}
      </label>
      {children}
      {hint && <p className="text-muted text-xs">{hint}</p>}
    </div>
  );
}

export function Checkbox({
  className,
  children,
  ...props
}: ComponentProps<"input">) {
  return (
    <label
      className={cx(
        "flex cursor-pointer items-start gap-2 has-disabled:cursor-not-allowed has-disabled:opacity-60",
        className,
      )}
    >
      <input type="checkbox" className="mt-0.5 size-4 shrink-0" {...props} />
      <span>{children}</span>
    </label>
  );
}
