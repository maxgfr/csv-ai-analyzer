"use client";

import { useEffect, useMemo, useState } from "react";
import { FileSpreadsheet, Upload } from "lucide-react";
import {
  DEFAULT_CSV_SETTINGS,
  type CSVData,
  type CSVSettings,
} from "~/lib/csv-parser";
import {
  isSupportedFile,
  isXLSXFile,
  SPREADSHEET_ACCEPT,
} from "~/lib/xlsx-parser";
import { ANALYSIS_EXTENSION, isAnalysisFile } from "~/lib/share";
import { useDataTask } from "~/lib/use-data-task";
import type { ImportSource } from "~/lib/data-tasks";
import { Button } from "./ui/Button";
import { Checkbox, Field, Select } from "./ui/Field";
import { Notice } from "./ui/Notice";
import { cx } from "./ui/cx";

interface FileUploadProps {
  onDataLoaded: (
    data: CSVData,
    fileName: string,
    source?: ImportSource,
  ) => void;
  csvSettings?: CSVSettings;
  initialFile?: File;
  /** Name of the dialog around it says what this is: no heading of its own. */
  untitled?: boolean;
  /** Also accepts an analysis saved by the app, opened without a preview. */
  onOpenAnalysis?: (file: File) => void;
  onClear: () => void;
}

export function FileUpload({
  onDataLoaded,
  csvSettings = DEFAULT_CSV_SETTINGS,
  initialFile,
  untitled = false,
  onOpenAnalysis,
  onClear,
}: FileUploadProps) {
  const [file, setFile] = useState<File | null>(initialFile ?? null);
  const [settings, setSettings] = useState(csvSettings);
  const [sheet, setSheet] = useState<string>();
  const [error, setError] = useState<string>();
  const [dragging, setDragging] = useState(false);
  useEffect(() => setSettings(csvSettings), [csvSettings]);
  const input = useMemo(
    () => (file ? { file, settings, sheet } : null),
    [file, settings, sheet],
  );
  const task = useDataTask("import", input);
  // Keep the selector visible during re-parsing, while the new result is pending.
  const [sheets, setSheets] = useState<string[]>([]);
  useEffect(() => {
    if (task.result) setSheets(task.result.sheets);
  }, [task.result]);
  const choose = (next: File | undefined) => {
    if (!next) return;
    if (onOpenAnalysis && isAnalysisFile(next.name)) {
      setError(undefined);
      onOpenAnalysis(next);
      return;
    }
    if (!isSupportedFile(next.name)) {
      setError("Please choose a CSV or Excel (.xlsx) file.");
      return;
    }
    setError(undefined);
    setFile(next);
    setSheet(undefined);
    setSheets([]);
  };

  if (!file)
    return (
      <div className="flex flex-col gap-3">
        <label
          className={cx(
            "hover:border-accent hover:bg-accent-soft has-focus-visible:outline-accent flex cursor-pointer flex-col items-center gap-1 rounded-xl border border-dashed px-6 py-10 text-center transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 sm:py-12",
            dragging
              ? "border-accent bg-accent-soft"
              : "border-line-strong bg-background",
          )}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            choose(e.dataTransfer.files[0]);
          }}
        >
          <FileSpreadsheet
            className="text-accent mb-2 size-8"
            strokeWidth={1.5}
            aria-hidden="true"
          />
          <span className="font-medium">Drop a CSV or Excel file here</span>
          <span className="text-ui text-muted">
            You check the columns and the settings before anything is loaded.
          </span>
          <span className="bg-primary text-primary-foreground mt-4 inline-flex h-10 items-center gap-2 rounded-lg px-4 text-sm font-medium">
            <Upload aria-hidden="true" className="size-4" />
            Choose a file
          </span>
          <input
            aria-label="Choose CSV or Excel file"
            type="file"
            accept={
              onOpenAnalysis
                ? `${SPREADSHEET_ACCEPT},${ANALYSIS_EXTENSION}`
                : SPREADSHEET_ACCEPT
            }
            className="sr-only"
            onChange={(e) => {
              choose(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
        {error && (
          <Notice tone="danger" role="alert">
            {error}
          </Notice>
        )}
      </div>
    );

  return (
    <div data-import="" className="flex min-w-0 flex-col gap-4">
      {!untitled && (
        <h2 className="min-w-0 truncate font-semibold">
          Import preview — {file.name}
        </h2>
      )}
      <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
        {!isXLSXFile(file.name) && (
          <>
            <Field label="Delimiter" htmlFor="import-delimiter">
              <Select
                id="import-delimiter"
                aria-label="Import delimiter"
                value={settings.delimiter}
                onChange={(e) =>
                  setSettings({ ...settings, delimiter: e.target.value })
                }
              >
                <option value="">Auto-detect</option>
                <option value=",">Comma</option>
                <option value=";">Semicolon</option>
                <option value={"\t"}>Tab</option>
                <option value="|">Pipe</option>
              </Select>
            </Field>
            <Field label="Encoding" htmlFor="import-encoding">
              <Select
                id="import-encoding"
                aria-label="Import encoding"
                value={settings.encoding}
                onChange={(e) =>
                  setSettings({ ...settings, encoding: e.target.value })
                }
              >
                <option>UTF-8</option>
                <option>ISO-8859-1</option>
                <option>Windows-1252</option>
              </Select>
            </Field>
          </>
        )}
        {sheets.length > 0 && (
          <Field label="Excel sheet" htmlFor="import-sheet">
            <Select
              id="import-sheet"
              className="max-w-60"
              value={sheet ?? sheets[0]}
              onChange={(e) => setSheet(e.target.value)}
            >
              {sheets.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </Select>
          </Field>
        )}
        <div className="text-ui flex min-h-8 flex-wrap items-center gap-x-4 gap-y-2">
          <Checkbox
            checked={settings.hasHeader}
            onChange={(e) =>
              setSettings({ ...settings, hasHeader: e.target.checked })
            }
          >
            First row contains headers
          </Checkbox>
          <Checkbox
            checked={settings.skipEmptyLines}
            onChange={(e) =>
              setSettings({ ...settings, skipEmptyLines: e.target.checked })
            }
          >
            Skip empty rows
          </Checkbox>
        </div>
      </div>

      {task.result?.warnings.map((warning) => (
        <Notice tone="warning" role="status" key={warning}>
          {warning}
        </Notice>
      ))}
      {(error || task.error) && (
        <Notice tone="danger" role="alert">
          {error || task.error}
        </Notice>
      )}
      {task.result && (
        <div className="border-line max-h-80 overflow-auto rounded-lg border">
          <table className="text-ui min-w-full text-left">
            <thead>
              <tr>
                {task.result.data.headers.map((h) => (
                  <th
                    key={h}
                    className="border-line-strong bg-panel sticky top-0 h-8 border-b px-3 font-medium whitespace-nowrap"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {task.result.data.rows.slice(0, 20).map((row, i) => (
                <tr key={i} className="[&:last-child>td]:border-b-0">
                  {row.map((cell, j) => (
                    <td
                      key={j}
                      className="border-line text-muted h-7 max-w-64 truncate border-b px-3"
                      title={cell}
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="primary"
          disabled={
            !task.result || task.pending || !task.result.data.headers.length
          }
          onClick={() => {
            if (task.result && input)
              onDataLoaded(task.result.data, file.name, input);
          }}
        >
          Import data
        </Button>
        <Button
          variant="ghost"
          aria-label="Cancel import"
          onClick={() => {
            setFile(null);
            setSheet(undefined);
            setSheets([]);
            onClear();
          }}
        >
          Cancel
        </Button>
        {task.pending ? (
          <p role="status" className="text-muted text-xs">
            Reading file and preparing preview…
          </p>
        ) : (
          task.result && (
            <p className="text-muted text-xs tabular-nums">
              {task.result.data.rowCount} rows ·{" "}
              {task.result.data.headers.length} columns · first 20 rows shown
            </p>
          )
        )}
      </div>
    </div>
  );
}
