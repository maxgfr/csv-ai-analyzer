import {
  detectDateOrder,
  parseDateValue,
  parseNumericValue,
} from "csv-charts-ai";
import type { CSVData } from "./csv-parser";

/** What the values of a column look like, drawn under its name in the table. */
export type ColumnProfile =
  | {
      kind: "range";
      /** How many values fall in each equal part between the two bounds. */
      bins: number[];
      min: number;
      max: number;
      /** The same bounds, as written in the file. */
      minText: string;
      maxText: string;
    }
  | {
      kind: "values";
      /** Different values, or null past `MAX_DISTINCT`. */
      distinct: number | null;
      /** The most frequent ones, unless every value is different. */
      top: { value: string; count: number }[];
      /** Cells that are not empty. */
      filled: number;
    }
  | { kind: "empty" };

export const PROFILE_BINS = 20;
const TOP_VALUES = 4;
/** A column of free text would fill the memory with its values. */
export const MAX_DISTINCT = 1000;

export function profileColumns(data: CSVData): ColumnProfile[] {
  return data.columns.map((column) => {
    const cells = function* () {
      for (const row of data.rows) {
        const value = (row[column.index] ?? "").trim();
        if (value) yield value;
      }
    };
    if (column.type === "number")
      return profileRange(cells, parseNumericValue) ?? profileValues(cells);
    if (column.type === "date") {
      const order = column.dateOrder ?? detectDateOrder(cells());
      return (
        profileRange(cells, (value) => parseDateValue(value, order)) ??
        profileValues(cells)
      );
    }
    return profileValues(cells);
  });
}

type Cells = () => Iterable<string>;

/** Null when there is nothing to spread: no value, or one repeated. */
function profileRange(
  cells: Cells,
  parse: (value: string) => number | null,
): ColumnProfile | null {
  const numbers: number[] = [];
  let min = Infinity;
  let max = -Infinity;
  let minText = "";
  let maxText = "";
  for (const text of cells()) {
    const value = parse(text);
    if (value === null) continue;
    numbers.push(value);
    if (value < min) [min, minText] = [value, text];
    if (value > max) [max, maxText] = [value, text];
  }
  if (!(max > min)) return null;
  const bins = new Array<number>(PROFILE_BINS).fill(0);
  for (const value of numbers) {
    // Divided first: the distance between two huge numbers can overflow
    const position =
      (value / PROFILE_BINS - min / PROFILE_BINS) /
      (max / PROFILE_BINS - min / PROFILE_BINS);
    bins[Math.min(PROFILE_BINS - 1, Math.floor(position * PROFILE_BINS))]!++;
  }
  return { kind: "range", bins, min, max, minText, maxText };
}

function profileValues(cells: Cells): ColumnProfile {
  const counts = new Map<string, number>();
  let filled = 0;
  let overflow = false;
  for (const value of cells()) {
    filled++;
    const count = counts.get(value);
    if (count !== undefined) counts.set(value, count + 1);
    else if (counts.size < MAX_DISTINCT) counts.set(value, 1);
    else overflow = true;
  }
  if (!filled) return { kind: "empty" };
  // Past the limit the counts are partial: do not present them as a ranking
  if (overflow) return { kind: "values", distinct: null, top: [], filled };
  const top =
    counts.size === filled && filled > 1
      ? []
      : [...counts]
          .sort((a, b) => b[1] - a[1])
          .slice(0, TOP_VALUES)
          .map(([value, count]) => ({ value, count }));
  return { kind: "values", distinct: counts.size, top, filled };
}
