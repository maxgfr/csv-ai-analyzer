/** The app's mark: a table on top of a chart. Same drawing as public/icon.svg. */
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <rect width="48" height="48" rx="10" className="fill-foreground" />
      <path
        d="M10 12h28M10 19h10"
        strokeWidth="4"
        strokeLinecap="round"
        className="stroke-background/50"
      />
      <path
        d="M12 38v-9M24 38V26M36 38V19"
        strokeWidth="7"
        strokeLinecap="round"
        className="stroke-background"
      />
    </svg>
  );
}
