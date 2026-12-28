"use client";

import { Suspense, useState, type ReactNode } from "react";
import { cx } from "../ui/cx";
import { TopBar, type View } from "./TopBar";
import { useIsWide } from "./use-is-wide";

interface WorkspaceProps {
  fileName?: string;
  rowCount: number;
  columnCount: number;
  chartCount: number;
  onBack: () => void;
  /** The menu that shares, saves and prints. */
  share: ReactNode;
  /** The complete analysis: a hint says what it does, or why it cannot start. */
  run: {
    running: boolean;
    disabled: boolean;
    hint: string;
    onStart: () => void;
    onCancel: () => void;
  };
  settings: ReactNode;
  data: ReactNode;
  charts: ReactNode;
  compare: ReactNode;
  ai: ReactNode;
}

/** A sheet on the tinted frame of the app; edge to edge on a small screen. */
const PANEL =
  "bg-background border-line overflow-hidden max-lg:border-t lg:rounded-xl lg:border";

/**
 * The screen of an open file: one view at a time, with the AI panel beside it.
 *
 * Every view stays mounted, so its filters, scroll and results survive a switch.
 * The hidden ones keep their size (`visibility`, not `display`): Recharts draws
 * nothing in an element without a width, and the PDF report captures the charts
 * from whatever view it is started from. No element here may have a transform or
 * a filter either: it would trap the fixed position of a fullscreen card.
 */
export function Workspace({
  fileName,
  rowCount,
  columnCount,
  chartCount,
  onBack,
  share,
  run,
  settings,
  data,
  charts,
  compare,
  ai,
}: WorkspaceProps) {
  const wide = useIsWide();
  const [view, setView] = useState<Exclude<View, "ai">>("data");
  // The panel starts open where it has room, and as an unopened tab elsewhere
  const [panelOpen, setPanelOpen] = useState(true);
  const [aiTab, setAiTab] = useState(false);
  const shown: View = !wide && aiTab ? "ai" : view;

  const changeView = (next: View) => {
    setAiTab(next === "ai");
    if (next !== "ai") setView(next);
  };

  return (
    <main className="bg-chrome flex h-dvh flex-col overflow-hidden">
      <TopBar
        fileName={fileName}
        rowCount={rowCount}
        columnCount={columnCount}
        chartCount={chartCount}
        view={shown}
        onViewChange={changeView}
        onBack={onBack}
        share={share}
        panelOpen={panelOpen}
        onTogglePanel={() => setPanelOpen(!panelOpen)}
        run={{
          ...run,
          onStart: () => {
            // Show where the results arrive
            setPanelOpen(true);
            setAiTab(true);
            run.onStart();
          },
        }}
        settings={settings}
      />
      <div className="relative flex min-h-0 flex-1 gap-2 lg:px-2 lg:pb-2">
        <div className={cx("relative min-w-0 flex-1", PANEL)}>
          {(
            [
              ["data", data],
              ["charts", charts],
              ["compare", compare],
            ] as const
          ).map(([id, content]) => (
            <div
              key={id}
              role="tabpanel"
              id={`view-panel-${id}`}
              aria-labelledby={`view-tab-${id}`}
              className={cx(
                "absolute inset-0 flex flex-col",
                shown !== id && "invisible",
              )}
            >
              <Suspense fallback={<Loading />}>{content}</Suspense>
            </div>
          ))}
        </div>
        <aside
          id="view-panel-ai"
          aria-label="AI analysis"
          className={cx(
            "flex flex-col",
            PANEL,
            wide
              ? cx("w-96 shrink-0", !panelOpen && "hidden")
              : cx("absolute inset-0", shown !== "ai" && "invisible"),
          )}
        >
          <Suspense fallback={<Loading />}>{ai}</Suspense>
        </aside>
      </div>
    </main>
  );
}

/** While the code of a view arrives. */
function Loading() {
  return <p className="text-ui text-muted p-4">Loading…</p>;
}
