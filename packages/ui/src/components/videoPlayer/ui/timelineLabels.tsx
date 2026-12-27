"use client";

import React from "react";

import { cn } from "../../../lib/utils";
import { durationDateTime, formatClock } from "../lib/time";
import { useMediaStore } from "./mediaProvider";

const HOURS_IN_SECONDS = 60 * 60;

/** HH:MM:SS; HH shows only past 1 hour. */
export function Elapsed({ ref, ...props }: React.HTMLProps<HTMLTimeElement>) {
  const { className, ...etc } = props;
  const currentTime = useMediaStore((s) => s.currentTime);
  const duration = useMediaStore((s) => s.duration);

  return (
    <time
      dateTime={durationDateTime(currentTime)}
      role="timer"
      {...etc}
      className={cn("tabular-nums", className)}
      ref={ref}
    >
      <span className="sr-only">Elapsed</span>
      {formatClock(currentTime, duration > HOURS_IN_SECONDS)}
    </time>
  );
}

Elapsed.displayName = "Elapsed";

export function Remaining({ ref, ...props }: React.HTMLProps<HTMLTimeElement>) {
  const { className, ...etc } = props;
  const duration = useMediaStore((s) => s.duration);
  const currentTime = useMediaStore((s) => s.currentTime);

  return (
    <time
      className={cn("tabular-nums", className)}
      dateTime={durationDateTime(duration - currentTime)}
      role="timer"
      {...etc}
      ref={ref}
    >
      <span className="sr-only">Remaining</span>
      <span aria-hidden>&minus;</span>
      {formatClock(duration - currentTime, duration > HOURS_IN_SECONDS)}
    </time>
  );
}

Remaining.displayName = "Remaining";

export function Duration({ ref, ...props }: React.HTMLProps<HTMLTimeElement>) {
  const { className, ...etc } = props;
  const duration = useMediaStore((s) => s.duration);

  return (
    <time
      className={cn("tabular-nums", className)}
      dateTime={durationDateTime(duration)}
      ref={ref}
      {...etc}
    >
      <span className="sr-only">Duration</span>
      {formatClock(duration, duration > HOURS_IN_SECONDS)}
    </time>
  );
}

Duration.displayName = "Duration";

export function HoverTime({ ref, ...props }: React.HTMLProps<HTMLTimeElement>) {
  const { className, ...etc } = props;
  const hoveringTime = useMediaStore((s) => s.hoveringTime);
  const duration = useMediaStore((s) => s.duration);

  return (
    <time
      className={cn("tabular-nums", className)}
      dateTime={durationDateTime(hoveringTime)}
      ref={ref}
      {...etc}
    >
      <span className="sr-only">Seek To:</span>
      {formatClock(hoveringTime, duration > HOURS_IN_SECONDS)}
    </time>
  );
}

HoverTime.displayName = "HoverTime";
