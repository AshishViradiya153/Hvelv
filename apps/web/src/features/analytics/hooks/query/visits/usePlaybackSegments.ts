import { z } from "zod";

import { useVisitCacheQuery } from "@/features/analytics/hooks/query/overview/useVisitCacheQuery";
import type { OrgScope } from "@/lib/query/orgScope";

export interface PlaybackSegment {
  startTime: number; // Start time in seconds
  endTime: number; // End time in seconds
  versionNumber?: number | undefined;
  time: number; // Timestamp when this segment was watched (Unix timestamp in milliseconds)
  playbackRate?: number | undefined; // Playback rate (100 = 1.0x, 150 = 1.5x, etc.)
  volume?: number | undefined; // Volume (0-100)
  isMuted?: number | undefined; // Whether muted (0 or 1)
  isFocused?: number | undefined; // Whether tab was focused (0 or 1)
  isFullscreen?: number | undefined;
}

const playbackSegmentSchema = z.object({
  startTime: z.number(),
  endTime: z.number(),
  versionNumber: z.number().optional(),
  time: z.number(),
  playbackRate: z.number().optional(),
  volume: z.number().optional(),
  isMuted: z.number().optional(),
  isFocused: z.number().optional(),
  isFullscreen: z.number().optional(),
});

type PlaybackSegmentsOptions = OrgScope & {
  documentId: string;
  viewId: string;
  since?: number | undefined;
  until?: number | undefined;
  viewedAt?: Date | string | null | undefined;
  enabled?: boolean | undefined;
};

export default function usePlaybackSegments({
  organizationSlug,
  organizationId,
  documentId,
  viewId,
  since,
  until,
  viewedAt,
  enabled = true,
}: PlaybackSegmentsOptions) {
  const { data, isPending, error } = useVisitCacheQuery<PlaybackSegment>({
    organizationSlug,
    organizationId,
    viewId,
    endpoint: "playback-segments",
    extraParams: { documentId, since, until },
    viewedAt,
    enabled: enabled && !!documentId,
    queryKeyTag: "hooks/query/analytics/usePlaybackSegments:key",
    schema: playbackSegmentSchema,
  });
  return { playbackSegments: data, isPending, error };
}
