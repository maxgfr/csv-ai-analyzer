"use client";

import {
  useState,
  useMemo,
  useCallback,
  useEffect,
  type ReactNode,
} from "react";
import {
  Filter,
  Columns3,
  Plus,
  X,
  ArrowDownUp,
  Download,
  Undo2,
} from "lucide-react";
import { useDataTask } from "~/lib/use-data-task";
import {
  transformData,
  type ColumnFilter,
  type SortConfig,
} from "~/lib/data-operations";
import type { CSVData } from "~/lib/csv-parser";
import { downloadCSV, toCSV } from "~/lib/download";
import { Badge } from "./ui/Badge";
import { Button, IconButton } from "./ui/Button";
import { Input, Select } from "./ui/Field";
import { Notice } from "./ui/Notice";

interface DataTransformProps {
  data: CSVData;
  onPendingChange?: (pending: boolean) => void;
  /**
   * Transformed data (null without transforms) and a key of what changes its
   * content: filters and hidden columns, not the sort order.
   */
  onTransformed?: (data: CSVData | null, contentKey: string) => void;
}

/** Wait before applying filter edits, so typing does not recompute on each key. */
const FILTER_DEBOUNCE_MS = 300;

const isActiveFilter = (f: ColumnFilter) =>
  !!f.value || f.operator === "empty" || f.operator === "not_empty";

type Section = "columns" | "sort" | "filters";

export function DataTransform({
  data,
  onTransformed,
  onPendingChange,
}: DataTransformProps) {
  const [filters, setFilters] = useState<ColumnFilter[]>([]);
  const [excludedColumns, setExcludedColumns] = useState<Set<string>>(
    new Set(),
  );
  const [sortConfig, setSortConfig] = useState<SortConfig | null>(null);
  const [openSections, setOpenSections] = useState<Set<Section>>(new Set());

  const toggleSection = (section: Section) => {
    setOpenSections((prev) => {
      const next = new Set(prev);
      if (next.has(section)) {
        next.delete(section);
      } else {
        next.add(section);
      }
      return next;
    });
  };

  const addFilter = () => {
    if (!data.headers[0]) return;
    setFilters((prev) => [
      ...prev,
      { column: data.headers[0]!, operator: "contains", value: "" },
    ]);
  };

  const removeFilter = (index: number) => {
    setFilters((prev) => prev.filter((_, i) => i !== index));
  };

  const updateFilter = (index: number, updates: Partial<ColumnFilter>) => {
    setFilters((prev) =>
      prev.map((f, i) => (i === index ? { ...f, ...updates } : f)),
    );
  };

  const toggleColumn = (col: string) => {
    setExcludedColumns((prev) => {
      const next = new Set(prev);
      if (!next.has(col) && next.size >= data.headers.length - 1) return prev;
      if (next.has(col)) {
        next.delete(col);
      } else {
        next.add(col);
      }
      return next;
    });
  };

  const resetAll = () => {
    setFilters([]);
    setExcludedColumns(new Set());
    setSortConfig(null);
  };

  const [appliedFilters, setAppliedFilters] = useState(filters);
  useEffect(() => {
    const timer = setTimeout(
      () => setAppliedFilters(filters),
      FILTER_DEBOUNCE_MS,
    );
    return () => clearTimeout(timer);
  }, [filters]);

  const hasTransforms =
    appliedFilters.some(isActiveFilter) ||
    excludedColumns.size > 0 ||
    sortConfig !== null;
  const contentKey = useMemo(() => {
    const active = appliedFilters.filter(isActiveFilter);
    return active.length || excludedColumns.size
      ? JSON.stringify([active, [...excludedColumns].sort()])
      : "";
  }, [appliedFilters, excludedColumns]);
  const task = useMemo(
    () => ({
      data,
      options: {
        filters: appliedFilters,
        excludedColumns: [...excludedColumns],
        sort: sortConfig,
      },
    }),
    [data, appliedFilters, excludedColumns, sortConfig],
  );
  const asyncTask = useDataTask(
    "transform",
    hasTransforms && data.rowCount >= 10000 ? task : null,
  );
  const transformedData = useMemo(
    () =>
      data.rowCount >= 10000 && hasTransforms
        ? asyncTask.result
        : transformData(data, task.options),
    [data, task, asyncTask.result, hasTransforms],
  );
  useEffect(() => {
    onPendingChange?.(asyncTask.pending || !!asyncTask.error);
    return () => onPendingChange?.(false);
  }, [asyncTask.pending, asyncTask.error, onPendingChange]);

  // Auto-apply transforms to downstream analysis
  useEffect(() => {
    if (!onTransformed || !transformedData) return;
    onTransformed(hasTransforms ? transformedData : null, contentKey);
  }, [transformedData, hasTransforms, contentKey, onTransformed]);

  const handleExport = useCallback(() => {
    if (!transformedData) return;
    downloadCSV(
      toCSV(transformedData.headers, transformedData.rows),
      "transformed-data.csv",
    );
  }, [transformedData]);

  const activeFiltersCount = filters.filter(isActiveFilter).length;

  const hiddenCount = excludedColumns.size;
  const sections: {
    id: Section;
    label: string;
    icon: ReactNode;
    /** What is applied, shown on the button. */
    state: string | number | false | null;
  }[] = [
    {
      id: "columns",
      label: "Columns",
      icon: <Columns3 aria-hidden="true" />,
      state: hiddenCount > 0 && `${hiddenCount} hidden`,
    },
    {
      id: "sort",
      label: "Sort",
      icon: <ArrowDownUp aria-hidden="true" />,
      state:
        sortConfig &&
        `${sortConfig.column}, ${sortConfig.direction === "asc" ? "ascending" : "descending"}`,
    },
    {
      id: "filters",
      label: "Filters",
      icon: <Filter aria-hidden="true" />,
      state: activeFiltersCount > 0 && activeFiltersCount,
    },
  ];

  // A fragment: the buttons sit in the toolbar of the table, and what they open
  // takes the whole width under it
  return (
    <>
      {sections.map(({ id, label, icon, state }) => (
        <Button
          key={id}
          variant="ghost"
          icon={icon}
          aria-label={state ? `${label}: ${state}` : label}
          aria-expanded={openSections.has(id)}
          onClick={() => toggleSection(id)}
        >
          {label}
          {state && (
            <Badge tone="accent" className="max-w-40">
              <span className="truncate">{state}</span>
            </Badge>
          )}
        </Button>
      ))}
      {hasTransforms && (
        <>
          <Button
            variant="ghost"
            icon={<Undo2 aria-hidden="true" />}
            onClick={resetAll}
          >
            Reset
          </Button>
          <p className="text-muted text-xs tabular-nums">
            {transformedData?.rowCount ?? "…"} of {data.rowCount} rows
          </p>
        </>
      )}
      <Button
        variant="ghost"
        icon={<Download aria-hidden="true" />}
        disabled={!transformedData}
        onClick={handleExport}
        className="sm:ml-auto"
      >
        <span className="max-sm:sr-only">Export CSV</span>
      </Button>

      {asyncTask.pending && (
        <p role="status" className="text-muted order-last basis-full text-xs">
          Applying transforms…
        </p>
      )}
      {asyncTask.error && (
        <Notice tone="danger" role="alert" className="order-last basis-full">
          {asyncTask.error}
        </Notice>
      )}

      {openSections.has("columns") && (
        <div
          role="group"
          aria-label="Visible columns"
          className="animate-appear border-line order-last flex max-h-32 basis-full flex-wrap gap-1 overflow-y-auto border-t pt-2"
        >
          {data.headers.map((header) => (
            <button
              key={header}
              type="button"
              onClick={() => toggleColumn(header)}
              aria-pressed={!excludedColumns.has(header)}
              title={
                excludedColumns.has(header)
                  ? "Show this column"
                  : "Hide this column"
              }
              className="border-line-strong text-faint hover:bg-hover aria-pressed:text-foreground h-6 max-w-60 truncate rounded-md border border-dashed px-2 text-xs line-through transition-colors aria-pressed:border-solid aria-pressed:no-underline pointer-coarse:h-9"
            >
              {header}
            </button>
          ))}
        </div>
      )}

      {openSections.has("sort") && (
        <div className="animate-appear border-line order-last flex basis-full flex-wrap items-center gap-1.5 border-t pt-2">
          <Select
            aria-label="Sort by"
            className="max-w-60"
            value={sortConfig?.column ?? ""}
            onChange={(e) =>
              setSortConfig(
                e.target.value
                  ? {
                      column: e.target.value,
                      direction: sortConfig?.direction ?? "asc",
                    }
                  : null,
              )
            }
          >
            <option value="">No sort</option>
            {data.headers.map((h) => (
              <option key={h} value={h}>
                {h}
              </option>
            ))}
          </Select>
          {sortConfig && (
            <Select
              aria-label="Sort direction"
              value={sortConfig.direction}
              onChange={(e) =>
                setSortConfig({
                  ...sortConfig,
                  direction: e.target.value as "asc" | "desc",
                })
              }
            >
              <option value="asc">Ascending</option>
              <option value="desc">Descending</option>
            </Select>
          )}
          <p className="text-muted text-xs">
            Also applies to the export and the analyses.
          </p>
        </div>
      )}

      {openSections.has("filters") && (
        <div className="animate-appear border-line order-last flex basis-full flex-col items-start gap-1.5 border-t pt-2">
          {filters.map((filter, i) => (
            <div key={i} className="flex flex-wrap items-center gap-1.5">
              <span className="text-muted w-10 text-xs">
                {i === 0 ? "Where" : "and"}
              </span>
              <Select
                aria-label={`Filter ${i + 1} column`}
                className="max-w-44"
                value={filter.column}
                onChange={(e) => updateFilter(i, { column: e.target.value })}
              >
                {data.headers.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </Select>
              <Select
                aria-label={`Filter ${i + 1} condition`}
                value={filter.operator}
                onChange={(e) =>
                  updateFilter(i, {
                    operator: e.target.value as ColumnFilter["operator"],
                  })
                }
              >
                <option value="contains">contains</option>
                <option value="eq">equals</option>
                <option value="neq">not equals</option>
                <option value="gt">greater than</option>
                <option value="lt">less than</option>
                <option value="empty">is empty</option>
                <option value="not_empty">is not empty</option>
              </Select>
              {filter.operator !== "empty" &&
                filter.operator !== "not_empty" && (
                  <Input
                    type="text"
                    aria-label={`Filter ${i + 1} value`}
                    className="w-44"
                    value={filter.value}
                    onChange={(e) => updateFilter(i, { value: e.target.value })}
                    placeholder={
                      filter.operator === "gt" || filter.operator === "lt"
                        ? "Number..."
                        : "Value..."
                    }
                  />
                )}
              <IconButton
                variant="danger"
                label={`Remove filter ${i + 1}`}
                onClick={() => removeFilter(i)}
              >
                <X aria-hidden="true" />
              </IconButton>
            </div>
          ))}
          <Button
            variant="ghost"
            size="sm"
            icon={<Plus aria-hidden="true" />}
            onClick={addFilter}
          >
            Add filter
          </Button>
        </div>
      )}

      {hasTransforms && transformedData?.rowCount === 0 && (
        <Notice tone="warning" className="order-last basis-full">
          No rows match your current filters. Try adjusting your conditions.
        </Notice>
      )}
    </>
  );
}
