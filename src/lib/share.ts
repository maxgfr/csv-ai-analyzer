import { z } from "zod";
import type {
  AnomalyResult,
  ChartSuggestion,
  DataSummaryResult,
} from "./ai-service";
import type { ChatMessage } from "./chat-store";
import type { CSVData } from "./csv-parser";

/** An open file with everything the AI said about it. */
export interface SharedAnalysis {
  fileName: string;
  data: CSVData;
  summary: DataSummaryResult | null;
  anomalies: AnomalyResult[] | null;
  /** Every chart, and the ids of those on screen. */
  charts: ChartSuggestion[];
  selectedCharts: string[];
  chat: ChatMessage[];
}

export const ANALYSIS_EXTENSION = ".csvai";
const LINK_PREFIX = "#share=";
/** Longer addresses are cut by many chat and mail apps, or refused by a browser. */
export const MAX_LINK_LENGTH = 30_000;
/** Decompressed: a small file can hide a huge one. */
const MAX_JSON_BYTES = 300_000_000;

export const isAnalysisFile = (name: string) =>
  name.toLowerCase().endsWith(ANALYSIS_EXTENSION);

// What is opened comes from someone else: nothing in it is taken for granted
const chartSchema = z.object({
  id: z.string(),
  type: z.enum(["bar", "line", "pie", "scatter", "area"]),
  title: z.string(),
  description: z.string(),
  xAxis: z.string(),
  yAxis: z.string(),
  groupBy: z.string().optional(),
  aggregation: z.enum(["sum", "avg", "count", "min", "max", "none"]),
  dataConfig: z
    .object({
      xColumn: z.string(),
      yColumn: z.string(),
      groupColumn: z.string().optional(),
    })
    .optional(),
});

const sharedSchema = z.object({
  version: z.literal(1),
  fileName: z.string(),
  columns: z
    .array(
      z.object({
        name: z.string(),
        type: z.enum(["string", "number", "date", "boolean"]),
        dateOrder: z.enum(["dmy", "mdy"]).optional(),
      }),
    )
    .min(1),
  rows: z.array(z.array(z.string())),
  summary: z
    .object({
      summary: z.string(),
      keyInsights: z.array(z.string()),
      dataQuality: z.string(),
    })
    .nullable(),
  anomalies: z
    .array(
      z.object({
        row: z.number(),
        column: z.string(),
        value: z.string(),
        issue: z.string(),
        severity: z.enum(["low", "medium", "high"]),
      }),
    )
    .nullable(),
  charts: z.array(chartSchema),
  selectedCharts: z.array(z.string()),
  chat: z.array(
    z.object({
      prompt: z.string(),
      response: z.string(),
      chart: chartSchema.optional(),
      cancelled: z.boolean().optional(),
      truncated: z.boolean().optional(),
    }),
  ),
});

export class InvalidAnalysisError extends Error {
  constructor(what: "link" | "file") {
    super(
      what === "link"
        ? "This link is incomplete or damaged. Ask for it again, or for the file."
        : "This file is not an analysis saved by CSV AI Analyzer, or it is damaged.",
    );
  }
}

/** The analysis as compressed JSON. */
export async function packAnalysis(shared: SharedAnalysis): Promise<Blob> {
  const json = JSON.stringify({
    version: 1,
    fileName: shared.fileName,
    columns: shared.data.columns.map(({ name, type, dateOrder }) => ({
      name,
      type,
      dateOrder,
    })),
    rows: shared.data.rows.map((row) =>
      shared.data.columns.map(({ index }) => row[index] ?? ""),
    ),
    summary: shared.summary,
    anomalies: shared.anomalies,
    charts: shared.charts,
    selectedCharts: shared.selectedCharts,
    // An error only made sense to the person who got it
    chat: shared.chat.filter(({ response }) => !response.startsWith("[ERROR]")),
  } satisfies z.input<typeof sharedSchema>);
  const stream = new Blob([json])
    .stream()
    .pipeThrough(new CompressionStream("gzip"));
  return new Response(stream).blob();
}

async function unpack(packed: Blob): Promise<SharedAnalysis> {
  const reader = packed
    .stream()
    .pipeThrough(new DecompressionStream("gzip"))
    .getReader();
  const decoder = new TextDecoder();
  let json = "";
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_JSON_BYTES) {
      await reader.cancel();
      throw new Error("Too large");
    }
    json += decoder.decode(value, { stream: true });
  }
  const { columns, rows, ...shared } = sharedSchema.parse(
    JSON.parse(json + decoder.decode()),
  );
  if (rows.some((row) => row.length !== columns.length))
    throw new Error("Rows and columns do not match");
  return {
    fileName: shared.fileName,
    summary: shared.summary,
    anomalies: shared.anomalies,
    charts: shared.charts,
    selectedCharts: shared.selectedCharts,
    chat: shared.chat,
    data: {
      headers: columns.map(({ name }) => name),
      columns: columns.map((column, index) => ({ ...column, index })),
      rows,
      rowCount: rows.length,
    },
  };
}

export async function openAnalysisFile(file: Blob): Promise<SharedAnalysis> {
  try {
    return await unpack(file);
  } catch {
    throw new InvalidAnalysisError("file");
  }
}

/**
 * The address that opens the analysis, or null when it would be too long. All of
 * it is in the part after `#`, which browsers never send to the server.
 */
export async function analysisLink(
  packed: Blob,
  page: string,
): Promise<string | null> {
  // Base64 takes four characters for three bytes
  if ((packed.size * 4) / 3 > MAX_LINK_LENGTH) return null;
  const bytes = new Uint8Array(await packed.arrayBuffer());
  const base64 = btoa(
    Array.from(bytes, (byte) => String.fromCharCode(byte)).join(""),
  );
  const code = base64
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
  return page.split("#")[0] + LINK_PREFIX + code;
}

export const hasSharedAnalysis = (hash: string) => hash.startsWith(LINK_PREFIX);

export async function openAnalysisLink(hash: string): Promise<SharedAnalysis> {
  try {
    const binary = atob(
      hash.slice(LINK_PREFIX.length).replaceAll("-", "+").replaceAll("_", "/"),
    );
    return await unpack(
      new Blob([Uint8Array.from(binary, (c) => c.charCodeAt(0))]),
    );
  } catch {
    throw new InvalidAnalysisError("link");
  }
}
