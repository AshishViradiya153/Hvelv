"use client";

import { useEffect, useRef, useState } from "react";

const SKELETON_DELAY_MS = 50;

export function useDelayedSkeleton(
  isWaiting: boolean,
  delayMs: number = SKELETON_DELAY_MS,
): boolean {
  const [show, setShow] = useState(false);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (isWaiting) {
      if (timeoutRef.current === null) {
        timeoutRef.current = setTimeout(() => {
          setShow(true);
          timeoutRef.current = null;
        }, delayMs);
      }
    } else {
      if (timeoutRef.current !== null) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
      queueMicrotask(() => setShow(false));
    }
    return () => {
      if (timeoutRef.current !== null) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
    };
  }, [isWaiting, delayMs]);

  return show;
}
