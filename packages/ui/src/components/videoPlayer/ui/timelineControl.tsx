"use client";

import React, { useImperativeHandle, useRef } from "react";
import { Slider as SliderPrimitive } from "radix-ui";

import { cn } from "../../../lib/utils";
import { MediaReadyState } from "../hooks/usePlayer";
import { useTimeline } from "../hooks/useTimeline";
import { useTrackEvents } from "../hooks/useTrackEvents";
import { useMediaStore } from "./mediaProvider";

export function TimelineRoot({
  ref,
  ...props
}: React.ComponentProps<typeof SliderPrimitive.Root>) {
  const internalRef = useRef<HTMLDivElement>(
    null,
  ) as React.RefObject<HTMLDivElement>;
  const { className, orientation = "horizontal", ...etc } = props;

  const currentTime = useMediaStore((s) => s.currentTime);
  const duration = useMediaStore((s) => s.duration);
  const currentValue = duration ? (currentTime / duration) * 100 : 0;
  const readyState = useMediaStore((s) => s.readyState);

  const disabled = props.disabled || readyState < MediaReadyState.HAVE_METADATA;

  useImperativeHandle(ref, () => internalRef.current);
  const { getTimeFromEvent, seek, setHoveringTime, setIsHovering } =
    useTimeline();

  const trackEvents = useTrackEvents({
    onPointerDown: (_progress, event) => {
      if (duration) {
        const newTime = getTimeFromEvent(event);
        seek(newTime);
      }
    },
    onPointerMove: (_progress, isPointerDown, event) => {
      if (duration) {
        const newTime = getTimeFromEvent(event);
        setHoveringTime(newTime);
        setIsHovering(true);

        if (isPointerDown) {
          seek(newTime);
        }
      }
    },
    onPointerUp: () => {
      setIsHovering(false);
    },
    onPointerOut: () => {
      setIsHovering(false);
    },
    orientation,
  });

  const step = duration > 0 ? 100 / duration : 1;

  return (
    <SliderPrimitive.Root
      aria-label="Timeline slider"
      className={cn(
        `ease-out-quad relative flex h-1 rounded-full transition-[height] duration-150 data-[orientation=horizontal]:h-1 active:data-[orientation=horizontal]:h-[7px]`,
        className,
      )}
      orientation={orientation}
      ref={internalRef}
      value={[currentValue]}
      onValueChange={([next]) => {
        if (!duration || next === undefined) return;
        seek((next / 100) * duration);
      }}
      min={0}
      max={100}
      step={step}
      {...trackEvents}
      {...etc}
      disabled={disabled}
    />
  );
}

TimelineRoot.displayName = "TimelineRoot";

export function TimelineTrack({
  ref,
  ...props
}: React.ComponentProps<typeof SliderPrimitive.Track>) {
  const { className, children, ...etc } = props;

  return (
    <SliderPrimitive.Track
      className={cn(
        `bg-foreground/30 focus-visible:outline-primary/50 relative flex h-full min-h-1 grow flex-row rounded-full focus-visible:outline-2 focus-visible:outline-offset-2`,
        className,
      )}
      ref={ref}
      {...etc}
    >
      {children}
    </SliderPrimitive.Track>
  );
}

TimelineTrack.displayName = "TimelineTrack";

export function TimelineProgress({
  ref,
  ...props
}: React.ComponentProps<"div">) {
  const { className, ...etc } = props;
  const progress = useMediaStore((s) => s.progress);

  return (
    <div
      className={cn(
        "bg-primary absolute top-0 left-0 z-10 h-full min-w-[2px] rounded-s-full",
        className,
      )}
      ref={ref}
      style={{
        width: `${Math.max(0, Math.min(100, progress * 100))}%`,
      }}
      {...etc}
    />
  );
}

TimelineProgress.displayName = "TimelineProgress";

interface BufferedProps extends React.ComponentProps<"div"> {
  readonly variant?: "combined" | "default" | "from-zero" | undefined;
  readonly segmentClassName?: string | undefined;
}

interface ThumbProps extends React.ComponentProps<
  typeof SliderPrimitive.Thumb
> {
  readonly position?: number | undefined;
  readonly anchor?: "playhead" | "hover" | undefined;
}

export function Buffered({ ref, ...props }: BufferedProps) {
  const { className, segmentClassName, variant = "default", ...etc } = props;

  const buffered = useMediaStore((s) => s.buffered);
  const duration = useMediaStore((s) => s.duration);
  const { processBufferedRanges } = useTimeline();

  if (!duration || !buffered.length) {
    return null;
  }

  const normalizedPercentages = processBufferedRanges(buffered, variant);

  return (
    <div className={cn("absolute size-full", className)} ref={ref} {...etc}>
      {normalizedPercentages.map(({ startPercent, widthPercent }, index) => (
        <div
          key={`${index}_${startPercent}`}
          className={cn(
            `bg-foreground/30 absolute h-full`,
            variant === "from-zero" && "rounded-e-full",
            segmentClassName,
          )}
          style={{
            left: `${startPercent}%`,
            width: `${widthPercent}%`,
          }}
        />
      ))}
    </div>
  );
}

Buffered.displayName = "SliderBuffered";

export function TimelineThumb({
  ref,
  ...props
}: Omit<ThumbProps, "ref"> & {
  ref?: React.Ref<HTMLDivElement | HTMLSpanElement> | undefined;
}) {
  const { className, position, anchor = "playhead", ...etc } = props;
  const hoveringTime = useMediaStore((s) => s.hoveringTime);
  const duration = useMediaStore((s) => s.duration);
  const currentTime = useMediaStore((s) => s.currentTime);
  const isHovering = useMediaStore((s) => s.isHovering);

  let finalPosition: number;

  if (!duration) {
    return null;
  }

  if (position && Number.isFinite(position)) {
    finalPosition = position;
  } else if (anchor === "hover") {
    finalPosition = (hoveringTime / duration) * 100;
  } else {
    finalPosition = (currentTime / duration) * 100;
  }

  if (anchor === "hover") {
    return (
      <div
        aria-hidden
        className={cn(className)}
        data-hovering={isHovering}
        ref={ref as React.Ref<HTMLDivElement>}
        {...etc}
        style={{
          left: `${finalPosition}%`,
          position: "absolute",
          top: "50%",
          transform: "translate(-50%, -50%)",
        }}
      />
    );
  }

  return (
    <SliderPrimitive.Thumb
      className={cn(
        `bg-primary data-disabled:bg-primary/85 size-4 rounded-full`,
        className,
      )}
      ref={ref}
      {...etc}
      style={{
        left: `${finalPosition}%`,
      }}
    />
  );
}

TimelineThumb.displayName = "TimelineThumb";
