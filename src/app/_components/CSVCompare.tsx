"use client";

import { useState, useMemo, useEffect } from "react";
import { ArrowRight, ChevronDown, X } from "lucide-react";
import { useDataTask } from "~/lib/use-data-task";
import { FileUpload } from "./FileUpload";
import {
  type CSVData,
  type CSVSettings,
  DEFAULT_CSV_SETTINGS,
} from "~/lib/csv-parser";
import type { MatchMode, DiffStatus } from "csv-charts-ai";
import { Badge } from "./ui/Badge";
import { Button } from "./ui/Button";
import { Select } from "./ui/Field";
import { Notice } from "./ui/Notice";
import { Pager } from "./ui/Pager";
import { Segmented } from "./ui/Tabs";
import { cx } from "./ui/cx";

/* ── Types ── */

type DiffFilter = "all" | "changes" | "added" | "removed";

/* ── Constants ── */

const PAGE_SIZE = 50;

/* ── Component ── */

interface CSVCompareProps {
  primaryData: CSVData;
  primaryFileName?: string;
  csvSettings?: CSVSettings;
}

export function CSVCompare({
  primaryData,
  primaryFileName = "Original file",
  csvSettings = DEFAULT_CSV_SETTINGS,
}: CSVCompareProps) {
  const [compareData, setCompareData] = useState<CSVData | null>(null);
  const [compareFileName, setCompareFileName] = useState("");

  const [matchMode, setMatchMode] = useState<MatchMode>("index");
  const [keyColumn, setKeyColumn] = useState("");
  const [diffFilter, setDiffFilter] = useState<DiffFilter>("changes");
  const [currentPage, setCurrentPage] = useState(0);
  const [showStats, setShowStats] = useState(false);
  const handleRemove = () => {
    setCompareData(null);
    setCompareFileName("");
    setCurrentPage(0);
  };

  // Computed locally so the key selector stays mounted while the diff recomputes
  const commonHeaders = useMemo(() => {
    if (!compareData) return [];
    const inB = new Set(compareData.headers);
    return primaryData.headers.filter((h) => inB.has(h));
  }, [primaryData.headers, compareData]);

  // Auto-select a valid key column when compare data or primary headers change
  useEffect(() => {
    if (!commonHeaders.includes(keyColumn) && commonHeaders.length > 0) {
      setKeyColumn(commonHeaders[0]!);
    }
  }, [commonHeaders, keyColumn]);

  const task = useMemo(
    () =>
      compareData
        ? { a: primaryData, b: compareData, options: { matchMode, keyColumn } }
        : null,
    [primaryData, compareData, matchMode, keyColumn],
  );
  const asyncDiff = useDataTask("diff", task);
  const diff = asyncDiff.result ?? null;
  useEffect(() => setCurrentPage(0), [task, diffFilter]);

  /* ── Filtered & paginated rows ── */

  const filteredRows = useMemo(() => {
    if (!diff) return [];
    switch (diffFilter) {
      case "changes":
        return diff.rows.filter((r) => r.status !== "same");
      case "added":
        return diff.rows.filter((r) => r.status === "added");
      case "removed":
        return diff.rows.filter((r) => r.status === "removed");
      default:
        return diff.rows;
    }
  }, [diff, diffFilter]);

  const paginatedRows = useMemo(() => {
    const start = currentPage * PAGE_SIZE;
    return filteredRows.slice(start, start + PAGE_SIZE);
  }, [filteredRows, currentPage]);

  const setFilter = (f: DiffFilter) => {
    setDiffFilter(f);
    setCurrentPage(0);
  };

  /* ── Helpers ── */

  const fmt = (n: number) =>
    Math.abs(n) >= 1000
      ? n.toLocaleString(undefined, { maximumFractionDigits: 1 })
      : n.toFixed(2);

  /* ── Render ── */

  if (!compareData)
    return (
      <div className="mx-auto w-full max-w-2xl px-4 py-10 sm:py-14">
        <h2 className="font-semibold">Compare with a second file</h2>
        <p className="text-ui text-muted mt-1 mb-5 text-pretty">
          See which rows were added, removed or modified between{" "}
          {primaryFileName} and another file. Both stay in your browser.
        </p>
        <FileUpload
          csvSettings={csvSettings}
          onClear={() => {}}
          onDataLoaded={(data, name) => {
            setCompareData(data);
            setCompareFileName(name);
            setCurrentPage(0);
            setDiffFilter("changes");
          }}
        />
      </div>
    );

  const HEAD =
    "sticky top-0 z-10 h-8 border-b border-line-strong bg-background px-3 text-left font-medium whitespace-nowrap";
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="border-line flex flex-wrap items-center gap-x-4 gap-y-2 border-b py-2 pr-11 pl-3">
        <dl className="text-ui flex min-w-0 flex-wrap gap-x-4 gap-y-1">
          {(
            [
              ["File A", primaryFileName, primaryData],
              ["File B", compareFileName, compareData],
            ] as const
          ).map(([label, name, data]) => (
            <div key={label} className="flex min-w-0 items-baseline gap-1.5">
              <dt className="text-muted shrink-0">{label}</dt>
              <dd className="max-w-52 truncate font-medium" title={name}>
                {name}
              </dd>
              <dd className="text-muted shrink-0 text-xs tabular-nums">
                {data.rowCount} rows, {data.headers.length} columns
              </dd>
            </div>
          ))}
        </dl>
        <Button
          variant="ghost"
          size="sm"
          className="ml-auto"
          icon={<X aria-hidden="true" />}
          onClick={handleRemove}
        >
          Remove file B
        </Button>
      </div>

      <div className="border-line flex flex-wrap items-center gap-x-4 gap-y-2 border-b px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-muted text-xs">Match rows by</span>
          <Segmented
            label="Match rows by"
            value={matchMode}
            onChange={(mode) => {
              setMatchMode(mode);
              setCurrentPage(0);
            }}
            options={[
              { value: "index", label: "Row index" },
              { value: "content", label: "Content" },
              { value: "key", label: "Key column" },
            ]}
          />
          {matchMode === "key" && commonHeaders.length > 0 && (
            <Select
              size="sm"
              aria-label="Key column"
              className="max-w-48"
              value={keyColumn}
              onChange={(e) => {
                setKeyColumn(e.target.value);
                setCurrentPage(0);
              }}
            >
              {commonHeaders.map((h) => (
                <option key={h} value={h}>
                  {h}
                </option>
              ))}
            </Select>
          )}
        </div>
        {diff && (
          <Segmented
            label="Rows shown"
            value={diffFilter}
            onChange={setFilter}
            options={[
              {
                value: "changes",
                label: "Changes",
                count:
                  diff.counts.changed + diff.counts.added + diff.counts.removed,
              },
              { value: "added", label: "Added", count: diff.counts.added },
              {
                value: "removed",
                label: "Removed",
                count: diff.counts.removed,
              },
              { value: "all", label: "All", count: diff.rows.length },
            ]}
          />
        )}
        {asyncDiff.pending && (
          <p role="status" className="text-muted text-xs">
            Comparing files…
          </p>
        )}
      </div>

      <div className="flex flex-col gap-2 px-3 pt-3 empty:hidden">
        {asyncDiff.error && (
          <Notice tone="danger" role="alert">
            {asyncDiff.error}
          </Notice>
        )}
        {diff?.duplicateKeys &&
          (diff.duplicateKeys.a > 0 || diff.duplicateKeys.b > 0) && (
            <Notice tone="warning" role="status">
              Repeated keys: {diff.duplicateKeys.a} in A, {diff.duplicateKeys.b}{" "}
              in B. Occurrences are matched in file order; all rows are
              preserved.
            </Notice>
          )}
        {diff?.noCommonColumns && (
          <Notice tone="warning" role="status">
            These files share no column name, so no row can be matched: every
            row of File A is listed as removed and every row of File B as added.
            Rename the columns so they match to compare values.
          </Notice>
        )}
        {diff && (diff.onlyInA.length > 0 || diff.onlyInB.length > 0) && (
          <Notice title="The files do not have the same columns">
            {diff.onlyInA.length > 0 && (
              <p>Only in File A: {diff.onlyInA.join(", ")}</p>
            )}
            {diff.onlyInB.length > 0 && (
              <p>Only in File B: {diff.onlyInB.join(", ")}</p>
            )}
          </Notice>
        )}
      </div>

      {diff && (
        <>
          <div className="min-h-48 flex-1 overflow-auto">
            {filteredRows.length > 0 ? (
              <table className="text-ui min-w-full">
                <thead>
                  <tr>
                    <th className={HEAD}>
                      <span title="Row in file A / row in file B">Row</span>
                    </th>
                    <th className={HEAD}>Status</th>
                    {diff.commonHeaders.map((h) => (
                      <th key={h} className={HEAD}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {paginatedRows.map((row, i) => (
                    <tr
                      key={`${row.status}-${row.indexA ?? "n"}-${row.indexB ?? "n"}-${i}`}
                      className="hover:bg-hover"
                    >
                      <td className="border-line text-faint h-8 border-b px-3 text-xs whitespace-nowrap tabular-nums">
                        {row.indexA != null ? row.indexA + 1 : "–"}
                        {row.indexA != null &&
                        row.indexB != null &&
                        row.indexA === row.indexB
                          ? ""
                          : ` / ${row.indexB != null ? row.indexB + 1 : "–"}`}
                      </td>
                      <td className="border-line h-8 border-b px-3 whitespace-nowrap">
                        <StatusBadge status={row.status} />
                      </td>
                      {diff.commonHeaders.map((h) => {
                        const aIdx = primaryData.headers.indexOf(h);
                        const bIdx = compareData.headers.indexOf(h);
                        const aVal = row.rowA
                          ? String(row.rowA[aIdx] ?? "")
                          : "";
                        const bVal = row.rowB
                          ? String(row.rowB[bIdx] ?? "")
                          : "";
                        const isChanged = row.changedCols.has(h);
                        return (
                          <td
                            key={h}
                            className={cx(
                              "border-line h-8 max-w-72 truncate border-b px-3 whitespace-nowrap",
                              isChanged && "bg-warning-soft",
                            )}
                            title={
                              isChanged
                                ? `${aVal} → ${bVal}`
                                : row.status === "added"
                                  ? bVal
                                  : aVal
                            }
                          >
                            {row.status === "added" ? (
                              bVal || "–"
                            ) : isChanged ? (
                              <span className="flex items-center gap-1.5">
                                <del className="text-muted truncate">
                                  {aVal || "–"}
                                </del>
                                <ArrowRight
                                  className="text-warning size-3 shrink-0"
                                  aria-label="changed to"
                                />
                                <ins className="truncate font-medium no-underline">
                                  {bVal || "–"}
                                </ins>
                              </span>
                            ) : (
                              <span
                                className={cx(
                                  row.status !== "removed" && "text-muted",
                                )}
                              >
                                {aVal || "–"}
                              </span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="text-ui text-muted px-3 py-10 text-center">
                {diffFilter === "changes"
                  ? "No differences found: the files are identical"
                  : "No rows match this filter"}
              </p>
            )}
          </div>

          {showStats && (
            <div
              id="column-statistics"
              className="animate-appear border-line max-h-60 shrink-0 overflow-auto border-t"
            >
              <table className="w-full max-w-3xl text-xs tabular-nums">
                <thead className="text-muted">
                  <tr>
                    <th className="h-8 px-3 text-left font-medium">Column</th>
                    <th className="h-8 px-3 text-right font-medium">File A</th>
                    <th className="h-8 px-3 text-right font-medium">File B</th>
                    <th className="h-8 px-3 text-right font-medium">Change</th>
                  </tr>
                </thead>
                <tbody>
                  {diff.stats.map((stat) => {
                    const isText = stat.type === "categorical";
                    const a = isText ? stat.primary.distinct : stat.primary.avg;
                    const b = isText ? stat.compare.distinct : stat.compare.avg;
                    const delta = isText
                      ? (b ?? 0) - (a ?? 0)
                      : a === undefined || b === undefined
                        ? undefined
                        : b - a;
                    const pct =
                      !isText && delta !== undefined && a
                        ? (delta / a) * 100
                        : undefined;
                    const show = (n: number | undefined) =>
                      isText ? (n ?? 0) : n === undefined ? "n/a" : fmt(n);
                    return (
                      <tr key={stat.column}>
                        <td className="border-line h-7 border-t px-3">
                          {stat.column}{" "}
                          <span className="text-faint">
                            {isText ? "distinct values" : "average"}
                          </span>
                        </td>
                        <td className="border-line h-7 border-t px-3 text-right">
                          {show(a)}
                        </td>
                        <td className="border-line h-7 border-t px-3 text-right">
                          {show(b)}
                        </td>
                        <td className="border-line h-7 border-t px-3 text-right">
                          {delta === undefined ? (
                            "n/a"
                          ) : (
                            <Delta
                              value={delta}
                              label={
                                pct === undefined
                                  ? undefined
                                  : `${pct >= 0 ? "+" : ""}${pct.toFixed(1)}%`
                              }
                            />
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <div className="border-line flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 border-t px-3 py-1.5">
            <p className="text-muted text-xs tabular-nums">
              {diff.counts.same} identical, {diff.counts.changed} modified,{" "}
              {diff.counts.added} added, {diff.counts.removed} removed
            </p>
            {diff.stats.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                aria-expanded={showStats}
                aria-controls="column-statistics"
                onClick={() => setShowStats(!showStats)}
              >
                Column statistics
                <ChevronDown
                  className={cx(
                    "transition-transform",
                    !showStats && "rotate-180",
                  )}
                  aria-hidden="true"
                />
              </Button>
            )}
            <div className="ml-auto">
              <Pager
                page={currentPage}
                pageSize={PAGE_SIZE}
                total={filteredRows.length}
                onChange={setCurrentPage}
              />
            </div>
          </div>
        </>
      )}
    </div>
  );
}

const STATUS = {
  same: { label: "Same", tone: "neutral" },
  changed: { label: "Modified", tone: "warning" },
  added: { label: "Added", tone: "success" },
  removed: { label: "Removed", tone: "danger" },
} as const satisfies Record<DiffStatus, { label: string; tone: string }>;

function StatusBadge({ status }: { status: DiffStatus }) {
  const { label, tone } = STATUS[status];
  return <Badge tone={tone}>{label}</Badge>;
}

/** A difference: up or down says nothing on whether it is good, so no color. */
function Delta({ value, label }: { value: number; label?: string }) {
  if (value === 0) return <span className="text-faint">0</span>;
  const size = Math.abs(value);
  return (
    <>
      {value > 0 ? "+" : ""}
      {Number.isInteger(value) || size >= 1000
        ? value.toLocaleString(undefined, { maximumFractionDigits: 1 })
        : size < 0.01
          ? value.toExponential(1)
          : value.toFixed(2)}
      {label && <span className="text-faint ml-1.5">{label}</span>}
    </>
  );
}
