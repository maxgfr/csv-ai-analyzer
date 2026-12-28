"use client";

import {
  ChartColumn,
  Globe,
  MessageSquareText,
  Share2,
  ShoppingCart,
  Table2,
  TriangleAlert,
  Users,
} from "lucide-react";
import { useEffect, useRef } from "react";
import { FileUpload } from "../FileUpload";
import { GithubIcon } from "../GithubIcon";
import { APIKeyButton } from "../APIKeySettings";
import { SiteFooter } from "../SiteFooter";
import { PaletteButtons, ThemePicker } from "../ThemePicker";
import { Button } from "../ui/Button";
import { Logo } from "../ui/Logo";
import { cx } from "../ui/cx";
import { generateDatasetById, SAMPLE_DATASETS } from "~/lib/sample-data";
import { inferColumnType } from "~/lib/csv-parser";
import type { ImportSource } from "~/lib/data-tasks";
import type { CSVData, CSVSettings } from "~/lib/csv-parser";
import type { StoredSettings } from "~/lib/storage";

interface LandingPageProps {
  csvSettings: CSVSettings;
  apiSettings: StoredSettings | null;
  onApiSettingsChange: (settings: StoredSettings | null) => void;
  onClearFile: () => void;
  onOpenAnalysis: (file: File) => void;
  onDataLoaded: (
    data: CSVData,
    fileName: string,
    source?: ImportSource,
  ) => void;
}

const WIDTH = "mx-auto w-full max-w-6xl px-4 sm:px-6";

const SAMPLE_ICONS = { sales: ShoppingCart, employees: Users, traffic: Globe };

/** What each feature needs and sends; the privacy page has the details. */
const FEATURES = [
  {
    icon: Table2,
    name: "Read and clean",
    does: "Sort, search and filter the table, count missing values and repeated rows, compare two files, build charts, export the rows you kept.",
    model: "Not needed",
    sent: "Nothing",
  },
  {
    icon: ChartColumn,
    name: "Summary and suggested charts",
    does: "The main findings in a few lines, and the charts worth drawing.",
    model: "Needed",
    sent: "Column names, statistics, a few example values and the first 5 rows",
  },
  {
    icon: TriangleAlert,
    name: "Anomalies",
    does: "Values that look wrong, each with its row, its column and the reason.",
    model: "Needed",
    sent: "The same, and the first 50 rows",
  },
  {
    icon: MessageSquareText,
    name: "Chat",
    does: "Questions in your own words, answered with text or a chart.",
    model: "Needed",
    sent: "The same as the summary, your question, the recent messages, and up to 20,000 characters of rows, which you can leave out",
  },
  {
    icon: Share2,
    name: "Share and save",
    does: "A link or a file that brings back the data, the charts, the answers and the chat. A PDF to print.",
    model: "Not needed",
    sent: "Nothing: the link and the file hold the data themselves",
  },
];

const CELL = "py-1 pr-6 align-top sm:border-t sm:border-line sm:py-4";

export function LandingPage({
  csvSettings,
  apiSettings,
  onApiSettingsChange,
  onClearFile,
  onOpenAnalysis,
  onDataLoaded,
}: LandingPageProps) {
  const loadSample = (datasetId: string) => {
    const dataset = generateDatasetById(datasetId);
    if (!dataset) return;
    onDataLoaded(
      {
        headers: dataset.headers,
        rows: dataset.rows,
        columns: dataset.headers.map((name, index) => ({
          name,
          type: inferColumnType(
            dataset.rows.slice(0, 100).map((row) => row[index] ?? ""),
          ),
          index,
        })),
        rowCount: dataset.rows.length,
      },
      dataset.name,
    );
  };

  return (
    <>
      <div className="bg-chrome border-line border-b pb-14 sm:pb-20">
        <header className={cx(WIDTH, "flex items-center gap-2 py-3")}>
          <Logo className="size-6" />
          <span className="font-semibold tracking-tight">CSV AI Analyzer</span>
          <span className="text-faint text-xs tabular-nums max-sm:hidden">
            v{process.env.NEXT_PUBLIC_APP_VERSION}
          </span>
          <div className="ml-auto flex items-center gap-1.5">
            <a
              href="https://github.com/maxgfr/csv-ai-analyzer"
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Source code on GitHub"
              title="Source code on GitHub"
              className="text-muted hover:bg-hover hover:text-foreground flex size-8 items-center justify-center rounded-lg transition-colors max-sm:hidden"
            >
              <GithubIcon className="size-4" />
            </a>
            <ThemePicker />
            <APIKeyButton
              onSettingsChange={onApiSettingsChange}
              currentSettings={apiSettings}
            />
          </div>
        </header>

        <main
          className={cx(
            WIDTH,
            // The preview of an import needs the whole width
            "grid items-center gap-x-14 gap-y-10 pt-10 sm:pt-16 lg:grid-cols-2 lg:has-data-import:grid-cols-1",
          )}
        >
          <div>
            <h1 className="max-w-2xl text-4xl leading-[1.08] font-semibold tracking-[-0.035em] text-balance sm:text-5xl">
              Open a CSV or Excel file and ask questions about it
            </h1>
            <p className="text-muted mt-5 max-w-xl text-base text-pretty">
              Sort it, filter it, compare it and chart it with no account and no
              key. Connect a model, from a provider or on your own computer, for
              summaries, odd values and a chat.
            </p>
          </div>
          <div className="border-line bg-background min-w-0 rounded-2xl border p-3 sm:p-4">
            <FileUpload
              onDataLoaded={onDataLoaded}
              onOpenAnalysis={onOpenAnalysis}
              csvSettings={csvSettings}
              onClear={onClearFile}
            />
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="text-ui text-muted mr-1 basis-full">
                No file at hand? Open a sample:
              </span>
              {SAMPLE_DATASETS.map((dataset) => {
                const Icon = SAMPLE_ICONS[dataset.id];
                return (
                  <Button
                    key={dataset.id}
                    icon={<Icon aria-hidden="true" />}
                    onClick={() => loadSample(dataset.id)}
                  >
                    {dataset.name}
                  </Button>
                );
              })}
            </div>
          </div>
        </main>

        <figure className={cx(WIDTH, "mt-14 sm:mt-20")}>
          <DemoVideo />
        </figure>
      </div>

      <div className={WIDTH}>
        <section className="mt-16 sm:mt-20">
          <h2 className="text-2xl font-semibold tracking-tight">
            What it does, and what it sends
          </h2>
          <p className="text-muted mt-3 max-w-prose text-pretty">
            Your file is read in your browser and never uploaded to this site.
            When you use a feature that needs a model, your browser talks
            directly to the provider you chose. With a model on your own
            computer, nothing leaves it.
          </p>
          <table className="mt-8 w-full text-left text-sm max-sm:block">
            <thead className="text-ui text-muted max-sm:sr-only">
              <tr>
                <th className="w-[44%] pr-6 pb-2 font-medium">Feature</th>
                <th className="w-32 pr-6 pb-2 font-medium">Model</th>
                <th className="pb-2 font-medium">Sent to your provider</th>
              </tr>
            </thead>
            <tbody className="max-sm:block">
              {FEATURES.map(({ icon: Icon, ...feature }) => (
                <tr
                  key={feature.name}
                  className="max-sm:border-line max-sm:block max-sm:border-t max-sm:py-3"
                >
                  <th
                    scope="row"
                    className={`${CELL} font-normal max-sm:block max-sm:pr-0`}
                  >
                    <span className="flex gap-3">
                      <Icon
                        className="text-accent mt-0.5 size-4 shrink-0"
                        aria-hidden="true"
                      />
                      <span>
                        <span className="font-medium">{feature.name}</span>
                        <span className="text-muted mt-1 block text-pretty">
                          {feature.does}
                        </span>
                      </span>
                    </span>
                  </th>
                  <td
                    className={`${CELL} max-sm:block max-sm:pr-0 max-sm:pl-7`}
                  >
                    <span className="text-muted sm:hidden">Model: </span>
                    {feature.model}
                  </td>
                  <td
                    className={`${CELL} text-pretty max-sm:block max-sm:pr-0 max-sm:pl-7 sm:pr-0`}
                  >
                    <span className="text-muted sm:hidden">
                      Sent to your provider:{" "}
                    </span>
                    {feature.sent}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="mt-16 mb-20 grid gap-x-14 gap-y-5 sm:mt-20 lg:grid-cols-2">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">
              Five themes, in light and in dark
            </h2>
            <p className="text-muted mt-3 max-w-prose text-pretty">
              Pick one to see it here. The charts follow, and the choice is kept
              in this browser.
            </p>
          </div>
          <PaletteButtons className="border-line grid grid-cols-2 content-start gap-1 rounded-xl border p-2 sm:grid-cols-3" />
        </section>
      </div>
      <SiteFooter />
    </>
  );
}

/**
 * The app in use, without sound. It plays while it is on screen, so that a phone
 * does not download it before the reader gets there, and waits for a click when
 * motion is reduced.
 */
function DemoVideo() {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current;
    if (!video || window.matchMedia("(prefers-reduced-motion: reduce)").matches)
      return;
    let onScreen = false;
    let stoppedByReader = false;
    const observer = new IntersectionObserver(
      ([entry]) => {
        onScreen = entry?.isIntersecting ?? false;
        // Refused by a browser that saves power: the controls start it
        if (!onScreen) video.pause();
        else if (!stoppedByReader) video.play().catch(() => undefined);
      },
      { threshold: 0.25 },
    );
    const onPause = () => {
      if (onScreen) stoppedByReader = true;
    };
    const onPlay = () => {
      stoppedByReader = false;
    };
    video.addEventListener("pause", onPause);
    video.addEventListener("play", onPlay);
    observer.observe(video);
    return () => {
      observer.disconnect();
      video.removeEventListener("pause", onPause);
      video.removeEventListener("play", onPlay);
    };
  }, []);
  const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
  return (
    <video
      ref={ref}
      src={`${base}/demo.mp4`}
      poster={`${base}/demo-poster.webp`}
      width={1920}
      height={1080}
      muted
      loop
      playsInline
      controls
      preload="metadata"
      aria-label="Presentation of the app: a year of coffee sales is opened, summed up, checked for mistakes, charted, questioned in the chat, then shared"
      className="border-line-strong bg-background aspect-video h-auto w-full rounded-xl border"
    />
  );
}
