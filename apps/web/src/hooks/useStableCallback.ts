"use client";

import { useCallback, useEffect, useRef } from "react";

/** Stable callback for mount-once listeners. */
export function useStableCallback<T extends (...args: never[]) => unknown>(
  fn: T,
): T {
  const fnRef = useRef(fn);

  // Intentionally runs every render to keep the ref current; empty deps are correct.
  useEffect(() => {
    fnRef.current = fn;
  });

  return useCallback(
    (...args: Parameters<T>) => fnRef.current(...args),
    [],
  ) as T;
}
