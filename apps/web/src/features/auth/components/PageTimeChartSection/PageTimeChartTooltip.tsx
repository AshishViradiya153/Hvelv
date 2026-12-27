"use client";

import Image from "next/image";
import { useLingui } from "@lingui/react/macro";

import { initials } from "@hvelv/shared/lib/initials";
import { clamp as clampNumber } from "@hvelv/shared/lib/math";
import { cn } from "@hvelv/ui/lib/utils";

import { formatTime } from "@/lib/utils/text/format";

import type { HoverState, PageTimePoint, PageTimeViewer } from "./types";

interface PageTimeChartTooltipProps {
  hover: Exclude<HoverState, null>;
  points: PageTimePoint[];
  viewer: PageTimeViewer;
  chartCardSize: { width: number; height: number };
}

export function PageTimeChartTooltip({
  hover,
  points,
  viewer,
  chartCardSize,
}: PageTimeChartTooltipProps) {
  const { t } = useLingui();
  const viewerName =
    typeof viewer.name === "string" ? viewer.name : t(viewer.name);

  const pageNumber = points[hover.index]?.page ?? "";
  const seconds = points[hover.index]?.seconds ?? 0;

  return (
    <div
      className={cn(
        "pointer-events-none absolute z-20",
        "bg-background text-foreground border-border/60 border shadow-sm",
        "px-3 py-2 font-mono text-xs",
      )}
      style={(() => {
        const tooltipW = 248;
        const tooltipH = 86;
        const pad = 10;

        const left = clampNumber(
          hover.x + 14,
          pad,
          Math.max(pad, chartCardSize.width - tooltipW - pad),
        );

        const above = hover.y - (tooltipH + 14);
        const top =
          above >= pad
            ? above
            : clampNumber(
                hover.y + 14,
                pad,
                Math.max(pad, chartCardSize.height - tooltipH - pad),
              );

        return { left, top, width: tooltipW };
      })()}
      aria-hidden
    >
      <div className="mb-2 flex items-center gap-2 font-sans">
        {viewer.avatarUrl ? (
          <Image
            src={viewer.avatarUrl}
            alt={viewerName}
            width={28}
            height={28}
            unoptimized
            className="bg-muted h-7 w-7 rounded-full object-cover"
          />
        ) : (
          <div
            className="bg-muted text-foreground flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-semibold"
            aria-hidden
          >
            {initials(viewerName, null, "V")}
          </div>
        )}
        <div className="min-w-0">
          <div className="text-foreground truncate text-xs font-semibold">
            {viewerName}
          </div>
          <div className="text-muted-foreground truncate text-[11px]">
            {viewer.email}
          </div>
        </div>
      </div>

      <div className="font-medium">{t`Page ${pageNumber}`}</div>
      <div className="text-muted-foreground mt-0.5">
        {t`time spent:`} {formatTime(seconds)}
      </div>
    </div>
  );
}
