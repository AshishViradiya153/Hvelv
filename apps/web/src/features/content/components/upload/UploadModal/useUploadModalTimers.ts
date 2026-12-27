"use client";

import { useCallback, useEffect, useRef } from "react";

export function useUploadModalTimers() {
  const scheduledTimersRef = useRef<Set<ReturnType<typeof setTimeout>>>(
    new Set(),
  );
  const modalCloseCleanupTimerRef = useRef<ReturnType<
    typeof setTimeout
  > | null>(null);

  const scheduleTimeout = useCallback((fn: () => void, delayMs: number) => {
    const timerId = setTimeout(() => {
      scheduledTimersRef.current.delete(timerId);
      if (modalCloseCleanupTimerRef.current === timerId) {
        modalCloseCleanupTimerRef.current = null;
      }
      fn();
    }, delayMs);
    scheduledTimersRef.current.add(timerId);
    return timerId;
  }, []);

  const cancelScheduledTimeout = useCallback(
    (timerId: ReturnType<typeof setTimeout> | null) => {
      if (timerId == null) return;
      clearTimeout(timerId);
      scheduledTimersRef.current.delete(timerId);
      if (modalCloseCleanupTimerRef.current === timerId) {
        modalCloseCleanupTimerRef.current = null;
      }
    },
    [],
  );

  const clearAllScheduledTimeouts = useCallback(() => {
    for (const timerId of scheduledTimersRef.current) {
      clearTimeout(timerId);
    }
    scheduledTimersRef.current.clear();
    modalCloseCleanupTimerRef.current = null;
  }, []);

  useEffect(() => {
    return () => {
      clearAllScheduledTimeouts();
    };
  }, [clearAllScheduledTimeouts]);

  return {
    scheduleTimeout,
    cancelScheduledTimeout,
    clearAllScheduledTimeouts,
    modalCloseCleanupTimerRef,
  };
}
