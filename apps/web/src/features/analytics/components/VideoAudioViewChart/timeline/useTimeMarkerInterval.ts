"use client";

import { useEffect, useState } from "react";

export const TIMELINE_PADDING_LEFT = 200;
const TIME_MARKER_MIN_GAP_PX = 60;

function niceNumber(value: number, round: boolean): number {
  const exponent = Math.floor(Math.log10(value));
  const fraction = value / 10 ** exponent;
  let niceFraction: number;

  if (round) {
    if (fraction < 1.5) niceFraction = 1;
    else if (fraction < 3) niceFraction = 2;
    else if (fraction < 7) niceFraction = 5;
    else niceFraction = 10;
  } else {
    if (fraction <= 1) niceFraction = 1;
    else if (fraction <= 2) niceFraction = 2;
    else if (fraction <= 5) niceFraction = 5;
    else niceFraction = 10;
  }

  return niceFraction * 10 ** exponent;
}

export function calculateMinorTickInterval(majorInterval: number): number {
  if (!Number.isFinite(majorInterval) || majorInterval <= 0) return 0;
  const targetDivisions = 5;
  const rawMinorInterval = majorInterval / targetDivisions;
  const niceMinorInterval = niceNumber(rawMinorInterval, false);
  const minMinorInterval = Math.max(0.1, majorInterval / 10);
  const maxMinorInterval = majorInterval / 2;
  const clampedNice = Math.max(
    minMinorInterval,
    Math.min(maxMinorInterval, niceMinorInterval),
  );

  let finalInterval: number;
  if (majorInterval < 1) {
    if (majorInterval >= 0.5) {
      finalInterval = 0.1;
    } else if (majorInterval >= 0.2) {
      finalInterval = 0.05;
    } else {
      finalInterval = majorInterval / 5;
    }
  } else if (majorInterval < 2) {
    finalInterval = 0.5;
  } else if (majorInterval < 5) {
    finalInterval = 1;
  } else if (majorInterval < 10) {
    finalInterval = 2;
  } else if (majorInterval < 30) {
    finalInterval = 5;
  } else if (majorInterval < 60) {
    finalInterval = 10;
  } else if (majorInterval < 120) {
    finalInterval = 15;
  } else if (majorInterval < 300) {
    finalInterval = 30;
  } else {
    finalInterval = clampedNice;
  }

  const divisions = majorInterval / finalInterval;
  if (divisions > 10 || divisions < 2) {
    finalInterval = majorInterval / 5;
  }

  return finalInterval;
}

function getNiceTimeMarkerInterval(
  containerWidth: number,
  effectiveDocumentLength: number,
): number {
  const availableWidth = Math.max(400, containerWidth - TIMELINE_PADDING_LEFT);
  const maxMarkers = Math.floor(availableWidth / TIME_MARKER_MIN_GAP_PX);
  if (maxMarkers <= 1) return effectiveDocumentLength;
  const interval = effectiveDocumentLength / maxMarkers;
  if (interval >= 60) return Math.ceil(interval / 60) * 60;
  if (interval >= 30) return 30;
  if (interval >= 20) return 20;
  if (interval >= 10) return 10;
  if (interval >= 5) return 5;
  if (interval >= 2) return 2;
  return 1;
}

export function useTimeMarkerInterval(
  containerRef: { current: HTMLDivElement | null },
  effectiveDocumentLength: number,
): number {
  const [timeMarkerInterval, setTimeMarkerInterval] = useState(10);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let timeoutId: ReturnType<typeof setTimeout> | undefined;

    const updateInterval = () => {
      if (timeoutId) clearTimeout(timeoutId);
      timeoutId = setTimeout(() => {
        const w = container.offsetWidth || 600;
        setTimeMarkerInterval(
          getNiceTimeMarkerInterval(w, effectiveDocumentLength),
        );
      }, 100);
    };

    setTimeMarkerInterval(
      getNiceTimeMarkerInterval(
        container.offsetWidth || 600,
        effectiveDocumentLength,
      ),
    );

    const resizeObserver = new ResizeObserver(updateInterval);
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      if (timeoutId) {
        clearTimeout(timeoutId);
      }
    };
  }, [containerRef, effectiveDocumentLength]);

  return timeMarkerInterval;
}
