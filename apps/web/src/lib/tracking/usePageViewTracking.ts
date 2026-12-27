"use client";

import { useEffect, useMemo, useRef } from "react";

import {
  useSafePageViewTracker,
  type PageViewEvent,
} from "@/lib/tracking/safePageViewTracker";
import { useViewUnloadFlush } from "@/lib/tracking/useViewUnloadFlush";

export type PageViewIds = {
  linkId: string;
  documentId?: string | null | undefined;
  viewId?: string | null | undefined;
  dataRoomId?: string | null | undefined;
  versionNumber?: number | null | undefined;
  isPreview?: boolean | undefined;
  /** Tracking must not start while the viewer still shows a loading skeleton. */
  enabled?: boolean | undefined;
};

type PagePayload = Omit<PageViewEvent, "duration">;

/** Shared single-page viewer tracking: real dwell, periodic slices, flush on unload;
 * pages past `pageCount` are skipped. */
export function usePageViewTracking(
  ids: PageViewIds,
  currentPage: number,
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

  const startTimeRef = useRef(0);
  useEffect(() => {
    startTimeRef.current = Date.now();
  }, []);

  const tracker = useSafePageViewTracker({
    intervalTracking: true,
    intervalDuration: 20_000,
    activityTracking: true,
    inactivityThreshold: 60_000,
    enableActivityDetection: !isPreview,
    externalStartTimeRef: startTimeRef,
  });
  const {
    trackPageViewSafely,
    takeDuration,
    startIntervalTracking,
    stopIntervalTracking,
    resetTrackingState,
  } = tracker;

  const pagePayload = useMemo((): PagePayload | null => {
    if (!enabled || !viewId || isPreview || !documentId) return null;
    if (currentPage <= 0) return null;
    if (pageCount !== undefined && currentPage > pageCount) return null;
    return {
      linkId,
      documentId,
      viewId,
      dataroomId: dataRoomId || null,
      pageNumber: currentPage,
      versionNumber: versionNumber ?? 1,
      isPreview,
    };
  }, [
    enabled,
    linkId,
    documentId,
    viewId,
    dataRoomId,
    versionNumber,
    isPreview,
    currentPage,
    pageCount,
  ]);

  // The page being timed. Any change of page credits it with its dwell time,
  // whatever caused the change (buttons, keys, scrolling, a jump).
  const timedPageRef = useRef<PagePayload | null>(null);
  useEffect(() => {
    const previous = timedPageRef.current;
    // Time past `pageCount` belongs to no page: do not credit it to this one.
    if (!previous && pagePayload) takeDuration();
    if (
      previous &&
      (previous.pageNumber !== pagePayload?.pageNumber ||
        previous.viewId !== pagePayload.viewId)
    ) {
      const duration = takeDuration();
      if (duration > 0) {
        void trackPageViewSafely({ ...previous, duration }, false);
      }
    }
    timedPageRef.current = pagePayload;
    if (!pagePayload) return;
    startIntervalTracking(pagePayload);
    return () => stopIntervalTracking();
  }, [
    pagePayload,
    takeDuration,
    trackPageViewSafely,
    startIntervalTracking,
    stopIntervalTracking,
  ]);

  useViewUnloadFlush({
    enabled: pagePayload != null,
    trackingPayload: pagePayload,
    trackPageViewSafely,
    takeDuration,
    stopIntervalTracking,
    resetTrackingState,
    startIntervalTracking,
  });

  return tracker;
}
