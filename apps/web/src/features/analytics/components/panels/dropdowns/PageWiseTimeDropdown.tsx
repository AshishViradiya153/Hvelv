"use client";

import { memo, useMemo, useState } from "react";
import { useLingui } from "@lingui/react/macro";

import { formatDurationSeconds } from "@/features/analytics/shared/utils/analytics.ts";

import { ChartListDropdown, ChartListSortButton } from "./ChartListDropdown";

interface PageWiseTimeDropdownProps {
  pageRecord: Array<{ page: string; duration: number }>;
  align?: "start" | "center" | "end" | undefined;
}

export const PageWiseTimeDropdown = memo(function PageWiseTimeDropdown({
  pageRecord,
  align = "end",
}: PageWiseTimeDropdownProps) {
  const { t } = useLingui();
  const [sortAscending, setSortAscending] = useState(true);
  const sorted = useMemo(() => {
    return pageRecord.toSorted((a, b) => {
      const diff = a.duration - b.duration;
      return sortAscending ? diff : -diff;
    });
  }, [pageRecord, sortAscending]);

  return (
    <ChartListDropdown
      triggerLabel={t`Show page-wise time`}
      title={t`Page-wise Time`}
      align={align}
      headerAction={
        <ChartListSortButton
          ascending={sortAscending}
          onToggle={() => setSortAscending((prev) => !prev)}
          ascendingLabel={t`Sort ascending`}
          descendingLabel={t`Sort descending`}
        />
      }
    >
      {sorted.map((item) => (
        <div
          key={item.page}
          className="flex items-center justify-between gap-2 py-1 text-xs"
        >
          <span className="text-muted-foreground">{item.page}</span>
          <span className="text-foreground font-medium tabular-nums">
            {formatDurationSeconds(item.duration)}
          </span>
        </div>
      ))}
    </ChartListDropdown>
  );
});
