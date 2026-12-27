"use client";

import { z } from "zod";

import {
  useDocumentAnalyticsQuery,
  type DocumentAnalyticsQueryOptions,
} from "@/features/analytics/hooks/query/useDocumentAnalyticsQuery";
import {
  playbackDropoffRowSchema,
  type PlaybackDropoffRow,
} from "@/features/analytics/shared/playback/playbackDropoff.ts";

type PlaybackDropoff = { data: PlaybackDropoffRow[] };

const playbackDropoffSchema = z.object({
  data: z.array(playbackDropoffRowSchema),
});

type PlaybackDropoffOptions = DocumentAnalyticsQueryOptions & {
  versionNumber: number | null;
  bucketSize?: number | undefined;
};

const EMPTY_DROPOFF: PlaybackDropoffRow[] = [];

export default function usePlaybackDropoff({
  bucketSize = 5,
  ...options
}: PlaybackDropoffOptions) {
  const { data, isPending, error } = useDocumentAnalyticsQuery<PlaybackDropoff>(
    options,
    {
      queryKeyTag: "hooks/query/analytics/usePlaybackDropoff:key",
      path: "version/{version}/playback-dropoff",
      extraParams: { bucketSize },
      schema: playbackDropoffSchema,
    },
  );

  return {
    dropoff: data?.data ?? EMPTY_DROPOFF,
    isPending,
    error,
  };
}
