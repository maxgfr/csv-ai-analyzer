"use client";

import { lazy, Suspense, type ComponentProps, type RefObject } from "react";
import type { ChartSuggestion } from "~/lib/ai-service";
import { ChartSuggestions } from "../ChartSuggestions";

const ChartDisplay = lazy(() =>
  import("../ChartDisplay").then((m) => ({ default: m.ChartDisplay })),
);

interface ChartsViewProps extends ComponentProps<typeof ChartSuggestions> {
  /** Changes with the data, to start again without suggestions. */
  version: number;
  charts: ChartSuggestion[];
  /** Holds the charts on screen: the PDF report captures them from here. */
  chartsRef: RefObject<HTMLDivElement | null>;
  fileName?: string;
  onRegenerate?: (chart: ChartSuggestion) => Promise<void>;
}

/** Choose or build charts at the top, look at them below. */
export function ChartsView({
  version,
  charts,
  chartsRef,
  fileName,
  onRegenerate,
  ...suggestions
}: ChartsViewProps) {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto">
      <ChartSuggestions key={version} {...suggestions} />
      {charts.length > 0 && (
        <Suspense
          fallback={<p className="text-ui text-muted p-4">Loading charts…</p>}
        >
          <div ref={chartsRef}>
            <ChartDisplay
              data={suggestions.data}
              charts={charts}
              fileName={fileName}
              onRegenerate={onRegenerate}
            />
          </div>
        </Suspense>
      )}
    </div>
  );
}
