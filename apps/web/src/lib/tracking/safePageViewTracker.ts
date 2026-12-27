import { useCallback, useEffect, useRef } from "react";

import {
  sendTrackingBeacon,
  trackPageViewReliably,
} from "@/features/viewer/components/app/shared/reliableTracking";
import { useViewerIdle } from "@/lib/tracking/viewerIdle";

export interface PageViewEvent {
  linkId: string;
  documentId: string | null;
  viewId: string;
  dataroomId?: string | null | undefined;
  duration: number;
  pageNumber: number;
  versionNumber: number;
  isPreview?: boolean | undefined;
}

export interface ReliablePageViewEvent extends PageViewEvent {
  eventId?: string | undefined;
  time?: number | undefined;
}

export interface SafePageViewTrackerOptions {
  intervalTracking?: boolean | undefined;
  intervalDuration?: number | undefined;
  activityTracking?: boolean | undefined;
  inactivityThreshold?: number | undefined;
  enableActivityDetection?: boolean | undefined;
  externalStartTimeRef?: React.RefObject<number> | undefined;
}

function toPayload(data: PageViewEvent) {
  return {
    linkId: data.linkId,
    documentId: data.documentId,
    viewId: data.viewId,
    dataroomId: data.dataroomId,
    duration: Math.max(0, Math.round(data.duration)),
    pageNumber: data.pageNumber,
    versionNumber: data.versionNumber,
    isPreview: data.isPreview,
  };
}

export function useSafePageViewTracker(
  options: SafePageViewTrackerOptions = {},
) {
  const {
    intervalTracking = true,
    intervalDuration = 25_000,
    activityTracking = true,
    inactivityThreshold = 60_000,
    enableActivityDetection = true,
    externalStartTimeRef,
  } = options;

  const unloadSentRef = useRef(false);
  const isActiveRef = useRef(true);
  const isIdleRef = useRef(false);
  // Serializes sends without dropping a slice when another send is in flight.
  const sendChainRef = useRef<Promise<void>>(Promise.resolve());
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const activeMsRef = useRef(0);
  const startMsRef = useRef(0);
  const sliceStartRef = useRef(0);
  const externalStartRef = useRef(externalStartTimeRef);

  // Single source of truth for idle. Duration accounting below follows it.
  const idleEnabled = activityTracking && enableActivityDetection;
  const {
    isIdle,
    idleSince,
    signalActivity: signalIdleActivity,
  } = useViewerIdle({
    enabled: idleEnabled,
    threshold: inactivityThreshold,
  });

  useEffect(() => {
    externalStartRef.current = externalStartTimeRef;
  }, [externalStartTimeRef]);

  const readStart = useCallback(() => {
    const external = externalStartRef.current;
    return external ? external.current : startMsRef.current;
  }, []);

  const writeStart = useCallback((ms: number) => {
    const external = externalStartRef.current;
    if (external) external.current = ms;
    else startMsRef.current = ms;
  }, []);

  useEffect(() => {
    isIdleRef.current = isIdle;
  }, [isIdle]);

  useEffect(() => {
    if (!activityTracking) return;
    if (isIdle) {
      if (isActiveRef.current) {
        const now = Date.now();
        if (sliceStartRef.current) {
          activeMsRef.current += now - sliceStartRef.current;
        }
        isActiveRef.current = false;
      }
    } else {
      if (!isActiveRef.current) {
        isActiveRef.current = true;
        sliceStartRef.current = Date.now();
      }
    }
  }, [isIdle, activityTracking]);

  const updateActivity = useCallback(() => {
    signalIdleActivity();
  }, [signalIdleActivity]);

  const resetClock = useCallback(
    (now?: number) => {
      const ms = now ?? Date.now();
      writeStart(ms);
      activeMsRef.current = 0;
      // Starting a new clock while idle must not resume counting wall time.
      isActiveRef.current = !isIdleRef.current;
      sliceStartRef.current = isIdleRef.current ? 0 : ms;
    },
    [writeStart],
  );

  const sendPageView = useCallback(
    async (data: PageViewEvent, useBeacon = false): Promise<boolean> => {
      const payload = toPayload(data);

      if (useBeacon) {
        if (unloadSentRef.current) return false;
        unloadSentRef.current = true;
        sendTrackingBeacon(payload);
        resetClock();
        return true;
      }

      // Claimed slices are queued, never dropped: a page change can fire while
      // an interval send is still in flight.
      sendChainRef.current = sendChainRef.current
        .then(async () => {
          await trackPageViewReliably(payload, false);
        })
        .catch((error: unknown) => {
          console.error("Failed to send queued page view:", error);
        });
      await Promise.resolve();
      return true;
    },
    [resetClock],
  );

  const trackPageViewSafely = useCallback(
    async (data: PageViewEvent, useBeacon = false): Promise<void> => {
      await sendPageView(data, useBeacon);
    },
    [sendPageView],
  );

  const getActiveDuration = useCallback(() => {
    if (!activityTracking) {
      const start = readStart();
      if (!start) return 0;
      return Date.now() - start;
    }

    let total = activeMsRef.current;
    if (isActiveRef.current && sliceStartRef.current) {
      total += Date.now() - sliceStartRef.current;
    }
    return total;
  }, [activityTracking, readStart]);

  const takeDuration = useCallback(() => {
    const duration = Math.max(0, Math.round(getActiveDuration()));
    resetClock();
    return duration;
  }, [getActiveDuration, resetClock]);

  const stopIntervalTracking = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  const startIntervalTracking = useCallback(
    (trackingPayload: Omit<PageViewEvent, "duration">) => {
      if (!intervalTracking) return;

      if (intervalRef.current) clearInterval(intervalRef.current);

      unloadSentRef.current = false;
      resetClock(Date.now());
      signalIdleActivity();

      intervalRef.current = setInterval(() => {
        if (isIdleRef.current) return;
        // Claim before awaiting; reset-on-completion double-counts the window.
        const peeked = getActiveDuration();
        if (peeked <= 0) return;
        const duration = takeDuration();
        void sendPageView({ ...trackingPayload, duration }, false);
      }, intervalDuration);
    },
    [
      intervalTracking,
      intervalDuration,
      getActiveDuration,
      takeDuration,
      sendPageView,
      signalIdleActivity,
      resetClock,
    ],
  );

  const resetTrackingState = useCallback(() => {
    unloadSentRef.current = false;
    resetClock();
    signalIdleActivity();
  }, [resetClock, signalIdleActivity]);

  useEffect(() => stopIntervalTracking, [stopIntervalTracking]);

  return {
    trackPageViewSafely,
    resetTrackingState,
    startIntervalTracking,
    stopIntervalTracking,
    getActiveDuration,
    takeDuration,
    updateActivity,
    isInactive: idleEnabled && isIdle,
    inactiveSince: idleEnabled && isIdle ? idleSince : null,
  };
}
