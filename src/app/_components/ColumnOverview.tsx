import type { ColumnProfile } from "~/lib/column-profile";
import type { CSVData } from "~/lib/csv-parser";

const compact = new Intl.NumberFormat("en", {
  notation: "compact",
  maximumFractionDigits: 1,
});

const bound = (value: number, text: string, type?: string) =>
  type === "number" ? compact.format(value) : text.slice(0, 10);

const percent = (part: number, whole: number) => {
  const value = (part / whole) * 100;
  return value < 1 ? "<1%" : `${Math.round(value)}%`;
};

/** The profile of a column in words. */
export function describeProfile(
  profile: ColumnProfile,
  type?: CSVData["columns"][number]["type"],
): string {
  if (profile.kind === "empty") return "No value";
  if (profile.kind === "range")
    return `${bound(profile.min, profile.minText, type)} to ${bound(profile.max, profile.maxText, type)}`;
  if (profile.distinct === null) return "Over 1,000 values";
  if (profile.distinct === 1) return "1 value";
  return profile.distinct === profile.filled
    ? `${profile.distinct} values, all different`
    : `${profile.distinct} values`;
}

// From the most frequent value to the fourth; the track stands for the others
const SHARES = ["bg-accent", "bg-accent/65", "bg-accent/40", "bg-accent/20"];

/**
 * The shape of a column, under its name: how numbers and dates are spread, or
 * which values come back the most. Hidden from screen readers, which would read
 * it before every cell: the quality table has the same in words.
 */
export function ColumnOverview({
  profile,
  type,
}: {
  profile?: ColumnProfile;
  type?: CSVData["columns"][number]["type"];
}) {
  if (!profile) return <div className="h-11.5" />;
  const highest = profile.kind === "range" ? Math.max(...profile.bins) : 0;
  const first = profile.kind === "values" ? profile.top[0] : undefined;
  return (
    <div
      aria-hidden="true"
      className="text-faint h-11.5 px-3 pb-2 text-left text-[11px] leading-4 font-normal tabular-nums"
    >
      {profile.kind === "range" ? (
        <>
          <div className="flex h-5 min-w-22 items-end gap-px">
            {profile.bins.map((count, i) => (
              <span
                key={i}
                title={`${count} rows`}
                className={
                  count
                    ? "bg-accent/75 min-h-0.5 flex-1 rounded-t-[1px]"
                    : "bg-line h-px flex-1"
                }
                style={
                  count ? { height: `${(count / highest) * 100}%` } : undefined
                }
              />
            ))}
          </div>
          <div className="mt-0.5 flex justify-between gap-3 whitespace-nowrap">
            <span>{bound(profile.min, profile.minText, type)}</span>
            <span>{bound(profile.max, profile.maxText, type)}</span>
          </div>
        </>
      ) : (
        <>
          <div className="flex h-5 min-w-22 items-center">
            <div className="bg-selected flex h-2 w-full gap-px overflow-hidden rounded-sm">
              {profile.kind === "values" &&
                profile.top.map(({ value, count }, i) => (
                  <span
                    key={value}
                    title={`${value}: ${percent(count, profile.filled)}`}
                    className={SHARES[i]}
                    style={{ width: `${(count / profile.filled) * 100}%` }}
                  />
                ))}
            </div>
          </div>
          <div className="mt-0.5 flex justify-between gap-3 whitespace-nowrap">
            {first && profile.kind === "values" && profile.distinct! > 1 ? (
              <>
                <span className="max-w-28 truncate">
                  {first.value} {percent(first.count, profile.filled)}
                </span>
                <span>{profile.distinct} values</span>
              </>
            ) : (
              <span>{describeProfile(profile, type)}</span>
            )}
          </div>
        </>
      )}
    </div>
  );
}
