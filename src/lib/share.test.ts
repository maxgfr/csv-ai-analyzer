import { describe, expect, it } from "vitest";
import { parseCSV } from "./csv-parser";
import {
  analysisLink,
  hasSharedAnalysis,
  InvalidAnalysisError,
  MAX_LINK_LENGTH,
  openAnalysisFile,
  openAnalysisLink,
  packAnalysis,
  type SharedAnalysis,
} from "./share";

const chart = {
  id: "c1",
  type: "bar" as const,
  title: "Sales — by city",
  description: "",
  xAxis: "city",
  yAxis: "sales",
  aggregation: "sum" as const,
};
const analysis = (csv = "city,sales\nOrléans,10\n東京,\n"): SharedAnalysis => ({
  fileName: "villes.csv",
  data: parseCSV(csv),
  summary: { summary: "Two cities", keyInsights: ["a"], dataQuality: "ok" },
  anomalies: [
    { row: 2, column: "sales", value: "", issue: "Missing", severity: "low" },
  ],
  charts: [chart],
  selectedCharts: ["c1"],
  chat: [{ prompt: "Best?", response: "Orléans", chart }],
});
const PAGE = "https://example.test/app/?a=1#old";
const pack = (value: unknown) =>
  new Response(
    new Blob([JSON.stringify(value)])
      .stream()
      .pipeThrough(new CompressionStream("gzip")),
  ).blob();

describe("shared analyses", () => {
  it("come back the same from a link", async () => {
    const shared = analysis();
    const link = await analysisLink(await packAnalysis(shared), PAGE);
    const url = new URL(link!);
    expect(url.pathname + url.search).toBe("/app/?a=1");
    expect(hasSharedAnalysis(url.hash)).toBe(true);
    expect(await openAnalysisLink(url.hash)).toEqual(shared);
  });

  it("come back the same from a file", async () => {
    const shared = { ...analysis(), summary: null, anomalies: null, chat: [] };
    expect(await openAnalysisFile(await packAnalysis(shared))).toEqual(shared);
  });

  it("keep only the columns left on screen, and no failed answer", async () => {
    const shared = analysis("a,b,c\n1,2,3");
    shared.data = {
      ...shared.data,
      headers: ["c"],
      columns: [{ ...shared.data.columns[2]!, index: 0 }],
      rows: [["3"]],
    };
    shared.chat = [{ prompt: "x", response: "[ERROR] Rate limit" }];
    const opened = await openAnalysisFile(await packAnalysis(shared));
    expect(opened.data.headers).toEqual(["c"]);
    expect(opened.data.rows).toEqual([["3"]]);
    expect(opened.chat).toEqual([]);
  });

  it("refuse a link that would be too long", async () => {
    const random = Array.from({ length: 4000 }, (_, i) =>
      Math.sin(i + 1).toString(),
    );
    const packed = await packAnalysis(analysis(["n", ...random].join("\n")));
    expect(packed.size).toBeGreaterThan(MAX_LINK_LENGTH);
    expect(await analysisLink(packed, PAGE)).toBeNull();
  });

  it("refuse what was cut, or not made by the app", async () => {
    const link = await analysisLink(await packAnalysis(analysis()), PAGE);
    const hash = new URL(link!).hash;
    for (const bad of [hash.slice(0, -20), "#share=", "#share=%%%"])
      await expect(openAnalysisLink(bad)).rejects.toThrow(InvalidAnalysisError);
    for (const bad of [
      new Blob(["a,b\n1,2"]),
      await pack({ version: 1 }),
      await pack({
        version: 1,
        fileName: "x",
        columns: [{ name: "a", type: "string" }],
        rows: [["1", "2"]],
        summary: null,
        anomalies: null,
        charts: [],
        selectedCharts: [],
        chat: [],
      }),
    ])
      await expect(openAnalysisFile(bad)).rejects.toThrow(InvalidAnalysisError);
  });
});
