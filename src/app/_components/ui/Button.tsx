import { Loader2 } from "lucide-react";
import type { ComponentProps } from "react";
import { cx } from "./cx";

const VARIANTS = {
  primary:
    "border-transparent bg-primary text-primary-foreground hover:opacity-88",
  secondary:
    "border-line-strong bg-background text-foreground hover:bg-hover [&_svg]:text-muted",
  ghost:
    "border-transparent max-sm:px-2 text-muted hover:bg-hover hover:text-foreground aria-expanded:bg-accent-soft aria-expanded:text-accent aria-pressed:text-accent",
  danger:
    "border-transparent text-muted hover:bg-danger-soft hover:text-danger",
};

const SIZES = {
  sm: "h-7 px-2 text-xs pointer-coarse:h-9",
  md: "h-8 px-3 text-ui pointer-coarse:h-10",
  lg: "h-10 px-4 text-sm",
};

const ICON_SIZES = {
  sm: "size-7 pointer-coarse:size-9",
  md: "size-8 pointer-coarse:size-9",
  lg: "size-10",
};

const BASE =
  "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border font-medium whitespace-nowrap transition-[background-color,color,opacity] duration-150 disabled:pointer-events-none disabled:opacity-45 [&_svg]:size-3.5 [&_svg]:shrink-0";

interface ButtonProps extends ComponentProps<"button"> {
  variant?: keyof typeof VARIANTS;
  size?: keyof typeof SIZES;
  /** Shows a spinner in place of the icon; give the button its busy label too. */
  loading?: boolean;
  icon?: React.ReactNode;
}

export function Button({
  variant = "secondary",
  size = "md",
  loading = false,
  icon,
  className,
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type="button"
      className={cx(BASE, VARIANTS[variant], SIZES[size], className)}
      {...props}
    >
      {loading ? <Loader2 className="animate-spin" aria-hidden="true" /> : icon}
      {children}
    </button>
  );
}

interface IconButtonProps extends ComponentProps<"button"> {
  /** Name of the action: read aloud, and shown on hover. */
  label: string;
  variant?: keyof typeof VARIANTS;
  size?: keyof typeof ICON_SIZES;
}

export function IconButton({
  label,
  variant = "ghost",
  size = "sm",
  className,
  ...props
}: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cx(BASE, VARIANTS[variant], ICON_SIZES[size], className)}
      {...props}
    />
  );
}
