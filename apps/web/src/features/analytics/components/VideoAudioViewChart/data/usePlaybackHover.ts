"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent,
} from "react";

import { TIMELINE_PADDING_LEFT } from "@/features/analytics/components/VideoAudioViewChart/timeline/useTimeMarkerInterval";

export function usePlaybackHover(effectiveDocumentLength: number) {
  const [hoverTime, setHoverTime] = useState<number | null>(null);
  const [hoverPositionPx, setHoverPositionPx] = useState<number | null>(null);
  const [hoverPositionPercent, setHoverPositionPercent] = useState<
    number | null
  >(null);

  const rafRef = useRef<number | null>(null);
  const timelineRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const handleMouseMove = useCallback(
    (e: MouseEvent<HTMLDivElement>) => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }
      rafRef.current = requestAnimationFrame(() => {
        if (!timelineRef.current) return;

        const timelineRect = timelineRef.current.getBoundingClientRect();
        const x = e.clientX - timelineRect.left;

        const timelineStart = TIMELINE_PADDING_LEFT;
        const relativeX = x - timelineStart;
        const timelineWidth = timelineRect.width - timelineStart;

        if (relativeX >= 0 && timelineWidth > 0) {
          const percent = (relativeX / timelineWidth) * 100;
          const time = Math.max(
            0,
            Math.min(
              (percent / 100) * effectiveDocumentLength,
              effectiveDocumentLength,
            ),
          );

          const positionPx = TIMELINE_PADDING_LEFT + relativeX;
          const roundedTime = Math.round(time * 10) / 10;
          const roundedPx = Math.round(positionPx);
          const roundedPercent = Math.round(percent * 100) / 100;
          setHoverTime((prev) => (prev !== roundedTime ? roundedTime : prev));
          setHoverPositionPx((prev) => (prev !== roundedPx ? roundedPx : prev));
          setHoverPositionPercent((prev) =>
            prev !== roundedPercent ? roundedPercent : prev,
          );
        } else {
          setHoverTime(null);
          setHoverPositionPx(null);
          setHoverPositionPercent(null);
        }
      });
    },
    [effectiveDocumentLength],
  );

  const handleMouseLeave = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setHoverTime(null);
    setHoverPositionPx(null);
    setHoverPositionPercent(null);
  }, []);

  return {
    hoverTime,
    hoverPositionPx,
    hoverPositionPercent,
    timelineRef,
    handleMouseMove,
    handleMouseLeave,
  };
}
