"use client";

import { useEffect, useRef } from "react";

import { cn } from "../lib/utils";

const SCROLL_SPEED = 60;
const MIN_DURATION = 800;
const MAX_DURATION = 8000;
const START_DELAY = 220;

function durationFor(distance: number) {
  return Math.min(
    MAX_DURATION,
    Math.max(MIN_DURATION, (distance / SCROLL_SPEED) * 1000),
  );
}

function setHoverLook(
  scroller: HTMLSpanElement,
  inner: HTMLSpanElement,
  hovered: boolean,
) {
  inner.classList.toggle("w-max", hovered);
  inner.classList.toggle("text-ellipsis", !hovered);
  inner.classList.toggle("text-clip", hovered);
  scroller.classList.toggle("mask-fade-from-left", hovered);
}

export type ScrollTextProps = {
  readonly children: React.ReactNode;
  readonly className?: string | undefined;
};

export function ScrollText({ children, className }: ScrollTextProps) {
  const scrollerRef = useRef<HTMLSpanElement>(null);
  const innerRef = useRef<HTMLSpanElement>(null);
  const frameRef = useRef(0);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | undefined>(
    undefined,
  );

  useEffect(() => {
    const frame = frameRef;
    const timeout = timeoutRef;
    return () => {
      cancelAnimationFrame(frame.current);
      if (timeout.current !== undefined) {
        clearTimeout(timeout.current);
      }
    };
  }, []);

  const cancel = () => {
    cancelAnimationFrame(frameRef.current);
    frameRef.current = 0;
    if (timeoutRef.current !== undefined) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = undefined;
    }
  };

  const glide = (
    element: HTMLSpanElement,
    target: number,
    onSettled?: () => void,
  ) => {
    cancel();
    const from = element.scrollLeft;
    const distance = Math.abs(target - from);
    if (distance < 1) {
      onSettled?.();
      return;
    }
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      element.scrollLeft = target;
      onSettled?.();
      return;
    }
    const duration = durationFor(distance);
    let start: number | null = null;
    const tick = (now: number) => {
      if (start === null) start = now;
      const progress = Math.min((now - start) / duration, 1);
      element.scrollLeft = from + (target - from) * progress;
      if (progress < 1) {
        frameRef.current = requestAnimationFrame(tick);
      } else {
        frameRef.current = 0;
        onSettled?.();
      }
    };
    frameRef.current = requestAnimationFrame(tick);
  };

  const reveal = () => {
    const scroller = scrollerRef.current;
    const inner = innerRef.current;
    if (!scroller || !inner) return;
    cancel();
    setHoverLook(scroller, inner, true);
    const overflow = scroller.scrollWidth - scroller.clientWidth;
    if (overflow <= 1) {
      setHoverLook(scroller, inner, false);
      return;
    }
    timeoutRef.current = setTimeout(() => {
      timeoutRef.current = undefined;
      const target = scroller.scrollWidth - scroller.clientWidth;
      if (target <= 1) {
        setHoverLook(scroller, inner, false);
        return;
      }
      glide(scroller, target);
    }, START_DELAY);
  };

  const reset = () => {
    const scroller = scrollerRef.current;
    const inner = innerRef.current;
    if (!scroller || !inner) return;
    glide(scroller, 0, () => setHoverLook(scroller, inner, false));
  };

  return (
    <span
      onMouseEnter={reveal}
      onMouseLeave={reset}
      onFocus={reveal}
      onBlur={reset}
      className={cn(
        "relative block max-w-full min-w-0 overflow-hidden",
        className,
      )}
    >
      <span
        ref={scrollerRef}
        className="block overflow-hidden whitespace-nowrap"
      >
        <span
          ref={innerRef}
          className="block overflow-hidden text-ellipsis whitespace-nowrap"
        >
          {children}
        </span>
      </span>
    </span>
  );
}
