"use client";

import type { ReactNode } from "react";
import {
  ArrowLeft,
  FileDown,
  PanelRightClose,
  PanelRightOpen,
  Play,
  Square,
} from "lucide-react";
import { ThemeToggle } from "../ThemeToggle";
import { Button, IconButton } from "../ui/Button";
import { Tabs } from "../ui/Tabs";

export type View = "data" | "charts" | "compare" | "ai";

interface TopBarProps {
  fileName?: string;
  rowCount: number;
  chartCount: number;
  view: View;
  onViewChange: (view: View) => void;
  onBack: () => void;
  onExportPDF: () => void;
  exportDisabled: boolean;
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
  chartCount,
  view,
  onViewChange,
  onBack,
  onExportPDF,
  exportDisabled,
  panelOpen,
  onTogglePanel,
  run,
  settings,
}: TopBarProps) {
  return (
    <header className="border-line flex shrink-0 flex-wrap items-center gap-x-3 gap-y-2 border-b px-3 py-2">
      <div className="flex min-w-0 flex-1 items-center gap-2">
        <IconButton label="Load a different file" onClick={onBack}>
          <ArrowLeft aria-hidden="true" />
        </IconButton>
        <h1 className="min-w-0 truncate text-sm font-semibold" title={fileName}>
          {fileName}
        </h1>
        <span className="text-muted shrink-0 text-xs tabular-nums">
          {rowCount} rows
        </span>
      </div>

      <div className="flex items-center justify-between max-lg:order-last max-lg:basis-full">
        <Tabs
          label="Views"
          idPrefix="view"
          active={view}
          onChange={onViewChange}
          tabs={[
            { id: "data", label: "Data" },
            {
              id: "charts",
              label: "Charts",
              badge: chartCount > 0 && (
                <span className="text-muted text-xs font-normal tabular-nums">
                  {chartCount}
                </span>
              ),
            },
            { id: "compare", label: "Compare" },
            { id: "ai", label: "AI", className: "lg:hidden" },
          ]}
        />
        <div className="sm:hidden">
          <ThemeToggle />
        </div>
      </div>

      <div className="flex items-center justify-end gap-1.5 lg:flex-1">
        <IconButton
          label="Export full report as PDF"
          size="md"
          disabled={exportDisabled}
          onClick={onExportPDF}
        >
          <FileDown aria-hidden="true" />
        </IconButton>
        <div className="max-sm:hidden">
          <ThemeToggle />
        </div>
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
