"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
} from "react";

import {
  drainPageViewQueue,
  flushPageViewQueue,
} from "@/features/viewer/components/app/shared/reliableTracking";
import {
  useSafePageViewTracker,
  type PageViewEvent,
} from "@/lib/tracking/safePageViewTracker";

import type { PageViewIds } from "./usePageViewTracking";

const HEARTBEAT_MS = 20_000;

type PageClock = {
  activeMs: number;
  sliceStart: number | null;
};

function readClock(clock: PageClock, now: number): number {
  const active =
    clock.activeMs + (clock.sliceStart === null ? 0 : now - clock.sliceStart);
  return Math.max(0, Math.round(active));
}

function pauseClock(clock: PageClock, now: number): void {
  if (clock.sliceStart !== null) {
    clock.activeMs += now - clock.sliceStart;
    clock.sliceStart = null;
  }
}

function resumeClock(clock: PageClock, now: number): void {
  if (clock.sliceStart === null) clock.sliceStart = now;
}

function restartClock(clock: PageClock, now: number, inactive: boolean): void {
  clock.activeMs = 0;
  clock.sliceStart = inactive ? null : now;
}

function isHidden(): boolean {
  return (
    typeof document !== "undefined" && document.visibilityState === "hidden"
  );
}

/** Each fully visible page owns its dwell clock, so two visible pages are credited
 * without double-counting wall time. */
export function useVisiblePageViewTracking(
  ids: PageViewIds,
  visiblePages: readonly number[],
  pageCount?: number,
) {
  const {
    linkId,
    documentId,
    viewId,
    dataRoomId,
    versionNumber,
    isPreview = false,
    enabled = true,
  } = ids;

  const tracker = useSafePageViewTracker({
    intervalTracking: false,
    activityTracking: true,
    inactivityThreshold: 60_000,
    enableActivityDetection: !isPreview,
  });
  const { trackPageViewSafely, resetTrackingState, isInactive } = tracker;

  const payloadFor = useCallback(
    (pageNumber: number): PageViewEvent | null => {
      if (!enabled || !viewId || isPreview || !documentId) return null;
      if (!Number.isFinite(pageNumber) || pageNumber <= 0) return null;
      if (pageCount !== undefined && pageNumber > pageCount) return null;
      return {
        linkId,
        documentId,
        viewId,
        dataroomId: dataRoomId || null,
        pageNumber,
        versionNumber: versionNumber ?? 1,
        isPreview,
        duration: 0,
      };
    },
    [
      enabled,
      linkId,
      documentId,
      viewId,
      dataRoomId,
      versionNumber,
      isPreview,
      pageCount,
    ],
  );

  const clocksRef = useRef<Map<number, PageClock>>(new Map());
  const visibleRef = useRef<Set<number>>(new Set());
  const isInactiveRef = useRef(isInactive);
  const payloadRef = useRef(payloadFor);
  useLayoutEffect(() => {
    payloadRef.current = payloadFor;
  }, [payloadFor]);

  const startClock = useCallback((pageNumber: number, now: number) => {
    if (!clocksRef.current.has(pageNumber)) {
      clocksRef.current.set(pageNumber, {
        activeMs: 0,
        sliceStart: isInactiveRef.current || isHidden() ? null : now,
      });
    }
  }, []);

  const claim = useCallback((pageNumber: number) => {
    const clock = clocksRef.current.get(pageNumber);
    const payload = payloadRef.current(pageNumber);
    if (!clock || !payload) return null;
    const now = Date.now();
    const duration = readClock(clock, now);
    restartClock(clock, now, isInactiveRef.current || isHidden());
    if (duration <= 0) return null;
    return { payload, duration };
  }, []);

  const send = useCallback(
    (pageNumber: number, useBeacon: boolean) => {
      const claimed = claim(pageNumber);
      if (!claimed) return;
      if (useBeacon) resetTrackingState();
      void trackPageViewSafely(
        { ...claimed.payload, duration: claimed.duration },
        useBeacon,
      );
    },
    [claim, resetTrackingState, trackPageViewSafely],
  );

  useEffect(() => {
    isInactiveRef.current = isInactive;
    const now = Date.now();
    for (const clock of clocksRef.current.values()) {
      if (isInactive) pauseClock(clock, now);
      else resumeClock(clock, now);
    }
  }, [isInactive]);

  useEffect(() => {
    const now = Date.now();
    const desired = new Set(
      visiblePages.filter((page) => payloadFor(page) !== null),
    );
    visibleRef.current = desired;
    for (const page of [...clocksRef.current.keys()]) {
      if (!desired.has(page)) {
        send(page, false);
        clocksRef.current.delete(page);
      }
    }
    for (const page of desired) startClock(page, now);
  }, [visiblePages, payloadFor, send, startClock]);

  useEffect(() => {
    if (!enabled) return;
    const interval = setInterval(() => {
      for (const page of [...clocksRef.current.keys()]) send(page, false);
    }, HEARTBEAT_MS);
    return () => clearInterval(interval);
  }, [enabled, send]);

  useEffect(() => {
    const onHidden = () => {
      const now = Date.now();
      for (const page of [...clocksRef.current.keys()]) send(page, true);
      for (const clock of clocksRef.current.values()) pauseClock(clock, now);
    };
    const onVisible = () => {
      const now = Date.now();
      for (const page of visibleRef.current) startClock(page, now);
      for (const clock of clocksRef.current.values()) resumeClock(clock, now);
      void flushPageViewQueue();
    };
    const onLeave = () => {
      for (const page of [...clocksRef.current.keys()]) send(page, true);
      clocksRef.current.clear();
      drainPageViewQueue();
    };
    const onOnline = () => {
      void flushPageViewQueue();
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") onHidden();
      else onVisible();
    };
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) onVisible();
    };
    window.addEventListener("pagehide", onLeave);
    window.addEventListener("beforeunload", onLeave);
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pageshow", onPageShow);
    void flushPageViewQueue();
    return () => {
      window.removeEventListener("pagehide", onLeave);
      window.removeEventListener("beforeunload", onLeave);
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [send, startClock]);

  const sendRef = useRef(send);
  useLayoutEffect(() => {
    sendRef.current = send;
  }, [send]);
  useEffect(
    () => () => {
      for (const page of [...clocksRef.current.keys()]) {
        sendRef.current(page, true);
      }
      clocksRef.current.clear();
    },
    [],
  );

  return useMemo(
    () => ({
      ...tracker,
      visiblePages: visiblePages.filter((page) => payloadFor(page) !== null),
    }),
    [tracker, visiblePages, payloadFor],
  );
}
