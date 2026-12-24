"use client";

import { useState } from "react";
import { Hero } from "./Hero";
import { FeaturesGrid } from "./FeaturesGrid";
import { HowItWorks } from "./HowItWorks";
import { generateDatasetById } from "~/lib/sample-data";
import { inferColumnType } from "~/lib/csv-parser";
import type { ImportSource } from "~/lib/data-tasks";
import type { CSVData, CSVSettings } from "~/lib/csv-parser";
import type { StoredSettings } from "~/lib/storage";

interface LandingPageProps {
  csvSettings: CSVSettings;
  apiSettings: StoredSettings | null;
  currentFileName: string | undefined;
  onSettingsChange: (settings: CSVSettings) => void;
  onApiSettingsChange: (settings: StoredSettings | null) => void;
  onClearFile: () => void;
  onDataLoaded: (
    data: CSVData,
    fileName: string,
    source?: ImportSource,
  ) => void;
}

export function LandingPage({
  csvSettings,
  apiSettings,
  currentFileName,
  onSettingsChange,
  onApiSettingsChange,
  onClearFile,
  onDataLoaded,
}: LandingPageProps) {
  const [showSampleDropdown, setShowSampleDropdown] = useState(false);

  const handleLoadSample = (datasetId: string) => {
    const dataset = generateDatasetById(datasetId);
    if (!dataset) return;

    // Convert to CSVData format
    const data: CSVData = {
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
    };

    onDataLoaded(data, dataset.name);
    setShowSampleDropdown(false);
  };

  return (
    <section className="animate-fade-in relative overflow-hidden">
      {/* Background gradient effects (moved from Hero) */}
      <div className="pointer-events-none absolute inset-0 -z-10 bg-gradient-to-br from-violet-900/20 via-transparent to-fuchsia-900/20" />
      <div className="pointer-events-none absolute top-20 left-1/4 -z-10 h-96 w-96 rounded-full bg-violet-600/30 blur-3xl" />
      <div className="pointer-events-none absolute right-1/4 bottom-20 -z-10 h-96 w-96 rounded-full bg-fuchsia-600/20 blur-3xl" />
      <div className="relative z-10">
        <Hero
          csvSettings={csvSettings}
          apiSettings={apiSettings}
          currentFileName={currentFileName}
          showSampleDropdown={showSampleDropdown}
          onSettingsChange={onSettingsChange}
          onApiSettingsChange={onApiSettingsChange}
          onDataLoaded={onDataLoaded}
          onClearFile={onClearFile}
          onLoadSample={handleLoadSample}
          onToggleSampleDropdown={() =>
            setShowSampleDropdown(!showSampleDropdown)
          }
        />
        <div className="mx-auto max-w-7xl px-4 md:px-8">
          <FeaturesGrid />
          <HowItWorks />
          <div className="mx-auto grid max-w-4xl gap-8 md:grid-cols-2">
            <div>
              <h3 className="mb-2 text-lg font-semibold text-white">
                What works without an API key
              </h3>
              <p className="text-sm text-gray-400">
                Open a CSV or Excel file and you get a table you can sort,
                search and filter. The app counts missing values and repeated
                rows, compares two files, and exports the rows you kept as CSV.
              </p>
            </div>
            <div>
              <h3 className="mb-2 text-lg font-semibold text-white">
                What the AI receives
              </h3>
              <p className="text-sm text-gray-400">
                Nothing until you use an AI feature. Then your browser sends
                your provider the column names, statistics and some rows: the
                first 5 for the summary and charts, the first 50 for anomalies,
                up to 20,000 characters of rows for the chat, where you can
                leave them out. With a model on your own computer, nothing
                leaves it.
              </p>
            </div>
          </div>
          {/* Footer info */}
          <div className="mx-auto mt-16 max-w-2xl pb-16 text-center">
            <p className="text-sm text-gray-500">
              Built with Next.js, TailwindCSS, Recharts, and support for
              multiple AI providers.
            </p>
            <p className="mt-2 text-xs text-gray-600">
              v{process.env.NEXT_PUBLIC_APP_VERSION}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
