"use client";

import { useMemo } from "react";

import type {
  ChartPayload,
  ChartRowDisplay,
  ChartStatus,
} from "@/features/analytics/components/VideoAudioViewChart/types";
import type { PlaybackSegment } from "@/features/analytics/hooks/query/visits/usePlaybackSegments";

import { groupChartRows } from "./groupChartRows";

export function deriveDocumentLength(
  documentLength: number | null,
  playbackSegments: PlaybackSegment[] | undefined,
): number | null {
  if (documentLength != null && documentLength > 0) return documentLength;
  if (!playbackSegments?.length) return null;
  const maxEnd = Math.max(...playbackSegments.map((s) => s.endTime));
  return maxEnd > 0 ? maxEnd : null;
}

export interface ChartOptions {
  playbackSegments: PlaybackSegment[];
  loading: boolean;
  error: unknown;
  documentLength: number | null;
  derivedDocumentLength: number | null;
  formatTimestamp: (timestamp: number) => string;
  placeholderChart: ChartRowDisplay[];
}

export function useChartData({
  playbackSegments,
  loading,
  error,
  documentLength,
  derivedDocumentLength,
  formatTimestamp,
  placeholderChart,
}: ChartOptions): ChartPayload {
  return useMemo(() => {
    const hasError = !!error;
    const hasNoData = playbackSegments.length === 0;
    const effectiveLength = documentLength ?? derivedDocumentLength ?? null;
    const hasNoDocumentLength = effectiveLength == null || effectiveLength <= 0;

    if (hasError || hasNoData || hasNoDocumentLength) {
      const state: ChartStatus = hasError
        ? "error"
        : hasNoData
          ? loading
            ? "loading"
            : "no-data"
          : "no-document-length";
      return {
        data: placeholderChart,
        isPlaceholder: true,
        state,
      };
    }

    return {
      data: groupChartRows(playbackSegments, formatTimestamp),
      isPlaceholder: false,
      state: "data",
    };
  }, [
    playbackSegments,
    documentLength,
    derivedDocumentLength,
    formatTimestamp,
    loading,
    error,
    placeholderChart,
  ]);
}
