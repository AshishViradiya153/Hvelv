"use client";

import { memo, useMemo } from "react";

import type { TimeMarkerPoint } from "@/features/analytics/components/VideoAudioViewChart/types";

import { calculateMinorTickInterval } from "./useTimeMarkerInterval";

export interface TimeMarkersProps {
  documentLength: number;
  timeMarkerInterval: number;
}

export const TimeMarkers = memo(
  ({ documentLength, timeMarkerInterval }: TimeMarkersProps) => {
    const minorTickInterval = useMemo(() => {
      return calculateMinorTickInterval(timeMarkerInterval);
    }, [timeMarkerInterval]);

    const majorMarkers = useMemo((): TimeMarkerPoint[] => {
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

    const minorMarkers = useMemo((): TimeMarkerPoint[] => {
      const markers: TimeMarkerPoint[] = [];
      const count = Math.ceil(documentLength / minorTickInterval) + 1;

      for (let i = 0; i < count; i++) {
        const time = i * minorTickInterval;
        if (time > documentLength) break;

        const ratio = time / timeMarkerInterval;
        const isMajorMarker = Math.abs(ratio - Math.round(ratio)) < 0.001;

        if (!isMajorMarker) {
          markers.push({
            time,
            position: (time / documentLength) * 100,
          });
        }
      }

      return markers;
    }, [documentLength, minorTickInterval, timeMarkerInterval]);

    return (
      <>
        {majorMarkers.map(({ time, position }) => (
          <div
            key={`major-${time}`}
            className="border-muted absolute top-0 bottom-0 border-l"
            style={{ left: `${position}%` }}
          />
        ))}
        {minorMarkers.map(({ time, position }) => (
          <div
            key={`minor-${time}`}
            className="border-muted/50 absolute border-l"
            style={{
              left: `${position}%`,
              top: "20%",
              bottom: "20%",
            }}
          />
        ))}
      </>
    );
  },
);
TimeMarkers.displayName = "TimeMarkers";
