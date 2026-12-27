"use client";

import { useCallback, useMemo, useRef } from "react";

export function useAsyncGeneration() {
  const genRef = useRef(0);

  const next = useCallback(() => ++genRef.current, []);
  const isCurrent = useCallback((gen: number) => gen === genRef.current, []);
  const invalidate = useCallback(() => {
    genRef.current += 1;
  }, []);

  return useMemo(
    () => ({ next, isCurrent, invalidate }),
    [next, isCurrent, invalidate],
  );
}
