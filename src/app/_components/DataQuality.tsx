"use client";
import { useState } from "react";
import { ChevronDown } from "lucide-react";
import type { useDataTask } from "~/lib/use-data-task";
import type { CSVData } from "~/lib/csv-parser";
import { describeProfile } from "./ColumnOverview";
import { Button } from "./ui/Button";
import { cx } from "./ui/cx";

/** One line on the state of the data, that unfolds into the detail per column. */
export function DataQuality({
  data,
  task: { result, pending, error },
}: {
  data: CSVData;
  task: ReturnType<typeof useDataTask<"quality">>;
}) {
  const [open, setOpen] = useState(false);
  const missing = result?.columns.reduce((sum, c) => sum + c.missing, 0) ?? 0;
  const invalid = result?.columns.reduce((sum, c) => sum + c.invalid, 0) ?? 0;
  return (
    <>
      {open && result && (
        <section
          id="data-quality"
          aria-label="Quality by column"
          className="animate-appear order-first basis-full pb-1"
        >
          <div className="max-h-52 overflow-auto">
            <table className="w-full max-w-2xl text-left text-xs">
              <thead className="text-muted">
                <tr>
                  <th className="h-7 pr-4 font-medium">Column</th>
                  <th className="h-7 px-4 font-medium">Values</th>
                  <th className="h-7 px-4 text-right font-medium">Missing</th>
                  <th className="h-7 pl-4 text-right font-medium">
                    Type mismatches
                  </th>
                </tr>
              </thead>
              <tbody className="tabular-nums">
                {result.columns.map((c, i) => (
                  <tr key={c.name}>
                    <th
                      scope="row"
                      className="border-line h-7 max-w-60 truncate border-t pr-4 font-normal"
                    >
                      {c.name}
                    </th>
                    <td className="border-line text-muted h-7 border-t px-4 whitespace-nowrap">
                      {describeProfile(
                        result.profiles[i]!,
                        data.columns[i]?.type,
                      )}
                    </td>
                    {[c.missing, c.invalid].map((count, j) => (
                      <td
                        key={j}
                        className={cx(
                          "border-line h-7 border-t px-4 text-right last:pr-0",
                          count ? "text-warning font-medium" : "text-faint",
                        )}
                      >
                        {count}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-muted mt-2 max-w-2xl text-xs">
            Calculated in your browser; the data is never changed. Types are
            inferred from up to 1,000 values spread over the whole file, and
            mismatches are checked across all rows.
          </p>
        </section>
      )}
      <div className="text-muted flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs tabular-nums">
        {pending && <p role="status">Checking values and duplicates…</p>}
        {error && (
          <p role="alert" className="text-danger">
            {error}
          </p>
        )}
        {result && (
          <>
            <p>
              {result.rowCount} rows · {result.duplicateRows} repeated rows
              <span className="max-sm:sr-only">
                {" "}
                beyond the first occurrence
              </span>
            </p>
            <Button
              variant="ghost"
              size="sm"
              aria-expanded={open}
              aria-controls="data-quality"
              onClick={() => setOpen(!open)}
            >
              {missing || invalid
                ? `${missing} missing, ${invalid} mismatched`
                : "No missing or mismatched value"}
              <ChevronDown
                className={cx("transition-transform", !open && "rotate-180")}
                aria-hidden="true"
              />
            </Button>
          </>
        )}
      </div>
    </>
  );
}
