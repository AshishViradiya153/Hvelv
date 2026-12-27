"use client";

import { memo } from "react";
import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@hvelv/ui/components/tooltip";
import { cn } from "@hvelv/ui/lib/utils";

import { TIMELINE_PADDING_LEFT } from "@/features/analytics/components/VideoAudioViewChart/timeline/useTimeMarkerInterval";

import {
  PLAYBACK_TOOLTIP_INSET_X,
  PlaybackTooltipBody,
  PlaybackTooltipDot,
  PlaybackTooltipStateLine,
  PlaybackTooltipSummary,
  TOOLTIP_PANEL_CLASS,
} from "./PlaybackTooltip";
import type { ChartRowDisplay } from "./types";

const EVENTS_AT_TIME = msg`{segmentCount, plural, one {# event at this time} other {# events at this time}}`;

export interface PlaybackSegmentRowProps {
  segment: ChartRowDisplay;
  index: number;
  documentLength: number;
  rowHeight: number;
  formatTime: (seconds: number) => string;
}

export const PlaybackSegmentRow = memo(
  ({
    segment,
    index,
    documentLength,
    rowHeight,
    formatTime,
  }: PlaybackSegmentRowProps) => {
    const { i18n } = useLingui();
    const top = index * rowHeight;
    const isPlaceholder = segment._isPlaceholder === true;
    const firstSegment = segment.segments[0] ?? null;
    const segmentCount = segment.segments.length;
    const eventsAtThisTimeLabel = i18n._({
      ...EVENTS_AT_TIME,
      values: { segmentCount },
    });

    const allSegmentsSame =
      segment.segments.length > 0 &&
      firstSegment !== null &&
      segment.segments.every(
        (seg, index) =>
          index === 0 ||
          (seg.playbackRate === firstSegment.playbackRate &&
            seg.volume === firstSegment.volume &&
            seg.isMuted === firstSegment.isMuted &&
            seg.isFullscreen === firstSegment.isFullscreen &&
            seg.isFocused === firstSegment.isFocused),
      );

    return (
      <div
        className="absolute flex items-center"
        style={{
          height: `${rowHeight}px`,
          top: `${top}px`,
          left: 0,
          width: "100%",
          zIndex: 1,
        }}
      >
        <div
          className="text-muted-foreground absolute left-0 flex h-full items-center text-xs"
          style={{
            width: `${TIMELINE_PADDING_LEFT}px`,
            marginLeft: -TIMELINE_PADDING_LEFT,
          }}
        >
          {segment.timestampFormatted}
        </div>

        {segment.isZeroDuration ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <div
                className={cn(
                  "absolute h-8 w-1 cursor-pointer transition-opacity",
                  isPlaceholder
                    ? "bg-muted-foreground opacity-40"
                    : "bg-primary hover:opacity-80",
                )}
                style={{
                  left: `${(segment.startTime / documentLength) * 100}%`,
                  zIndex: 2,
                  ...(isPlaceholder && {
                    borderLeft: "2px dashed var(--muted-foreground)",
                  }),
                }}
              />
            </TooltipTrigger>
            <TooltipContent
              side="top"
              sideOffset={6}
              className="max-w-none border-0 bg-transparent px-0 py-0 text-[13px] leading-normal text-balance shadow-none [&>div]:flex [&>div]:flex-col [&>div]:items-stretch [&>div]:gap-0 [&>div>span]:block [&>div>span]:w-full [&>div>span]:min-w-0"
              onPointerDownOutside={(e) => e.preventDefault()}
            >
              {isPlaceholder ? (
                <div className={TOOLTIP_PANEL_CLASS}>
                  <div className={cn(PLAYBACK_TOOLTIP_INSET_X, "pt-1.5")}>
                    <PlaybackTooltipBody />
                  </div>
                </div>
              ) : (
                <div className={TOOLTIP_PANEL_CLASS}>
                  <PlaybackTooltipSummary
                    primaryLabel={formatTime(segment.startTime)}
                    recordedLabel={segment.timestampFormatted}
                    footerHint={
                      segmentCount > 1 ? eventsAtThisTimeLabel : undefined
                    }
                  />
                  {allSegmentsSame ? (
                    <div className={PLAYBACK_TOOLTIP_INSET_X}>
                      <PlaybackTooltipStateLine state={firstSegment} />
                    </div>
                  ) : (
                    <div
                      className={cn(PLAYBACK_TOOLTIP_INSET_X, "space-y-1.5")}
                    >
                      {segment.segments.map((seg, segIndex) => (
                        <div
                          key={segIndex}
                          className="text-secondary-foreground/80 flex min-w-0 flex-wrap items-center tabular-nums"
                        >
                          {segment.segments.length > 1 ? (
                            <>
                              <span className="text-secondary-foreground/45 shrink-0">
                                {segIndex + 1}.
                              </span>
                              <PlaybackTooltipDot />
                            </>
                          ) : null}
                          <PlaybackTooltipStateLine state={seg} />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </TooltipContent>
          </Tooltip>
        ) : allSegmentsSame ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <div
                className={cn(
                  "absolute h-8 cursor-pointer rounded transition-opacity",
                  isPlaceholder
                    ? "bg-muted-foreground border-muted-foreground border-2 border-dashed opacity-40"
                    : "bg-primary hover:opacity-80",
                )}
                style={{
                  left: `${(segment.startTime / documentLength) * 100}%`,
                  width: `${((segment.endTime - segment.startTime) / documentLength) * 100}%`,
                  zIndex: 2,
                }}
              />
            </TooltipTrigger>
            <TooltipContent
              side="top"
              sideOffset={6}
              className="max-w-none border-0 bg-transparent px-0 py-0 text-[13px] leading-normal text-balance shadow-none [&>div]:flex [&>div]:flex-col [&>div]:items-stretch [&>div]:gap-0 [&>div>span]:block [&>div>span]:w-full [&>div>span]:min-w-0"
              onPointerDownOutside={(e) => e.preventDefault()}
            >
              {isPlaceholder ? (
                <div className={TOOLTIP_PANEL_CLASS}>
                  <div className={cn(PLAYBACK_TOOLTIP_INSET_X, "pt-1.5")}>
                    <PlaybackTooltipBody />
                  </div>
                </div>
              ) : (
                <div className={TOOLTIP_PANEL_CLASS}>
                  <PlaybackTooltipSummary
                    primaryLabel={`${formatTime(segment.startTime)} – ${formatTime(segment.endTime)}`}
                    durationLabel={formatTime(segment.duration)}
                    recordedLabel={segment.timestampFormatted}
                  />
                  <div className={PLAYBACK_TOOLTIP_INSET_X}>
                    <PlaybackTooltipStateLine state={firstSegment} />
                  </div>
                </div>
              )}
            </TooltipContent>
          </Tooltip>
        ) : (
          <>
            {segment.segments.map((seg, segIndex) => {
              const segStartPercent = (seg.startTime / documentLength) * 100;
              const segWidthPercent =
                ((seg.endTime - seg.startTime) / documentLength) * 100;
              return (
                <Tooltip key={segIndex}>
                  <TooltipTrigger asChild>
                    <div
                      className={cn(
                        "absolute h-8 cursor-pointer rounded transition-opacity",
                        isPlaceholder
                          ? "bg-muted-foreground border-muted-foreground border-2 border-dashed opacity-40"
                          : "bg-primary hover:opacity-80",
                      )}
                      style={{
                        left: `${segStartPercent}%`,
                        width: `${segWidthPercent}%`,
                        zIndex: 2,
                      }}
                    />
                  </TooltipTrigger>
                  <TooltipContent
                    side="top"
                    sideOffset={6}
                    className="max-w-none border-0 bg-transparent px-0 py-0 text-[13px] leading-normal text-balance shadow-none [&>div]:flex [&>div]:flex-col [&>div]:items-stretch [&>div]:gap-0 [&>div>span]:block [&>div>span]:w-full [&>div>span]:min-w-0"
                    onPointerDownOutside={(e) => e.preventDefault()}
                  >
                    {isPlaceholder ? (
                      <div className={TOOLTIP_PANEL_CLASS}>
                        <div className={cn(PLAYBACK_TOOLTIP_INSET_X, "pt-1.5")}>
                          <PlaybackTooltipBody />
                        </div>
                      </div>
                    ) : (
                      <div className={TOOLTIP_PANEL_CLASS}>
                        <PlaybackTooltipSummary
                          primaryLabel={`${formatTime(seg.startTime)} – ${formatTime(seg.endTime)}`}
                          durationLabel={formatTime(
                            seg.endTime - seg.startTime,
                          )}
                          recordedLabel={segment.timestampFormatted}
                          footerHint={
                            segment.segments.length > 1
                              ? `${segIndex + 1}/${segment.segments.length}`
                              : undefined
                          }
                        />
                        <div className={PLAYBACK_TOOLTIP_INSET_X}>
                          <PlaybackTooltipStateLine state={seg} />
                        </div>
                      </div>
                    )}
                  </TooltipContent>
                </Tooltip>
              );
            })}
          </>
        )}
      </div>
    );
  },
);
PlaybackSegmentRow.displayName = "PlaybackSegmentRow";
