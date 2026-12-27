import * as React from "react";

import { cn } from "../lib/utils";

// Pure cover-display static (no client state): split from dataroomCover so
// display surfaces don't ship the interactive cover editor.
export const DATAROOM_COVER_FRAME_CLASS =
  "h-[30vh] max-h-[280px] min-h-[160px]";

export interface BannerDotsFallbackProps {
  readonly idPrefix?: string | undefined;
  readonly fadeHeightClassName?: string | undefined;
  readonly withOverlay?: boolean | undefined;
  readonly className?: string | undefined;
}

export function BannerDotsFallback({
  idPrefix = "banner-dots",
  fadeHeightClassName = "h-10",
  withOverlay = true,
  className,
}: BannerDotsFallbackProps) {
  const sanitized = React.useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const patternId = `${idPrefix}-${sanitized}`;
  return (
    <>
      <svg
        className={cn(
          "pointer-events-none absolute inset-0 h-full w-full select-none",
          className,
        )}
        aria-hidden="true"
      >
        <defs>
          <pattern
            id={patternId}
            x="0"
            y="0"
            width="20"
            height="20"
            patternUnits="userSpaceOnUse"
          >
            <circle
              className="text-muted dark:text-muted/40"
              cx="6"
              cy="6"
              r="4"
              fill="currentColor"
            />
          </pattern>
        </defs>
        <rect
          x="0"
          y="0"
          width="100%"
          height="100%"
          fill={`url(#${patternId})`}
        />
      </svg>
      {withOverlay ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 select-none"
        >
          <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.16),transparent_55%)] dark:bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.08),transparent_55%)]" />
          <div
            className={cn(
              "from-background absolute inset-x-0 bottom-0 bg-linear-to-t to-transparent",
              fadeHeightClassName,
            )}
          />
        </div>
      ) : null}
    </>
  );
}
