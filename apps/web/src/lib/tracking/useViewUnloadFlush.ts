"use client";

import { useEffect, useEffectEvent, useRef } from "react";

import {
  drainPageViewQueue,
  flushPageViewQueue,
} from "@/features/viewer/components/app/shared/reliableTracking";
import type { PageViewEvent } from "@/lib/tracking/safePageViewTracker";

const CAPTURE: AddEventListenerOptions = { capture: true };

type TrackBase = Omit<PageViewEvent, "duration">;

type ViewUnloadFlushOptions = {
  enabled: boolean;
  trackingPayload: TrackBase | null;
  trackPageViewSafely: (
    data: PageViewEvent,
    useBeacon?: boolean,
  ) => void | Promise<void>;
  takeDuration: () => number;
  stopIntervalTracking: () => void;
  resetTrackingState: () => void;
  startIntervalTracking: (data: TrackBase) => void;
};

/** Flush view time on leave (visibility hidden / pagehide / freeze). */
export function useViewUnloadFlush({
  enabled,
  trackingPayload,
  trackPageViewSafely,
  takeDuration,
  stopIntervalTracking,
  resetTrackingState,
  startIntervalTracking,
}: ViewUnloadFlushOptions): void {
  const dataRef = useRef<TrackBase | null>(trackingPayload);
  useEffect(() => {
    dataRef.current = trackingPayload;
  }, [trackingPayload]);

  const flush = useEffectEvent(() => {
    const data = dataRef.current;
    if (!data) return;

    stopIntervalTracking();
    const duration = takeDuration();
    if (duration > 0) {
      void trackPageViewSafely({ ...data, duration }, true);
    }
    // Retries that previously failed are safe to replay: eventId/time dedupe.
    drainPageViewQueue();
  });

  const resume = useEffectEvent(() => {
    const data = dataRef.current;
    if (!data) return;
    resetTrackingState();
    startIntervalTracking(data);
  });

  useEffect(() => {
    if (!enabled) return;

    let flushed = false;

    const onLeave = () => {
      if (flushed) return;
      flushed = true;
      flush();
    };

    const onReturn = () => {
      flushed = false;
      resume();
      // The queue is per-tab; a bfcache restore can still hold other events.
      void flushPageViewQueue();
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible") onReturn();
      else onLeave();
    };

    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) onReturn();
    };

    const onOnline = () => {
      void flushPageViewQueue();
    };
    window.addEventListener("online", onOnline);
    void flushPageViewQueue();
    window.addEventListener("pagehide", onLeave, CAPTURE);
    document.addEventListener("visibilitychange", onVisibility, CAPTURE);
    document.addEventListener("freeze", onLeave, CAPTURE);
    document.addEventListener("resume", onReturn, CAPTURE);
    window.addEventListener("pageshow", onPageShow, CAPTURE);

    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("pagehide", onLeave, CAPTURE);
      document.removeEventListener("visibilitychange", onVisibility, CAPTURE);
      document.removeEventListener("freeze", onLeave, CAPTURE);
      document.removeEventListener("resume", onReturn, CAPTURE);
      window.removeEventListener("pageshow", onPageShow, CAPTURE);
      if (!flushed) onLeave();
    };
  }, [enabled]);
}
