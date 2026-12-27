"use client";

import { memo, useMemo } from "react";

import { NOT_MEASURED } from "@/features/analytics/shared/utils/analytics.ts";
import { formatDuration } from "@/lib/utils";

interface ViewDurationCellProps {
  totalDuration: number;
}

function ViewDurationCellComponent({ totalDuration }: ViewDurationCellProps) {
  const formattedDuration = useMemo(
    () =>
      totalDuration === NOT_MEASURED ? "-" : formatDuration(totalDuration),
    [totalDuration],
  );

  return (
    <div className="flex items-center gap-2">
      <span className="text-muted-foreground">{formattedDuration}</span>
    </div>
  );
}

export const ViewDurationCell = memo(ViewDurationCellComponent);
ViewDurationCell.displayName = "ViewDurationCell";
