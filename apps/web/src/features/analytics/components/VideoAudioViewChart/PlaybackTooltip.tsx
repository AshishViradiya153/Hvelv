"use client";

import {
  Focus,
  Gauge,
  Maximize2,
  Minimize2,
  Volume2,
  VolumeX,
  type LucideIcon,
} from "@hvelv/ui/components/icons";
import { cn } from "@hvelv/ui/lib/utils";

import { useAnalyticsChartMessages } from "../useAnalyticsChartMessages";
import type { SegmentStateFields } from "./types";

export const TOOLTIP_PANEL_CLASS =
  "border-border/50 bg-secondary text-secondary-foreground max-w-[min(24rem,calc(100vw-1.5rem))] min-w-0 overflow-hidden rounded-md border pb-1.5 text-[11px] leading-snug shadow-sm";

export const PLAYBACK_TOOLTIP_INSET_X = "px-2.5";

export function PlaybackTooltipDot() {
  return (
    <span
      aria-hidden
      className="text-secondary-foreground/30 inline-block shrink-0 px-1"
    >
      ·
    </span>
  );
}

export function PlaybackTooltipBody() {
  const messages = useAnalyticsChartMessages();
  return (
    <div className="text-secondary-foreground/75 leading-snug">
      {messages.playbackTooltipPlaceholder}
    </div>
  );
}

const PLAYBACK_TOOLTIP_ICON_CLASS =
  "text-secondary-foreground/55 size-3 shrink-0";

type StateIndicator = {
  key: string;
  Icon: LucideIcon;
  text: string;
};

function renderStateIndicator(item: StateIndicator) {
  const Icon = item.Icon;
  return (
    <div
      key={item.key}
      className="flex min-w-0 items-center gap-1 tabular-nums"
    >
      <Icon className={PLAYBACK_TOOLTIP_ICON_CLASS} aria-hidden />
      <span className="leading-tight wrap-break-word">{item.text}</span>
    </div>
  );
}

export function PlaybackTooltipStateLine({
  state,
}: {
  state: SegmentStateFields;
}) {
  const messages = useAnalyticsChartMessages();
  const items: StateIndicator[] = [];

  if (state.playbackRate !== undefined) {
    items.push({
      key: "rate",
      Icon: Gauge,
      text: `${(state.playbackRate / 100).toFixed(1)}×`,
    });
  }
  if (state.volume !== undefined) {
    items.push({
      key: "volume",
      Icon: Volume2,
      text: `${state.volume}%`,
    });
  }
  if (state.isMuted !== undefined) {
    const muted = state.isMuted === 1;
    items.push({
      key: "mute",
      Icon: muted ? VolumeX : Volume2,
      text: muted ? messages.muted : messages.soundOn,
    });
  }
  if (state.isFullscreen !== undefined) {
    const isFullscreen = state.isFullscreen === 1;
    items.push({
      key: "fs",
      Icon: isFullscreen ? Maximize2 : Minimize2,
      text: isFullscreen ? messages.fullscreen : messages.windowed,
    });
  }
  if (state.isFocused !== undefined) {
    const focused = state.isFocused === 1;
    items.push({
      key: "focus",
      Icon: Focus,
      text: focused ? messages.tabFocused : messages.tabBlurred,
    });
  }

  if (items.length === 0) return null;

  const row1 = items.slice(0, 3);
  const row2 = items.slice(3);
  const onlyRow2 = row2.length === 1 ? row2[0] : undefined;

  return (
    <div className="text-secondary-foreground/85 space-y-1.5">
      <div className="grid grid-cols-3 gap-x-3 gap-y-1">
        {row1.map(renderStateIndicator)}
      </div>
      {row2.length > 0 ? (
        <div className="grid grid-cols-2 gap-x-3 gap-y-1">
          {onlyRow2 ? (
            <div className="col-span-2">{renderStateIndicator(onlyRow2)}</div>
          ) : (
            row2.map(renderStateIndicator)
          )}
        </div>
      ) : null}
    </div>
  );
}

export interface PlaybackTooltipSummaryProps {
  primaryLabel: string;
  durationLabel?: string | undefined;
  recordedLabel: string;
  footerHint?: string | undefined;
}

export function PlaybackTooltipSummary({
  primaryLabel,
  durationLabel,
  recordedLabel,
  footerHint,
}: PlaybackTooltipSummaryProps) {
  return (
    <div className="min-w-0">
      <div className={cn(PLAYBACK_TOOLTIP_INSET_X, "pt-1.5")}>
        <div className="text-secondary-foreground flex min-w-0 flex-wrap items-baseline font-medium tabular-nums">
          <span className="shrink-0">{primaryLabel}</span>
          {durationLabel !== undefined && (
            <>
              <PlaybackTooltipDot />
              <span className="text-secondary-foreground/75 shrink-0">
                {durationLabel}
              </span>
            </>
          )}
          <PlaybackTooltipDot />
          <span className="text-secondary-foreground/75 min-w-0 wrap-break-word">
            {recordedLabel}
          </span>
        </div>
      </div>
      <div aria-hidden className="bg-border/55 mt-1.5 h-px w-full shrink-0" />
      <div className={cn(PLAYBACK_TOOLTIP_INSET_X, "pt-1.5")}>
        {footerHint !== undefined && footerHint !== "" ? (
          <p className="text-secondary-foreground/60 text-[10px] leading-snug">
            {footerHint}
          </p>
        ) : null}
      </div>
    </div>
  );
}
