"use client";

import {
  useState,
  useMemo,
  useDeferredValue,
  useRef,
  type ReactNode,
} from "react";
import {
  CalendarDays,
  ChartNoAxesColumn,
  ChevronDown,
  ChevronUp,
  Hash,
  Search,
  ToggleLeft,
  Type,
} from "lucide-react";
import type { ColumnProfile } from "~/lib/column-profile";
import { useTableRows } from "~/lib/use-data-task";
import type { CSVData } from "~/lib/csv-parser";
import { ColumnOverview } from "./ColumnOverview";
import { Button } from "./ui/Button";
import { Input, Select } from "./ui/Field";
import { Pager } from "./ui/Pager";
import { cx } from "./ui/cx";

const TYPE_ICONS = {
  number: Hash,
  date: CalendarDays,
  boolean: ToggleLeft,
  string: Type,
};

interface DataTableProps {
  data: CSVData;
  /** Controls next to the search field. */
  toolbar?: ReactNode;
  /** Shown under the table, before the page controls. */
  status?: ReactNode;
  /** The shape of each column, in the order of the columns, once computed. */
  profiles?: ColumnProfile[];
}

export function DataTable({ data, toolbar, status, profiles }: DataTableProps) {
  const [overview, setOverview] = useState(true);
  // By name, so a sort survives columns being added, removed or reordered
  const [sortColumn, setSortColumn] = useState<string | null>(null);
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">("asc");
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(50);

  const [query, setQuery] = useState("");
  const deferredQuery = useDeferredValue(query);
  const sort = useMemo(
    () =>
      sortColumn !== null && data.headers.includes(sortColumn)
        ? { column: sortColumn, direction: sortDirection }
        : null,
    [data.headers, sortColumn, sortDirection],
  );
  const asyncTask = useTableRows(data, deferredQuery, sort);
  const sortedRows = asyncTask.rows;
  const totalPages = Math.max(1, Math.ceil(sortedRows.length / rowsPerPage));
  const currentPage = Math.min(page, totalPages - 1);
  const paginatedRows = sortedRows.slice(
    currentPage * rowsPerPage,
    (currentPage + 1) * rowsPerPage,
  );

  const handleSort = (column: string) => {
    if (sortColumn === column) {
      setSortDirection((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortColumn(column);
      setSortDirection("asc");
    }
    setPage(0);
  };

  // The numbers are the rows of the data, as in the list of anomalies: a search
  // or a sort of this view only would make them wrong
  const isNumbered = !sort && !deferredQuery.trim();
  const isNumber = data.headers.map(
    (_, i) => data.columns[i]?.type === "number",
  );

  const scrollRef = useRef<HTMLDivElement>(null);
  const goTo = (next: number) => {
    setPage(next);
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="border-line flex flex-wrap items-center gap-1.5 border-b py-2 pr-11 pl-3">
        <div className="relative max-sm:basis-3/4 sm:w-60">
          <Search
            className="text-faint pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2"
            aria-hidden="true"
          />
          <Input
            type="search"
            aria-label="Search visible columns"
            aria-describedby="table-search-hint"
            title="Search changes this view only. Analyses and exports use every row your filters keep."
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              goTo(0);
            }}
            placeholder="Search all rows…"
            className="w-full pl-8"
          />
          <p id="table-search-hint" className="sr-only">
            Search changes this view only. Analyses and exports use every row
            your filters keep.
          </p>
        </div>
        <Button
          variant="ghost"
          icon={<ChartNoAxesColumn aria-hidden="true" />}
          aria-pressed={overview}
          onClick={() => setOverview(!overview)}
          title="Show the shape of each column under its name"
        >
          <span className="max-2xl:sr-only">Overview</span>
        </Button>
        {toolbar}
      </div>

      {asyncTask.error && (
        <p role="alert" className="text-ui text-danger px-3 py-2">
          {asyncTask.error}
        </p>
      )}
      <div ref={scrollRef} className="min-h-48 flex-1 overflow-auto">
        <table className="text-ui min-w-full">
          <thead>
            <tr>
              <th
                scope="col"
                className="border-line-strong bg-panel sticky top-0 z-10 w-px border-b py-0 pr-2 pl-3"
              >
                <span className="sr-only">Row</span>
              </th>
              {data.headers.map((header, i) => {
                const type = data.columns[i]?.type ?? "string";
                const TypeIcon = TYPE_ICONS[type];
                return (
                  <th
                    scope="col"
                    aria-sort={
                      sort?.column === header
                        ? sortDirection === "asc"
                          ? "ascending"
                          : "descending"
                        : "none"
                    }
                    key={`header-${header}-${i}`}
                    className="border-line-strong bg-panel sticky top-0 z-10 border-b p-0 align-top font-medium"
                  >
                    <button
                      type="button"
                      onClick={() => handleSort(header)}
                      className={cx(
                        "hover:bg-hover flex h-9 w-full items-center gap-1.5 px-3 whitespace-nowrap focus-visible:-outline-offset-2",
                        // The name lines up with the numbers under it
                        isNumber[i] && "justify-end",
                      )}
                    >
                      <span className="max-w-64 truncate">{header}</span>
                      <span className="order-first flex" title={type}>
                        <TypeIcon
                          className="text-accent size-3.5"
                          aria-hidden="true"
                        />
                      </span>
                      <span className="sr-only">{type}</span>
                      {sort?.column === header &&
                        (sortDirection === "asc" ? (
                          <ChevronUp className="text-accent size-3.5" />
                        ) : (
                          <ChevronDown className="text-accent size-3.5" />
                        ))}
                    </button>
                    {overview && profiles !== undefined && (
                      <ColumnOverview profile={profiles?.[i]} type={type} />
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {!paginatedRows.length && !asyncTask.pending && (
              <tr>
                <td
                  colSpan={data.headers.length + 1}
                  className="text-muted px-3 py-8 text-center"
                >
                  No matching rows
                </td>
              </tr>
            )}
            {paginatedRows.map((row, rowIndex) => {
              const position = currentPage * rowsPerPage + rowIndex;
              return (
                <tr key={`row-${position}`} className="group/row">
                  <td className="border-line text-faint group-hover/row:bg-hover border-b py-0 pr-2 pl-3 text-right text-[11px] tabular-nums select-none">
                    {isNumbered && position + 1}
                  </td>
                  {row.map((cell, cellIndex) => (
                    <td
                      key={`cell-${position}-${cellIndex}`}
                      className={cx(
                        "border-line group-hover/row:bg-hover h-8 border-b px-3 py-0",
                        isNumber[cellIndex] && "text-right tabular-nums",
                      )}
                    >
                      {cell === "" || cell == null ? (
                        <span className="text-faint italic">empty</span>
                      ) : (
                        <span
                          className={cx(
                            "block max-w-72 truncate",
                            isNumber[cellIndex] && "ml-auto",
                          )}
                          title={String(cell)}
                        >
                          {cell}
                        </span>
                      )}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="border-line flex flex-wrap items-center gap-x-4 gap-y-1 border-t px-3 py-1.5">
        {status}
        <div className="ml-auto flex flex-wrap items-center gap-x-3 gap-y-1">
          {asyncTask.pending && (
            <p role="status" className="text-muted text-xs">
              Updating table…
            </p>
          )}
          <label className="text-muted flex items-center gap-1.5 text-xs">
            <span className="max-sm:sr-only">Rows per page</span>
            <Select
              size="sm"
              value={rowsPerPage}
              onChange={(e) => {
                setRowsPerPage(Number(e.target.value));
                goTo(0);
              }}
            >
              {[10, 25, 50, 100].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </Select>
          </label>
          <Pager
            page={currentPage}
            pageSize={rowsPerPage}
            total={sortedRows.length}
            onChange={goTo}
          />
        </div>
      </div>
    </div>
  );
}
