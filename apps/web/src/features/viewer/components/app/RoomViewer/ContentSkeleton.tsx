"use client";

import { Skeleton } from "@hvelv/ui/components/skeleton";
import { cn } from "@hvelv/ui/lib/utils";

import { VIEWER_CONTENT } from "@/features/viewer/components/app/chrome/nav/viewerLayout";
import {
  VIEWER_DATAROOM_LAYOUT,
  type ViewerDataroomContentLayout,
} from "@/features/viewer/shared/branding/viewerBrandKit.ts";

/** Never a full-page boot: always sits under the real header + banner. */
export function ContentSkeleton({
  layout = VIEWER_DATAROOM_LAYOUT,
  className,
  bare = false,
  rowCount = 8,
  itemCount = 10,
}: {
  layout?: ViewerDataroomContentLayout | undefined;
  className?: string | undefined;
  bare?: boolean | undefined;
  rowCount?: number | undefined;
  itemCount?: number | undefined;
}) {
  const pad = !bare && VIEWER_CONTENT;
  if (layout === "TABLE") {
    return (
      <div className={cn("flex flex-col gap-2", pad, className)} aria-hidden>
        <Skeleton className="h-9 w-full rounded-md" />
        {Array.from({ length: rowCount }).map((_, i) => (
          <Skeleton key={i} className="h-10 w-full rounded-md opacity-80" />
        ))}
      </div>
    );
  }

  return (
    <div
      className={cn(
        "grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-5 md:grid-cols-4 lg:grid-cols-5",
        pad,
        className,
      )}
      aria-hidden
    >
      {Array.from({ length: itemCount }).map((_, i) => (
        <Skeleton key={i} className="aspect-square w-full rounded-lg" />
      ))}
    </div>
  );
}
