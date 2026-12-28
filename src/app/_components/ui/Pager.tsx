import { ChevronLeft, ChevronRight } from "lucide-react";
import { IconButton } from "./Button";

/** "1-50 of 1240", and the buttons to the pages around it. */
export function Pager({
  page,
  pageSize,
  total,
  onChange,
}: {
  page: number;
  pageSize: number;
  total: number;
  onChange: (page: number) => void;
}) {
  const last = Math.max(0, Math.ceil(total / pageSize) - 1);
  return (
    <div className="flex items-center gap-1">
      <span className="text-muted mr-1 text-xs tabular-nums">
        {total ? page * pageSize + 1 : 0}-
        {Math.min((page + 1) * pageSize, total)} of {total}
      </span>
      <IconButton
        label="Previous page"
        disabled={page === 0}
        onClick={() => onChange(Math.max(0, page - 1))}
      >
        <ChevronLeft aria-hidden="true" />
      </IconButton>
      <IconButton
        label="Next page"
        disabled={page >= last}
        onClick={() => onChange(Math.min(last, page + 1))}
      >
        <ChevronRight aria-hidden="true" />
      </IconButton>
    </div>
  );
}
