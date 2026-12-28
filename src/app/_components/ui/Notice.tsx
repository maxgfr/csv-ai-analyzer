import { CircleAlert, Info, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { cx } from "./cx";

const TONES = {
  info: { box: "bg-panel border-line", icon: "text-muted", Icon: Info },
  warning: {
    box: "bg-warning-soft border-transparent",
    icon: "text-warning",
    Icon: TriangleAlert,
  },
  danger: {
    box: "bg-danger-soft border-transparent",
    icon: "text-danger",
    Icon: CircleAlert,
  },
};

/** A message that stays next to what it is about. */
export function Notice({
  tone = "info",
  title,
  role,
  action,
  className,
  children,
}: {
  tone?: keyof typeof TONES;
  title?: ReactNode;
  role?: "alert" | "status";
  action?: ReactNode;
  className?: string;
  children?: ReactNode;
}) {
  const { box, icon, Icon } = TONES[tone];
  return (
    <div
      role={role}
      className={cx(
        "text-ui flex items-start gap-2.5 rounded-lg border px-3 py-2.5",
        box,
        className,
      )}
    >
      <Icon className={cx("mt-0.5 size-4 shrink-0", icon)} aria-hidden="true" />
      <div className="min-w-0 flex-1 wrap-anywhere">
        {title && <p className="font-medium">{title}</p>}
        {children && <div className="text-foreground/85">{children}</div>}
      </div>
      {action}
    </div>
  );
}
