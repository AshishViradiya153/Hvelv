"use client";

import { cn } from "../lib/utils";
import { Download, X } from "./icons";
import { Skeleton } from "./skeleton";
import {
  ViewerToolbarIconButton,
  ViewerToolbarSeparator,
  ViewerToolbarZoomControls,
} from "./viewerToolbar";
import { SHEET_VIEWER_ZOOM_OPTIONS } from "./viewerToolbarZoom";

const COLS = 6;
const ROWS = 14;

export function SheetSkeleton({
  isDark = false,
  tabs = false,
  className,
}: {
  isDark?: boolean | undefined;
  tabs?: boolean | undefined;
  className?: string | undefined;
}) {
  return (
    <div
      className={cn(
        "flex h-full min-h-0 flex-1 flex-col",
        isDark ? "bg-card" : "bg-muted/30",
        className,
      )}
      aria-busy
      aria-label="Loading spreadsheet"
    >
      <div className="bg-background relative flex min-h-12 shrink-0 flex-wrap items-center justify-between gap-2 border-b px-3 py-2">
        <Skeleton className="h-4 w-44 max-w-[40%]" />
        <div className="ml-auto flex min-w-0 flex-wrap items-center justify-end gap-1 pr-10">
          <ViewerToolbarZoomControls
            options={SHEET_VIEWER_ZOOM_OPTIONS}
            zoom={1}
            onZoomChange={() => undefined}
            disabled
          />
          <ViewerToolbarSeparator />
          <ViewerToolbarIconButton
            label="Download"
            icon={<Download className="size-4" />}
            disabled
            onClick={() => undefined}
          />
        </div>
        <div className="absolute top-0 right-3 flex h-12 items-center">
          <ViewerToolbarIconButton
            label="Close preview"
            icon={<X className="size-4" />}
            disabled
            onClick={() => undefined}
          />
        </div>
      </div>
      {tabs ? (
        <div className="bg-muted/30 flex shrink-0 gap-1 overflow-x-auto border-b px-3 py-2">
          {["w-20", "w-24", "w-16"].map((width) => (
            <button
              key={width}
              type="button"
              disabled
              aria-busy="true"
              className="shrink-0 cursor-not-allowed rounded-md px-3 py-1 text-sm"
            >
              <Skeleton className={cn("h-4", width)} />
            </button>
          ))}
        </div>
      ) : null}
      <div className="flex min-h-0 flex-1 flex-col gap-px overflow-hidden p-4 pt-3">
        <div className="flex gap-px">
          <Skeleton className="h-6 w-10 shrink-0 rounded-sm" />
          {Array.from({ length: COLS }, (_, i) => (
            <Skeleton
              key={`h-${i}`}
              className="h-6 min-w-24 flex-1 rounded-sm"
            />
          ))}
        </div>
        {Array.from({ length: ROWS }, (_, r) => (
          <div key={`r-${r}`} className="flex gap-px">
            <Skeleton className="h-7 w-10 shrink-0 rounded-sm" />
            {Array.from({ length: COLS }, (_, c) => (
              <Skeleton
                key={`c-${r}-${c}`}
                className="h-7 min-w-24 flex-1 rounded-sm"
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
