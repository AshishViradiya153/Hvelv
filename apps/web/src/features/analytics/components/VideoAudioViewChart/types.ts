"use client";

export interface SegmentStateFields {
  isMuted?: number | undefined;
  playbackRate?: number | undefined;
  volume?: number | undefined;
  isFocused?: number | undefined;
  isFullscreen?: number | undefined;
}

interface ChartSegment {
  startTime: number;
  endTime: number;
  playbackRate?: number | undefined;
  volume?: number | undefined;
  isMuted?: number | undefined;
  isFocused?: number | undefined;
  isFullscreen?: number | undefined;
}

export interface ChartRow {
  row: number;
  startTime: number;
  endTime: number;
  duration: number;
  timestamp: number;
  timestampFormatted: string;
  isZeroDuration: boolean;
  segments: ChartSegment[];
}

export type ChartRowDisplay = ChartRow & {
  _isPlaceholder?: boolean | undefined;
};

export interface TimeMarkerPoint {
  time: number;
  position: number;
}

export type ChartStatus =
  "error" | "loading" | "no-data" | "no-document-length" | "data";

export interface ChartPayload {
  data: ChartRowDisplay[];
  isPlaceholder: boolean;
  state: ChartStatus;
}

export interface ZeroDurationEntry {
  startTime: number;
  endTime: number;
  timestamp: number;
  timestampFormatted: string;
  playbackRate?: number | undefined;
  volume?: number | undefined;
  isMuted?: number | undefined;
  isFocused?: number | undefined;
  isFullscreen?: number | undefined;
}

export interface RegularSegmentInput extends SegmentStateFields {
  startTime: number;
  endTime: number;
  time: number;
}

export interface ChartSegmentGroup {
  startTime: number;
  endTime: number;
  timestamp: number;
  timestampFormatted: string;
  segments: ChartSegment[];
}
