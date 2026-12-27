"use client";

import { memo, useMemo } from "react";

import type { TimeMarkerPoint } from "@/features/analytics/components/VideoAudioViewChart/types";

export interface XAxisLabelsProps {
  documentLength: number;
  timeMarkerInterval: number;
  formatTime: (seconds: number) => string;
}

export const XAxisLabels = memo(
  ({ documentLength, timeMarkerInterval, formatTime }: XAxisLabelsProps) => {
    const labels = useMemo((): TimeMarkerPoint[] => {
      const count = Math.ceil(documentLength / timeMarkerInterval) + 1;
      return Array.from({ length: count }, (_, i) => {
        const time = i * timeMarkerInterval;
        if (time > documentLength) return null;
        return {
          time,
          position: (time / documentLength) * 100,
        };
      }).filter((item): item is TimeMarkerPoint => item !== null);
    }, [documentLength, timeMarkerInterval]);

    return (
      <div className="relative mb-2 h-6 w-full">
        {labels.map(({ time, position }) => (
          <div
            key={time}
            className="text-muted-foreground absolute top-0 text-xs whitespace-nowrap"
            style={{
              left: `${position}%`,
              transform:
                position <= 0
                  ? "translateX(0)"
                  : position >= 100
                    ? "translateX(-100%)"
                    : "translateX(-50%)",
            }}
          >
            {formatTime(time)}
          </div>
        ))}
      </div>
    );
  },
);
XAxisLabels.displayName = "XAxisLabels";
