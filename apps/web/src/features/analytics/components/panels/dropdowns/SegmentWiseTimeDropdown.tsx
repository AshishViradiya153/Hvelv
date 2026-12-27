"use client";

import { memo, useMemo, useState } from "react";
import { useLingui } from "@lingui/react/macro";

import { formatTime } from "@/lib/utils/text/format";

import { ChartListDropdown, ChartListSortButton } from "./ChartListDropdown";

export interface SegmentTime {
  label: string;
  duration: number;
  timestamp: string;
}

interface SegmentTimeProps {
  segments: SegmentTime[];
  align?: "start" | "center" | "end" | undefined;
}

export const SegmentWiseTimeDropdown = memo(function SegmentWiseTimeDropdown({
  segments,
  align = "end",
}: SegmentTimeProps) {
  const { t } = useLingui();
  const [sortAscending, setSortAscending] = useState(true);
  const sortedSegments = useMemo(() => {
    return segments.toSorted((a, b) => {
      const diff = a.duration - b.duration;
      return sortAscending ? diff : -diff;
    });
  }, [segments, sortAscending]);

  return (
    <ChartListDropdown
      triggerLabel={t`Show segment-wise time`}
      title={t`Segment-wise Time`}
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
      {sortedSegments.map((item, index) => (
        <div
          key={`${item.label}-${index}`}
          className="flex items-start justify-between gap-2 py-1 text-[11px]"
        >
          <div className="flex min-w-0 flex-col">
            <span className="text-foreground font-medium tabular-nums">
              {item.label}
            </span>
            <span className="text-muted-foreground truncate text-[10px]">
              {item.timestamp}
            </span>
          </div>
          <span className="text-foreground shrink-0 font-medium tabular-nums">
            {formatTime(item.duration)}
          </span>
        </div>
      ))}
    </ChartListDropdown>
  );
});
