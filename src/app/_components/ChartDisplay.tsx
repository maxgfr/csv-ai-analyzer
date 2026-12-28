"use client";

import {
  ChartDisplay as BaseChartDisplay,
  ChartIconProvider,
  type ChartClassNames,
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
import { useMemo, useRef } from "react";
import { toast } from "sonner";
import type { CSVData } from "~/lib/csv-parser";
import type { ChartSuggestion } from "~/lib/ai-service";
import { chartTheme } from "~/lib/chart-themes";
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
  const { resolved, palette } = useTheme();
  const theme = useMemo(
    () => chartTheme(resolved, palette),
    [resolved, palette],
  );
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
          theme={theme}
          unstyled
          className={bare ? undefined : "grid gap-3 px-4 pb-4 @6xl:grid-cols-2"}
          chartClassName="min-w-0 rounded-xl border border-line bg-background p-4 data-fullscreen:rounded-none"
          titleClassName="pr-10 text-sm font-semibold"
          descriptionClassName="pr-10 text-xs text-muted"
          classNames={CHART_CLASSES}
        />
      </ChartIconProvider>
    </div>
  );
}
