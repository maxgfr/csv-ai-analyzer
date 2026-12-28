"use client";

import {
  ChartDisplay as BaseChartDisplay,
  ChartIconProvider,
  type ChartClassNames,
  type ChartTheme,
} from "csv-charts-ai/charts";
import {
  RefreshCw,
  Download,
  SortAsc,
  SortDesc,
  RotateCcw,
  TrendingUp,
  Filter,
  Image,
  FileDown,
} from "lucide-react";
import { useRef } from "react";
import { toast } from "sonner";
import type { CSVData } from "~/lib/csv-parser";
import type { ChartSuggestion } from "~/lib/ai-service";
import { useTheme } from "~/lib/theme";
import { FullscreenCard } from "./FullscreenCard";
import { Button } from "./ui/Button";

const lucideIcons = {
  RefreshCw,
  Download,
  SortAsc,
  SortDesc,
  RotateCcw,
  TrendingUp,
  Filter,
  ImageIcon: Image,
};

/**
 * Series colors, in an order where neighbours stay apart for color-blind
 * readers. Each theme has its own steps of the same hues.
 */
const SHARED = { uniformBars: true, background: "transparent" };
const DARK_CHARTS: ChartTheme = {
  ...SHARED,
  colors: [
    "#338ced",
    "#e76624",
    "#00a888",
    "#d28e05",
    "#e24d8b",
    "#0aac23",
    "#9887ef",
    "#eb6263",
  ],
  cardBackground: "#0a0a0a",
  border: "#1f1f1f",
  text: "#ededed",
  textMuted: "#a3a3a3",
  textDimmed: "#8c8c8c",
  gridStroke: "#262626",
  tooltipBackground: "#111111",
  tooltipBorder: "1px solid #333333",
  accentPrimary: "#338ced",
  accentSecondary: "#e76624",
  accentSuccess: "#a3a3a3",
  accentDanger: "#eb6263",
};
const LIGHT_CHARTS: ChartTheme = {
  ...SHARED,
  colors: [
    "#257de0",
    "#f47230",
    "#00b894",
    "#f2a600",
    "#ee7fac",
    "#008a17",
    "#6a4ce2",
    "#ec4647",
  ],
  cardBackground: "#fafafa",
  border: "#e6e6e9",
  text: "#18181b",
  textMuted: "#57575f",
  textDimmed: "#6c6c75",
  gridStroke: "#ececef",
  tooltipBackground: "#ffffff",
  tooltipBorder: "1px solid #d0d0d6",
  accentPrimary: "#257de0",
  accentSecondary: "#f47230",
  accentSuccess: "#57575f",
  accentDanger: "#ec4647",
};

const CHART_CLASSES: ChartClassNames = {
  toolbar: "mt-3 mb-2 flex flex-wrap items-center gap-1",
  button:
    "inline-flex h-7 items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-muted transition-colors hover:bg-hover hover:text-foreground disabled:opacity-45 pointer-coarse:h-9 [&_svg]:size-3.5",
  buttonActive: "bg-selected text-foreground",
  select:
    "h-7 rounded-lg border border-line-strong bg-background px-1.5 text-xs pointer-coarse:h-9",
  limit: "inline-flex items-center gap-1.5 px-2 text-muted [&_svg]:size-3.5",
  spacer: "flex-1",
  chart: "h-90 w-full text-xs group-data-fullscreen:h-[calc(100dvh-12rem)]",
  tags: "mt-2 flex flex-wrap gap-x-3 gap-y-1",
  tag: "text-[11px] text-muted tabular-nums",
  empty:
    "flex min-h-48 flex-col items-center justify-center text-center text-ui",
  emptyTitle: "font-medium text-danger",
  emptyText: "mt-1 mb-4 text-muted",
  emptyButton:
    "inline-flex h-8 items-center gap-1.5 rounded-lg bg-primary px-3 font-medium text-primary-foreground hover:opacity-85 disabled:opacity-45 [&_svg]:size-3.5",
};

interface ChartDisplayProps {
  data: CSVData;
  charts: ChartSuggestion[];
  fileName?: string;
  onRegenerate?: (chart: ChartSuggestion) => Promise<void>;
  /** The charts alone, for an answer in the chat. */
  bare?: boolean;
}

export function ChartDisplay({
  data,
  charts,
  fileName,
  onRegenerate,
  bare = false,
}: ChartDisplayProps) {
  const { resolved } = useTheme();
  const rootRef = useRef<HTMLDivElement>(null);

  const handleExportChartsPDF = async () => {
    try {
      const { exportChartsPDF, PDF_UNSUPPORTED_WARNING } =
        await import("~/lib/pdf-export");
      // Only this card's charts, matched by id (not every chart on the page)
      const report = await exportChartsPDF(
        charts,
        fileName,
        rootRef.current ?? document,
      );
      if (!report) {
        toast.error("No chart to export", {
          description: "Charts must be visible on screen to be captured.",
        });
        return;
      }
      toast.success("Charts PDF exported");
      if (report.unsupportedCharacters) toast.warning(PDF_UNSUPPORTED_WARNING);
    } catch (e) {
      console.error("Charts PDF export failed:", e);
      toast.error("Charts PDF export failed");
    }
  };

  return (
    <div ref={rootRef} className="@container">
      {!bare && (
        <div className="flex items-center justify-between gap-3 px-4 pt-5 pb-3">
          <h2 className="font-semibold">Charts</h2>
          <Button
            variant="ghost"
            icon={<FileDown aria-hidden="true" />}
            onClick={handleExportChartsPDF}
            title="Export charts as PDF"
          >
            Charts as PDF
          </Button>
        </div>
      )}
      <ChartIconProvider icons={lucideIcons}>
        <BaseChartDisplay
          data={data}
          charts={charts}
          onRegenerate={onRegenerate}
          cardWrapper={FullscreenCard}
          theme={resolved === "light" ? LIGHT_CHARTS : DARK_CHARTS}
          unstyled
          className={bare ? undefined : "grid gap-3 px-4 pb-4 @6xl:grid-cols-2"}
          chartClassName="min-w-0 rounded-xl border border-line p-4 data-fullscreen:rounded-none"
          titleClassName="pr-10 text-sm font-semibold"
          descriptionClassName="pr-10 text-xs text-muted"
          classNames={CHART_CLASSES}
        />
      </ChartIconProvider>
    </div>
  );
}
