"use client";

import { memo, useCallback, useMemo, useState } from "react";
import { useLingui } from "@lingui/react/macro";

import { cn } from "@hvelv/ui/lib/utils";

import { formatTime } from "@/lib/utils/text/format";

import { ChartListDropdown, ChartListSortButton } from "./ChartListDropdown";

interface TimeWiseViewerRow {
  time: number;
  uniqueViews: number;
  totalViews: number;
}

interface ViewerTimeProps {
  rows: TimeWiseViewerRow[];
  align?: "start" | "center" | "end" | undefined;
  bucketSize?: number | undefined;
}

export const TimeWiseViewersDropdown = memo(function TimeWiseViewersDropdown({
  rows,
  align = "end",
  bucketSize = 1,
}: ViewerTimeProps) {
  const { t } = useLingui();
  const [sortAscending, setSortAscending] = useState(true);
  const [sortBy, setSortBy] = useState<"unique" | "total">("unique");

  const sortedRows = useMemo(() => {
    return rows.toSorted((a, b) => {
      const valueA = sortBy === "unique" ? a.uniqueViews : a.totalViews;
      const valueB = sortBy === "unique" ? b.uniqueViews : b.totalViews;
      const diff = valueA - valueB;
      return sortAscending ? diff : -diff;
    });
  }, [rows, sortAscending, sortBy]);

  const handleSortByClick = useCallback(
    (e: React.MouseEvent, newSortBy: "unique" | "total") => {
      e.preventDefault();
      e.stopPropagation();
      if (sortBy === newSortBy) {
        setSortAscending((prev) => !prev);
      } else {
        setSortBy(newSortBy);
        setSortAscending(true);
      }
    },
    [sortBy],
  );

  const formatBucketLabel = useCallback(
    (time: number) => {
      if (bucketSize <= 1) return formatTime(time);
      return `${formatTime(time)}–${formatTime(time + bucketSize - 1)}`;
    },
    [bucketSize],
  );

  return (
    <ChartListDropdown
      triggerLabel={t`Show time-wise viewers`}
      title={t`Time-wise Viewers`}
      align={align}
      wide
      headerAction={
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={(e) => handleSortByClick(e, "unique")}
            className={cn(
              "hover:bg-accent flex h-6 items-center justify-center rounded px-2 text-xs transition-colors",
              sortBy === "unique" && "bg-accent",
            )}
            aria-label={t`Sort by unique viewers`}
          >
            {t`Unique`}
          </button>
          <button
            type="button"
            onClick={(e) => handleSortByClick(e, "total")}
            className={cn(
              "hover:bg-accent flex h-6 items-center justify-center rounded px-2 text-xs transition-colors",
              sortBy === "total" && "bg-accent",
            )}
            aria-label={t`Sort by total views`}
          >
            {t`Total`}
          </button>
          <ChartListSortButton
            ascending={sortAscending}
            onToggle={() => setSortAscending((prev) => !prev)}
            ascendingLabel={t`Sort ascending`}
            descendingLabel={t`Sort descending`}
          />
        </div>
      }
    >
      {sortedRows.map((row) => (
        <div
          key={row.time}
          className="flex items-center justify-between gap-2 py-1 text-[11px]"
        >
          <span className="text-muted-foreground">
            {formatBucketLabel(row.time)}
          </span>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5">
              <span className="text-muted-foreground text-[10px]">
                {t`Unique:`}
              </span>
              <span className="text-foreground font-medium tabular-nums">
                {row.uniqueViews.toLocaleString()}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-muted-foreground text-[10px]">
                {t`Total:`}
              </span>
              <span className="text-foreground font-medium tabular-nums">
                {row.totalViews.toLocaleString()}
              </span>
            </div>
          </div>
        </div>
      ))}
    </ChartListDropdown>
  );
});
