"use client";

import type { ReactNode } from "react";
import {
  ArrowLeft,
  ChartColumn,
  FileSpreadsheet,
  GitCompareArrows,
  MessageSquareText,
  PanelRightClose,
  PanelRightOpen,
  Play,
  Square,
  Table2,
} from "lucide-react";
import { ThemePicker } from "../ThemePicker";
import { Button, IconButton } from "../ui/Button";
import { Tabs } from "../ui/Tabs";

export type View = "data" | "charts" | "compare" | "ai";

interface TopBarProps {
  fileName?: string;
  rowCount: number;
  columnCount: number;
  chartCount: number;
  view: View;
  onViewChange: (view: View) => void;
  onBack: () => void;
  share: ReactNode;
  panelOpen: boolean;
  onTogglePanel: () => void;
  run: {
    running: boolean;
    disabled: boolean;
    hint: string;
    onStart: () => void;
    onCancel: () => void;
  };
  settings: ReactNode;
}

export function TopBar({
  fileName,
  rowCount,
  columnCount,
  chartCount,
  view,
  onViewChange,
  onBack,
  share,
  panelOpen,
  onTogglePanel,
  run,
  settings,
}: TopBarProps) {
  return (
    <header className="flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 px-2 py-2 sm:px-3">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <IconButton label="Load a different file" onClick={onBack}>
          <ArrowLeft aria-hidden="true" />
        </IconButton>
        <FileSpreadsheet
          className="text-accent size-4 shrink-0 max-sm:hidden"
          aria-hidden="true"
        />
        <h1 className="min-w-0 truncate text-sm font-semibold" title={fileName}>
          {fileName}
        </h1>
        <span className="text-muted shrink-0 text-xs tabular-nums">
          {rowCount.toLocaleString("en")} rows
          <span className="max-xl:sr-only">, {columnCount} columns</span>
        </span>
      </div>

      <div className="flex items-center justify-between max-lg:order-last max-lg:basis-full">
        <Tabs
          label="Views"
          idPrefix="view"
          active={view}
          onChange={onViewChange}
          tabs={[
            { id: "data", label: "Data", icon: <Table2 aria-hidden="true" /> },
            {
              id: "charts",
              label: "Charts",
              icon: <ChartColumn aria-hidden="true" />,
              badge: chartCount > 0 && (
                <span className="text-xs font-normal tabular-nums">
                  {chartCount}
                </span>
              ),
            },
            {
              id: "compare",
              label: "Compare",
              icon: <GitCompareArrows aria-hidden="true" />,
            },
            {
              id: "ai",
              label: "AI",
              icon: <MessageSquareText aria-hidden="true" />,
              className: "lg:hidden",
            },
          ]}
        />
      </div>

      <div className="flex items-center justify-end gap-1.5 lg:flex-1">
        <ThemePicker />
        {share}
        {settings}
        {run.running && (
          <Button
            icon={<Square aria-hidden="true" />}
            onClick={run.onCancel}
            aria-label="Cancel analysis"
          >
            <span className="max-sm:sr-only">Cancel</span>
          </Button>
        )}
        <Button
          variant="primary"
          onClick={run.onStart}
          disabled={run.disabled}
          loading={run.running}
          icon={<Play aria-hidden="true" />}
          title={run.hint}
        >
          {run.running ? (
            <span className="max-sm:sr-only">Analyzing...</span>
          ) : (
            <span>
              Run<span className="max-xl:sr-only"> Complete Analysis</span>
            </span>
          )}
        </Button>
        <IconButton
          label={panelOpen ? "Hide the AI panel" : "Show the AI panel"}
          size="md"
          className="max-lg:hidden"
          aria-controls="view-panel-ai"
          onClick={onTogglePanel}
        >
          {panelOpen ? (
            <PanelRightClose aria-hidden="true" />
          ) : (
            <PanelRightOpen aria-hidden="true" />
          )}
        </IconButton>
      </div>
    </header>
  );
}
