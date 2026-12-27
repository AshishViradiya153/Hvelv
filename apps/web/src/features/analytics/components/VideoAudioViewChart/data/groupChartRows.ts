"use client";

import type {
  ChartRow,
  ChartSegmentGroup,
  RegularSegmentInput,
  SegmentStateFields,
  ZeroDurationEntry,
} from "@/features/analytics/components/VideoAudioViewChart/types";
import type { PlaybackSegment } from "@/features/analytics/hooks/query/visits/usePlaybackSegments";

function segmentsHaveSameState(
  a: SegmentStateFields,
  b: SegmentStateFields,
): boolean {
  return (
    (a.isMuted ?? -1) === (b.isMuted ?? -1) &&
    (a.playbackRate ?? -1) === (b.playbackRate ?? -1) &&
    (a.volume ?? -1) === (b.volume ?? -1) &&
    (a.isFocused ?? -1) === (b.isFocused ?? -1) &&
    (a.isFullscreen ?? -1) === (b.isFullscreen ?? -1)
  );
}

export function groupChartRows(
  playbackSegments: PlaybackSegment[],
  formatTimestamp: (timestamp: number) => string,
): ChartRow[] {
  const validSegments = playbackSegments.filter(
    (s) => s.endTime >= s.startTime,
  );

  const sortedSegments = validSegments.toSorted((a, b) => {
    if (a.time !== b.time) return a.time - b.time;
    return a.startTime - b.startTime;
  });

  const grouped: ChartRow[] = [];
  let currentRow = 1;
  const zeroDurationGroups = new Map<number, ZeroDurationEntry[]>();

  const regularSegments: RegularSegmentInput[] = [];
  for (const segment of sortedSegments) {
    if (segment.startTime === segment.endTime) {
      const timeKey = segment.startTime;
      const entry: ZeroDurationEntry = {
        startTime: segment.startTime,
        endTime: segment.endTime,
        timestamp: segment.time,
        timestampFormatted: formatTimestamp(segment.time),
        playbackRate: segment.playbackRate,
        volume: segment.volume,
        isMuted: segment.isMuted,
        isFocused: segment.isFocused,
        isFullscreen: segment.isFullscreen,
      };
      const existing = zeroDurationGroups.get(timeKey);
      if (existing) existing.push(entry);
      else zeroDurationGroups.set(timeKey, [entry]);
    } else {
      regularSegments.push(segment);
    }
  }

  if (regularSegments.length > 0) {
    let currentGroup: ChartSegmentGroup | null = null;

    for (const segment of regularSegments) {
      const segmentState = {
        isMuted: segment.isMuted,
        playbackRate: segment.playbackRate,
        volume: segment.volume,
        isFocused: segment.isFocused,
        isFullscreen: segment.isFullscreen,
      };
      const firstSegment = currentGroup?.segments[0];
      const canMergeConsecutive =
        currentGroup !== null &&
        firstSegment !== undefined &&
        currentGroup.endTime === segment.startTime &&
        segmentsHaveSameState(firstSegment, segmentState);

      if (canMergeConsecutive && currentGroup !== null) {
        currentGroup.endTime = segment.endTime;
        currentGroup.segments.push({
          startTime: segment.startTime,
          endTime: segment.endTime,
          playbackRate: segment.playbackRate,
          volume: segment.volume,
          isMuted: segment.isMuted,
          isFocused: segment.isFocused,
          isFullscreen: segment.isFullscreen,
        });
      } else {
        if (currentGroup !== null) {
          grouped.push({
            row: currentRow++,
            startTime: currentGroup.startTime,
            endTime: currentGroup.endTime,
            duration: currentGroup.endTime - currentGroup.startTime,
            timestamp: currentGroup.timestamp,
            timestampFormatted: currentGroup.timestampFormatted,
            isZeroDuration: false,
            segments: currentGroup.segments,
          });
        }
        currentGroup = {
          startTime: segment.startTime,
          endTime: segment.endTime,
          timestamp: segment.time,
          timestampFormatted: formatTimestamp(segment.time),
          segments: [
            {
              startTime: segment.startTime,
              endTime: segment.endTime,
              playbackRate: segment.playbackRate,
              volume: segment.volume,
              isMuted: segment.isMuted,
              isFocused: segment.isFocused,
              isFullscreen: segment.isFullscreen,
            },
          ],
        };
      }
    }

    if (currentGroup !== null) {
      const last: ChartSegmentGroup = currentGroup;
      grouped.push({
        row: currentRow++,
        startTime: last.startTime,
        endTime: last.endTime,
        duration: last.endTime - last.startTime,
        timestamp: last.timestamp,
        timestampFormatted: last.timestampFormatted,
        isZeroDuration: false,
        segments: last.segments,
      });
    }
  }

  zeroDurationGroups.forEach((segments, timeKey) => {
    const earliestSegment = segments.reduce((earliest, current) =>
      current.timestamp < earliest.timestamp ? current : earliest,
    );
    grouped.push({
      row: currentRow++,
      startTime: timeKey,
      endTime: timeKey,
      duration: 0,
      timestamp: earliestSegment.timestamp,
      timestampFormatted: earliestSegment.timestampFormatted,
      isZeroDuration: true,
      segments: segments.map((seg) => ({
        startTime: seg.startTime,
        endTime: seg.endTime,
        playbackRate: seg.playbackRate,
        volume: seg.volume,
        isMuted: seg.isMuted,
        isFocused: seg.isFocused,
        isFullscreen: seg.isFullscreen,
      })),
    });
  });

  const sortedGroups = grouped.toSorted((a, b) => {
    if (a.timestamp !== b.timestamp) {
      return a.timestamp - b.timestamp;
    }
    return a.startTime - b.startTime;
  });

  const merged: ChartRow[] = [];
  let i = 0;

  while (i < sortedGroups.length) {
    const rowItem = sortedGroups[i];
    if (!rowItem) break;

    if (rowItem.isZeroDuration) {
      merged.push(rowItem);
      i++;
      continue;
    }

    const mergedRow: ChartRow = {
      row: rowItem.row,
      startTime: rowItem.startTime,
      endTime: rowItem.endTime,
      duration: rowItem.duration,
      timestamp: rowItem.timestamp,
      timestampFormatted: rowItem.timestampFormatted,
      isZeroDuration: rowItem.isZeroDuration,
      segments: [...rowItem.segments],
    };

    const firstSegmentState = mergedRow.segments[0];

    let j = i + 1;
    while (j < sortedGroups.length) {
      const nextRow = sortedGroups[j];
      if (!nextRow) break;

      if (nextRow.isZeroDuration) break;

      const nextFirstSegment = nextRow.segments[0];
      const consecutive = mergedRow.endTime === nextRow.startTime;
      const sameState =
        firstSegmentState &&
        nextFirstSegment &&
        segmentsHaveSameState(firstSegmentState, nextFirstSegment);

      if (consecutive && sameState) {
        mergedRow.endTime = nextRow.endTime;
        mergedRow.duration = mergedRow.endTime - mergedRow.startTime;
        // Push in place: copying the accumulator per merged row is O(k²).
        for (const segment of nextRow.segments) {
          mergedRow.segments.push(segment);
        }
        if (nextRow.timestamp < mergedRow.timestamp) {
          mergedRow.timestamp = nextRow.timestamp;
          mergedRow.timestampFormatted = nextRow.timestampFormatted;
        }
        j++;
      } else {
        break;
      }
    }

    merged.push(mergedRow);
    i = j;
  }

  merged.forEach((row, index) => {
    row.row = index + 1;
  });

  return merged;
}
