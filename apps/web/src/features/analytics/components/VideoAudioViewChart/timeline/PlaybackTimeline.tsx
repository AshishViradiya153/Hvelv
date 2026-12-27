"use client";

import { useRef } from "react";

import { usePlaybackHover } from "@/features/analytics/components/VideoAudioViewChart/data/usePlaybackHover";
import { PlaybackSegmentRow } from "@/features/analytics/components/VideoAudioViewChart/PlaybackSegmentRow";
import type { ChartRowDisplay } from "@/features/analytics/components/VideoAudioViewChart/types";

import { TimeMarkers } from "./TimeMarkers";
import {
  TIMELINE_PADDING_LEFT,
  useTimeMarkerInterval,
} from "./useTimeMarkerInterval";
import { XAxisLabels } from "./XAxisLabels";

export interface PlaybackTimelineProps {
  data: ChartRowDisplay[];
  chartHeight: number;
  effectiveDocumentLength: number;
  formatTime: (seconds: number) => string;
}

export function PlaybackTimeline({
  data,
  chartHeight,
  effectiveDocumentLength,
  formatTime,
}: PlaybackTimelineProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const timeMarkerInterval = useTimeMarkerInterval(
    containerRef,
    effectiveDocumentLength,
  );
  const {
    hoverTime,
    hoverPositionPx,
    hoverPositionPercent,
    timelineRef,
    handleMouseMove,
    handleMouseLeave,
  } = usePlaybackHover(effectiveDocumentLength);

  const rowHeight = 40;
  const flipHoverTooltip =
    hoverPositionPercent !== null && hoverPositionPercent > 80;

  return (
    <div
      ref={containerRef}
      className="relative w-full overflow-x-auto scroll-smooth"
      style={{ height: `${chartHeight}px` }}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
    >
      <svg
        className="pointer-events-none absolute right-0 left-0 w-full"
        style={{
          zIndex: 0,
          height: `${chartHeight}px`,
        }}
      >
        <defs>
          <pattern
            id="video-audio-pattern-dots"
            x="0"
            y="0"
            width="10"
            height="10"
            patternUnits="userSpaceOnUse"
          >
            <circle
              className="dark:text-muted/40 text-muted"
              cx="2"
              cy="2"
              r="1"
              fill="currentColor"
            />
          </pattern>
        </defs>
        <rect
          x="0"
          y="0"
          width="100%"
          height="100%"
          fill="url(#video-audio-pattern-dots)"
        />
      </svg>
      <div
        ref={timelineRef}
        className="relative w-full"
        style={{
          paddingLeft: `${TIMELINE_PADDING_LEFT}px`,
        }}
      >
        <XAxisLabels
          documentLength={effectiveDocumentLength}
          timeMarkerInterval={timeMarkerInterval}
          formatTime={formatTime}
        />

        {hoverTime !== null && hoverPositionPx !== null && (
          <div
            className="border-muted bg-background pointer-events-none absolute z-30 rounded border px-2 py-1 text-xs whitespace-nowrap shadow-lg"
            style={{
              left: `${Math.max(TIMELINE_PADDING_LEFT, hoverPositionPx - (flipHoverTooltip ? 0 : 30))}px`,
              top: "10px",
              transform: flipHoverTooltip ? "translateX(-100%)" : undefined,
            }}
          >
            {formatTime(hoverTime)}
          </div>
        )}

        <div className="relative h-full w-full" style={{ paddingTop: "6px" }}>
          <div
            className="pointer-events-none absolute right-0 bottom-0 left-0 overflow-hidden"
            style={{
              top: "6px",
              height: `${data.length * rowHeight}px`,
              zIndex: 1,
            }}
          >
            <TimeMarkers
              documentLength={effectiveDocumentLength}
              timeMarkerInterval={timeMarkerInterval}
            />

            {hoverTime !== null && hoverPositionPercent !== null && (
              <div
                className="bg-primary pointer-events-none absolute w-0.5"
                style={{
                  left: `${hoverPositionPercent}%`,
                  top: 0,
                  height: "100%",
                }}
              />
            )}
          </div>

          {data.map((segment, index) => (
            <PlaybackSegmentRow
              key={segment.row}
              segment={segment}
              index={index}
              documentLength={effectiveDocumentLength}
              rowHeight={rowHeight}
              formatTime={formatTime}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
