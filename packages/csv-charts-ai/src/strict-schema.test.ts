import { describe, it, expect } from "vitest";
import { MockLanguageModelV4 } from "ai/test";
import { repairChart, suggestCharts, suggestCustomChart } from "./ai";
import { detectAnomalies, suggestQuestions, summarizeData } from "./analyze";
import type { TabularData } from "./types";

// The AI SDK is not mocked here: these tests read the JSON schema that really
// leaves for the provider.

const data: TabularData = {
  headers: ["city", "sales"],
  rows: [
    ["Paris", "10"],
    ["Lyon", "20"],
  ],
  columns: [
    { name: "city", type: "string", index: 0 },
    { name: "sales", type: "number", index: 1 },
  ],
  rowCount: 2,
};

/** A model that answers `answer` and keeps the schema it was given. */
function modelAnswering(answer: unknown) {
  return new MockLanguageModelV4({
    doGenerate: {
      content: [{ type: "text", text: JSON.stringify(answer) }],
      finishReason: { unified: "stop", raw: undefined },
      usage: {
        inputTokens: {
          total: 1,
          noCache: 1,
          cacheRead: undefined,
          cacheWrite: undefined,
        },
        outputTokens: { total: 1, text: 1, reasoning: undefined },
      },
      warnings: [],
    },
  });
}

/** The objects of a JSON schema that OpenAI's strict mode would reject. */
function strictModeProblems(node: unknown, path = "$"): string[] {
  if (Array.isArray(node))
    return node.flatMap((child, i) =>
      strictModeProblems(child, `${path}[${i}]`),
    );
  if (typeof node !== "object" || node === null) return [];
  const schema = node as Record<string, unknown>;
  const problems: string[] = [];
  if (schema.type === "object") {
    const required = (schema.required ?? []) as string[];
    for (const key of Object.keys(schema.properties ?? {}))
      if (!required.includes(key)) problems.push(`${path}.${key} is optional`);
    if (schema.additionalProperties !== false)
      problems.push(`${path} accepts additional properties`);
  }
  return problems.concat(
    Object.entries(schema).flatMap(([key, child]) =>
      strictModeProblems(child, `${path}.${key}`),
    ),
  );
}

const minimalChart = {
  type: "bar",
  title: "Sales by city",
  xColumn: "city",
  yColumn: "sales",
};
const failedChart = {
  id: "c1",
  type: "bar" as const,
  title: "Broken",
  description: "",
  xAxis: "town",
  yAxis: "sales",
  aggregation: "none" as const,
  dataConfig: { xColumn: "town", yColumn: "sales" },
};

type Model = MockLanguageModelV4;
const calls: [string, (model: Model) => Promise<unknown>][] = [
  ["suggestCharts", (model) => suggestCharts({ model, data })],
  [
    "suggestCustomChart",
    (model) => suggestCustomChart({ model, data, prompt: "sales" }),
  ],
  [
    "repairChart",
    (model) =>
      repairChart({
        model,
        columns: data.headers,
        failedChart,
        errorContext: "no column",
      }),
  ],
  ["summarizeData", (model) => summarizeData({ model, data })],
  ["detectAnomalies", (model) => detectAnomalies({ model, data })],
  ["suggestQuestions", (model) => suggestQuestions({ model, data })],
];

describe("response schemas in OpenAI strict mode", () => {
  it.each(calls)("%s requires every property", async (_name, call) => {
    const model = modelAnswering({});
    // The empty answer is refused after the request: only the request matters.
    await call(model).catch(() => undefined);
    const format = model.doGenerateCalls[0]?.responseFormat;
    const schema = format?.type === "json" ? format.schema : undefined;
    expect(schema?.type).toBe("object");
    expect(strictModeProblems(schema)).toEqual([]);
  });
});

describe("chart answers from models that do not enforce the schema", () => {
  it("accepts a chart without the secondary fields", async () => {
    const charts = await suggestCharts({
      model: modelAnswering({ charts: [minimalChart] }),
      data,
    });
    expect(charts).toHaveLength(1);
    expect(charts[0]).toMatchObject({
      description: "",
      aggregation: "none",
      dataConfig: { xColumn: "city", yColumn: "sales" },
    });
    expect(charts[0]?.groupBy).toBeUndefined();
  });

  it("accepts null for the secondary fields", async () => {
    const chart = await suggestCustomChart({
      model: modelAnswering({
        chart: {
          ...minimalChart,
          description: null,
          groupColumn: null,
          aggregation: null,
          reasoning: null,
        },
      }),
      data,
      prompt: "sales",
    });
    expect(JSON.stringify(chart)).toContain('"xColumn":"city"');
    expect(JSON.stringify(chart)).not.toContain("null");
  });
});
