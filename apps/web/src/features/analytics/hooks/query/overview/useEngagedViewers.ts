"use client";

import { useMemo } from "react";
import { z } from "zod";

import { useDocumentAnalyticsQuery } from "@/features/analytics/hooks/query/useDocumentAnalyticsQuery";
import {
  engagedViewersWireSchema,
  type EngagedViewer,
  type EngagedViewersResult,
} from "@/features/analytics/shared/viewers/documentEngagement.ts";
import type { OrgScope } from "@/lib/query/orgScope";

const engagedViewersWireResponseSchema = z
  .object({ data: engagedViewersWireSchema })
  .transform((v) => v.data);

const EMPTY_ENGAGED_VIEWERS: EngagedViewer[] = [];

type EngagedViewersOptions = OrgScope & {
  documentId: string;
  versionNumbers?: number[] | null | undefined;
  since?: number | undefined;
  until?: number | undefined;
  excludeInternal?: boolean | undefined;
  viewerEmails?: string[] | undefined;
  verifiedOnly?: boolean | undefined;
  dataroomId?: string | undefined;
  groupId?: string | undefined;
  linkId?: string | undefined;
  enabled?: boolean | undefined;
};

type EngagedViewersWireResult = Omit<EngagedViewersResult, "viewers"> & {
  viewers: Array<
    Omit<EngagedViewer, "lastViewed" | "lastDownloaded"> & {
      lastViewed: string;
      lastDownloaded: string | null;
    }
  >;
};

export default function useEngagedViewers(options: EngagedViewersOptions) {
  const {
    data: wireData,
    isPending,
    isFetching,
    error,
    refetch,
  } = useDocumentAnalyticsQuery<EngagedViewersWireResult>(options, {
    queryKeyTag: "hooks/query/analytics/useEngagedViewers:key",
    path: "analytics/engaged-viewers",
    alwaysSendVersionNumbers: true,
    extraParams: { linkId: options.linkId },
    schema: engagedViewersWireResponseSchema,
  });

  // Wire dates arrive as ISO strings (JSON); revive to Date for consumers.
  const data = useMemo<EngagedViewersResult | undefined>(() => {
    if (!wireData) return undefined;
    return {
      ...wireData,
      viewers: wireData.viewers.map((viewer) => ({
        ...viewer,
        lastViewed: new Date(viewer.lastViewed),
        lastDownloaded: viewer.lastDownloaded
          ? new Date(viewer.lastDownloaded)
          : null,
      })),
    };
  }, [wireData]);

  return {
    viewers: data?.viewers ?? EMPTY_ENGAGED_VIEWERS,
    total: data?.total ?? 0,
    isPending,
    isFetching,
    error,
    refetch,
  };
}
