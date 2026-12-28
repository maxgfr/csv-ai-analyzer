import { roundSignificant } from "./values";

const compact = new Intl.NumberFormat(undefined, {
  notation: "compact",
  maximumFractionDigits: 2,
});

/** How to write the ticks of a numeric axis: 750000 becomes 750K, 2024 stays. */
export function axisFormatter(
  values: readonly unknown[],
): (value: unknown) => string {
  let min = Infinity;
  let max = -Infinity;
  for (const value of values) {
    if (typeof value !== "number") continue;
    if (value < min) min = value;
    if (value > max) max = value;
  }
  const size = Math.max(Math.abs(min), Math.abs(max));
  // Close and large numbers, such as order ids, would all read the same
  const tooClose = max > min && max - min < size / 50;
  const shorten = Number.isFinite(size) && size >= 10_000 && !tooClose;
  return (value) =>
    typeof value === "number" && shorten
      ? compact.format(value)
      : String(value ?? "");
}

/** A value in a tooltip: thousands apart, and no float noise. */
export function formatValue(value: unknown): string {
  return typeof value === "number"
    ? roundSignificant(value).toLocaleString(undefined, {
        maximumFractionDigits: 20,
      })
    : String(value ?? "");
}

/** Whether the labels of a category axis have to be slanted to fit side by side. */
export function needsSlantedLabels(labels: readonly unknown[]): boolean {
  let longest = 0;
  for (const label of labels)
    longest = Math.max(longest, String(label ?? "").length);
  return labels.length * (longest + 2) > 60;
}
