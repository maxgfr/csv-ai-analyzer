import { describe, it, expect } from "vitest";
import { generateDataSummary, parseCSV } from "./csv-parser";
import { transformData, tableRows, tableRowIndices } from "./data-operations";
import { executeDataTask } from "./data-tasks";
import { compareDataSets } from "./comparison";

describe("data operations", () => {
  it("uses quoted delimiter detection and preserves extra cells", () => {
    const data = parseCSV('name;description\nAlice;"a,b,c,d,e"\nBob;ok;extra');
    expect(data.headers).toEqual(["name", "description", "Column 3"]);
    expect(data.rows[1]).toEqual(["Bob", "ok", "extra"]);
  });
  it("makes repeated headers distinct", () => {
    expect(new Set(parseCSV("id,id,id (2)\na,b,c").headers).size).toBe(3);
  });
  it("rejects unclosed fields", () => {
    expect(() => parseCSV('a,b\n"unclosed,2')).toThrow();
  });
  it("decodes Windows-1252 at the real import boundary", async () => {
    const file = new File(
      [new Uint8Array([110, 97, 109, 101, 10, 99, 97, 102, 233])],
      "latin.csv",
    );
    const result = await executeDataTask("import", {
      file,
      settings: {
        delimiter: "",
        hasHeader: true,
        skipEmptyLines: true,
        encoding: "Windows-1252",
      },
    });
    expect(result.data.rows[0]?.[0]).toBe("café");
  });
  it("filters grouped numbers, preserves input and removes columns consistently", () => {
    const data = parseCSV("name;amount;extra\nA;1 234,50;x\nB;20;y\nC;;z");
    const before = structuredClone(data);
    const transformed = transformData(data, {
      filters: [{ column: "amount", operator: "gt", value: "100" }],
      excludedColumns: ["extra"],
      sort: null,
    });
    expect(transformed.rows).toEqual([["A", "1 234,50"]]);
    expect(transformed.columns.map((c) => c.index)).toEqual([0, 1]);
    expect(data).toEqual(before);
  });
  it("searches every row before pagination without changing source data", () => {
    const data = parseCSV("name,value\nAlice,20\nBOB,2");
    expect(tableRows(data, "bob", null)).toEqual([["BOB", "2"]]);
    expect(data.rowCount).toBe(2);
    expect(
      tableRows(data, "", { column: "value", direction: "asc" })[0]?.[0],
    ).toBe("BOB");
  });
  it("gives no average for a column without a single number", () => {
    const [stat] = compareDataSets(
      parseCSV("amount\n10"),
      parseCSV("amount\nN/A"),
      { matchMode: "index" },
    ).stats;
    expect(stat?.primary).toEqual({ count: 1, avg: 10, min: 10, max: 10 });
    expect(stat?.compare.count).toBe(0);
    expect(stat?.compare.avg).toBeUndefined();
    expect(stat?.compare.min).toBeUndefined();
    expect(stat?.compare.max).toBeUndefined();
  });
  it("computes large comparison statistics without spreading arrays on the stack", () => {
    const rows = Array.from({ length: 150000 }, (_, i) => [String(i)]);
    const data = {
      headers: ["n"],
      rows,
      rowCount: rows.length,
      columns: [{ name: "n", index: 0, type: "number" as const }],
    };
    expect(
      compareDataSets(data, data, { matchMode: "index" }).stats[0]?.primary.max,
    ).toBe(149999);
  });
});

it("does not flag legitimate suffixed headers as renamed", async () => {
  const file = new File(["amount (2)\n42"], "data.csv");
  const result = await executeDataTask("import", {
    file,
    settings: {
      delimiter: "",
      hasHeader: true,
      skipEmptyLines: true,
      encoding: "UTF-8",
    },
  });
  expect(result.warnings).toEqual([]);
});

it("keeps empty cells at the end in both sort directions", () => {
  const data = parseCSV("n\n2\n\n10\n1", {
    delimiter: "",
    hasHeader: true,
    encoding: "UTF-8",
    skipEmptyLines: false,
  });
  const values = (direction: "asc" | "desc") =>
    tableRows(data, "", { column: "n", direction }).map((r) => r[0]);
  expect(values("asc")).toEqual(["1", "2", "10", ""]);
  expect(values("desc")).toEqual(["10", "2", "1", ""]);
  const sorted = transformData(data, {
    filters: [],
    excludedColumns: [],
    sort: { column: "n", direction: "desc" },
  });
  expect(sorted.rows.map((r) => r[0])).toEqual(["10", "2", "1", ""]);
});

it("reads dates in the order of the whole file after a search or a filter", () => {
  // 12/31 shows month/day: 01/02 is January 2 and 02/01 is February 1
  const data = parseCSV(
    "day,note\n12/31/2024,skip\n01/02/2024,keep\n02/01/2024,keep",
  );
  const sort = { column: "day", direction: "asc" as const };
  const days = (rows: string[][]) => rows.map((row) => row[0]);
  expect(days(tableRows(data, "keep", sort))).toEqual([
    "01/02/2024",
    "02/01/2024",
  ]);
  const filtered = transformData(data, {
    filters: [{ column: "note", operator: "eq", value: "keep" }],
    excludedColumns: [],
    sort,
  });
  expect(days(filtered.rows)).toEqual(["01/02/2024", "02/01/2024"]);
  // The filtered rows no longer show the order: the table still knows it
  expect(days(tableRows(filtered, "", sort))).toEqual([
    "01/02/2024",
    "02/01/2024",
  ]);
  expect(generateDataSummary(filtered)).toContain(
    "from 01/02/2024 to 02/01/2024",
  );
});

it("returns table rows as indices for the worker", () => {
  const data = parseCSV("name,v\nb,2\na,1\nc,3");
  expect(tableRowIndices(data, "", { column: "v", direction: "asc" })).toEqual([
    1, 0, 2,
  ]);
  expect(tableRowIndices(data, "c", null)).toEqual([2]);
  expect(tableRows(data, "", null)).toBe(data.rows);
});
