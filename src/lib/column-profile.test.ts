import { describe, expect, it } from "vitest";
import { parseCSV } from "./csv-parser";
import { MAX_DISTINCT, PROFILE_BINS, profileColumns } from "./column-profile";

const profile = (csv: string) => profileColumns(parseCSV(csv));

describe("profileColumns", () => {
  it("spreads numbers between their bounds, and skips what is not one", () => {
    const [column] = profile("n\n0\n1\n1\n10\n\nn/a\n5\n6\n7\n8\n9\n2\n3");
    expect(column).toMatchObject({ kind: "range", min: 0, max: 10 });
    if (column?.kind !== "range") throw new Error("not a range");
    expect(column.bins).toHaveLength(PROFILE_BINS);
    expect(column.bins.reduce((a, b) => a + b)).toBe(11);
    expect(column.bins[0]).toBe(1);
    // The highest value belongs to the last part, not to one after it
    expect(column.bins.at(-1)).toBe(1);
  });

  it("keeps the bounds of dates as written, in the order of the calendar", () => {
    const [column] = profile("d\n25/12/2024\n02/01/2025\n31/01/2024");
    expect(column).toMatchObject({
      minText: "31/01/2024",
      maxText: "02/01/2025",
    });
  });

  it("ranks the values of a text column", () => {
    const [column] = profile("r\nNorth\nSouth\nNorth\nEast\nNorth\nSouth");
    expect(column).toEqual({
      kind: "values",
      distinct: 3,
      filled: 6,
      top: [
        { value: "North", count: 3 },
        { value: "South", count: 2 },
        { value: "East", count: 1 },
      ],
    });
  });

  it("does not rank values that are all different, nor too many of them", () => {
    expect(profile("a,b\nx,1\ny,2\nz,3")[0]).toMatchObject({
      distinct: 3,
      top: [],
    });
    const many = Array.from({ length: MAX_DISTINCT + 2 }, (_, i) => `v${i}`);
    expect(profile(["t", ...many, "v0"].join("\n"))[0]).toEqual({
      kind: "values",
      distinct: null,
      top: [],
      filled: MAX_DISTINCT + 3,
    });
  });

  it("handles a column without a value, and one number repeated", () => {
    const data = parseCSV("a,b\n5,\n5,\n5,");
    expect(profileColumns(data)).toEqual([
      {
        kind: "values",
        distinct: 1,
        filled: 3,
        top: [{ value: "5", count: 3 }],
      },
      { kind: "empty" },
    ]);
  });
});
