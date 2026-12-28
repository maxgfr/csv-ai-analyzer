"use client";

import Image from "next/image";
import { FileUpload } from "../FileUpload";
import { GithubIcon } from "../GithubIcon";
import { APIKeyButton } from "../APIKeySettings";
import { SiteFooter } from "../SiteFooter";
import { ThemeToggle } from "../ThemeToggle";
import { Button } from "../ui/Button";
import { Logo } from "../ui/Logo";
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
  onDataLoaded: (
    data: CSVData,
    fileName: string,
    source?: ImportSource,
  ) => void;
}

/** What each feature needs and sends; the privacy page has the details. */
const FEATURES = [
  {
    name: "Read and clean",
    does: "Sort, search and filter the table, count missing values and repeated rows, compare two files, build charts, export the rows you kept.",
    model: "Not needed",
    sent: "Nothing",
  },
  {
    name: "Summary and suggested charts",
    does: "The main findings in a few lines, and the charts worth drawing.",
    model: "Needed",
    sent: "Column names, statistics, a few example values and the first 5 rows",
  },
  {
    name: "Anomalies",
    does: "Values that look wrong, each with its row, its column and the reason.",
    model: "Needed",
    sent: "The same, and the first 50 rows",
  },
  {
    name: "Chat",
    does: "Questions in your own words, answered with text or a chart.",
    model: "Needed",
    sent: "The same as the summary, your question, the recent messages, and up to 20,000 characters of rows, which you can leave out",
  },
];

const CELL = "py-1 pr-6 align-top sm:border-t sm:border-line sm:py-4";

export function LandingPage({
  csvSettings,
  apiSettings,
  onApiSettingsChange,
  onClearFile,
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
      <div className="mx-auto max-w-5xl px-4 sm:px-6">
        <header className="flex items-center gap-2 py-3">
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
            <ThemeToggle />
            <APIKeyButton
              onSettingsChange={onApiSettingsChange}
              currentSettings={apiSettings}
            />
          </div>
        </header>

        <main>
          <h1 className="mt-12 max-w-2xl text-4xl leading-[1.08] font-semibold tracking-[-0.035em] text-balance sm:mt-20 sm:text-5xl">
            Open a CSV or Excel file and ask questions about it
          </h1>
          <p className="text-muted mt-5 max-w-xl text-base text-pretty">
            Sort it, filter it, compare it and chart it with no account and no
            key. Connect a model, from a provider or on your own computer, for
            summaries, odd values and a chat.
          </p>

          <div className="mt-10">
            <FileUpload
              onDataLoaded={onDataLoaded}
              csvSettings={csvSettings}
              onClear={onClearFile}
            />
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="text-ui text-muted mr-1">
                No file at hand? Open a sample:
              </span>
              {SAMPLE_DATASETS.map((dataset) => (
                <Button key={dataset.id} onClick={() => loadSample(dataset.id)}>
                  {dataset.name}
                </Button>
              ))}
            </div>
          </div>

          <figure className="mt-20">
            {(["light", "dark"] as const).map((theme) => (
              <Image
                key={theme}
                src={`${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/screenshot-${theme}.webp`}
                width={2800}
                height={1750}
                unoptimized
                alt="A sales file open in the app: the table on the left, its summary by the AI on the right"
                className={
                  theme === "light"
                    ? "border-line-strong hidden rounded-xl border in-[.light]:block"
                    : "border-line-strong rounded-xl border in-[.light]:hidden"
                }
              />
            ))}
          </figure>

          <section className="mt-20 mb-24">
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
                  <th className="w-28 pr-6 pb-2 font-medium">Model</th>
                  <th className="pb-2 font-medium">Sent to your provider</th>
                </tr>
              </thead>
              <tbody className="max-sm:block">
                {FEATURES.map((feature) => (
                  <tr
                    key={feature.name}
                    className="max-sm:border-line max-sm:block max-sm:border-t max-sm:py-3"
                  >
                    <th
                      scope="row"
                      className={`${CELL} font-normal max-sm:block max-sm:pr-0`}
                    >
                      <span className="font-medium">{feature.name}</span>
                      <span className="text-muted mt-1 block text-pretty">
                        {feature.does}
                      </span>
                    </th>
                    <td className={`${CELL} max-sm:block max-sm:pr-0`}>
                      <span className="text-muted sm:hidden">Model: </span>
                      {feature.model}
                    </td>
                    <td
                      className={`${CELL} text-pretty max-sm:block max-sm:pr-0 sm:pr-0`}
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
        </main>
      </div>
      <SiteFooter />
    </>
  );
}
