"use client";

import { useEffect, useRef, useState } from "react";

import { cn } from "../lib/utils";

interface AnimatedNumberProps {
  readonly value: number;
  readonly duration?: number | undefined;
  readonly className?: string | undefined;
  readonly formatValue?: ((value: number) => string) | undefined;
}

export function AnimatedNumber({
  value,
  duration = 300,
  className,
  formatValue,
}: AnimatedNumberProps) {
  const [displayValue, setDisplayValue] = useState(value);
  const animationFrameRef = useRef<number | null>(null);
  const startTimeRef = useRef<number | null>(null);
  const startValueRef = useRef(value);
  const displayRef = useRef(value);

  const prefersReducedMotion =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const animated = Number.isFinite(duration) && duration > 0;

  useEffect(() => {
    if (!animated || prefersReducedMotion) {
      if (animationFrameRef.current !== null) {
        cancelAnimationFrame(animationFrameRef.current);
        animationFrameRef.current = null;
      }
      displayRef.current = value;
      startTimeRef.current = null;
      return;
    }

    if (displayRef.current === value && animationFrameRef.current === null) {
      return;
    }

    if (animationFrameRef.current !== null) {
      cancelAnimationFrame(animationFrameRef.current);
    }

    startValueRef.current = displayRef.current;
    const endValue = value;
    const startTime = performance.now();
    startTimeRef.current = startTime;

    const animate = (currentTime: number) => {
      if (startTimeRef.current === null) return;

      const elapsed = currentTime - startTimeRef.current;
      const progress = Math.min(Math.max(elapsed / duration, 0), 1);

      const easeOut = 1 - Math.pow(1 - progress, 3);

      const currentValue =
        startValueRef.current + (endValue - startValueRef.current) * easeOut;
      displayRef.current = currentValue;
      setDisplayValue(currentValue);

      if (progress < 1) {
        animationFrameRef.current = requestAnimationFrame(animate);
      } else {
        displayRef.current = endValue;
        setDisplayValue(endValue);
        startTimeRef.current = null;
        animationFrameRef.current = null;
      }
    };

    animationFrameRef.current = requestAnimationFrame(animate);

    return () => {
      if (animationFrameRef.current !== null) {
        cancelAnimationFrame(animationFrameRef.current);
        animationFrameRef.current = null;
      }
    };
  }, [value, duration, animated, prefersReducedMotion]);

  const shownValue = prefersReducedMotion || !animated ? value : displayValue;
  const formattedValue = formatValue
    ? formatValue(shownValue)
    : shownValue.toLocaleString(undefined, {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
      });

  const staticValue = formatValue
    ? formatValue(value)
    : value.toLocaleString(undefined, {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
      });

  return (
    <span className={cn("inline-block", className)}>
      <span aria-hidden="true">{formattedValue}</span>
      <span className="sr-only">{staticValue}</span>
    </span>
  );
}
