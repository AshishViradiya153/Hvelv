"use client";

import { Skeleton } from "../../skeleton";
import {
  CSV_SKELETON_COLUMN_COUNT,
  CSV_SKELETON_ROW_COUNT,
} from "../constants";

export function CsvViewerGridSkeleton() {
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-px overflow-hidden pt-3">
      <div className="flex gap-px">
        <Skeleton className="h-6 w-10 shrink-0 rounded-sm" />
        {Array.from({ length: CSV_SKELETON_COLUMN_COUNT }, (_, index) => (
          <Skeleton
            key={`header-${index}`}
            className="h-6 min-w-24 flex-1 rounded-sm"
          />
        ))}
      </div>
      {Array.from({ length: CSV_SKELETON_ROW_COUNT }, (_, rowIndex) => (
        <div key={`row-${rowIndex}`} className="flex gap-px">
          <Skeleton className="h-7 w-10 shrink-0 rounded-sm" />
          {Array.from({ length: CSV_SKELETON_COLUMN_COUNT }, (_, colIndex) => (
            <Skeleton
              key={`cell-${rowIndex}-${colIndex}`}
              className="h-7 min-w-24 flex-1 rounded-sm"
            />
          ))}
        </div>
      ))}
    </div>
  );
}
