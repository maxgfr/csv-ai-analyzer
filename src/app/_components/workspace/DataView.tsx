"use client";

import { lazy, Suspense, useState } from "react";
import { FileCog } from "lucide-react";
import type { ColumnProfile } from "~/lib/column-profile";
import type { CSVData, CSVSettings } from "~/lib/csv-parser";
import type { ImportSource } from "~/lib/data-tasks";
import { useDataTask } from "~/lib/use-data-task";
import { DataQuality } from "../DataQuality";
import { DataTable } from "../DataTable";
import { FileUpload } from "../FileUpload";
import { FullscreenCard } from "../FullscreenCard";
import { Button } from "../ui/Button";
import { Dialog } from "../ui/Dialog";

const DataTransform = lazy(() =>
  import("../DataTransform").then((m) => ({ default: m.DataTransform })),
);

/** Until they are computed: the table keeps their place. */
const NO_PROFILES: ColumnProfile[] = [];

interface DataViewProps {
  /** The file as it was read. */
  original: CSVData;
  /** The same after the filters, the sort and the hidden columns. */
  data: CSVData;
  /** Changes with the file, to start again without filters nor search. */
  version: number;
  /** Missing for a sample: there is no file to read again. */
  source?: ImportSource;
  csvSettings: CSVSettings;
  onReimport: (
    data: CSVData,
    fileName: string,
    source?: ImportSource,
  ) => boolean;
  onTransformed: (data: CSVData | null, contentKey: string) => void;
  onPendingChange: (pending: boolean) => void;
}

export function DataView({
  original,
  data,
  version,
  source,
  csvSettings,
  onReimport,
  onTransformed,
  onPendingChange,
}: DataViewProps) {
  const [importing, setImporting] = useState(false);
  const quality = useDataTask("quality", data);
  const closeImport = () => setImporting(false);
  return (
    <>
      <FullscreenCard className="min-h-0 flex-1">
        <DataTable
          key={version}
          data={data}
          toolbar={
            <>
              <Suspense fallback={null}>
                <DataTransform
                  key={version}
                  data={original}
                  onTransformed={onTransformed}
                  onPendingChange={onPendingChange}
                />
              </Suspense>
              {source && (
                <Button
                  variant="ghost"
                  icon={<FileCog aria-hidden="true" />}
                  onClick={() => setImporting(true)}
                >
                  <span className="max-2xl:sr-only">Reimport</span>
                  <span className="sr-only"> with different settings</span>
                </Button>
              )}
            </>
          }
          status={<DataQuality data={data} task={quality} />}
          profiles={quality.result?.profiles ?? NO_PROFILES}
        />
      </FullscreenCard>
      {importing && source && (
        <Dialog
          title={`Reimport ${source.file.name}`}
          onClose={closeImport}
          className="max-w-4xl"
        >
          <FileUpload
            untitled
            initialFile={source.file}
            csvSettings={csvSettings}
            onClear={closeImport}
            onDataLoaded={(...loaded) => {
              if (onReimport(...loaded)) closeImport();
            }}
          />
        </Dialog>
      )}
    </>
  );
}
