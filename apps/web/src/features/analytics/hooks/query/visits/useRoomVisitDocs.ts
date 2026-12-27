"use client";

import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { z } from "zod";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import type { RoomVisitDocs } from "@/features/analytics/server/queries/visits/docs/dataroomVisitDocuments";
import { ANALYTICS_MAX_PER_PAGE } from "@/features/analytics/shared/dataroom/params/limits.ts";
import {
  ANALYTICS_DEFAULT_PER_PAGE,
  clampPerPage,
} from "@/features/analytics/shared/dataroom/reads/analytics.ts";
import { buildAnalyticsParams } from "@/features/analytics/shared/viewers/queryParams.ts";
import {
  useInvalidCursorRecovery,
  useResetPageBeyondCount,
  useResetPageOnFilter,
  useServedPage,
  useTableCursor,
} from "@/features/content";
import { useResolvedTimezone } from "@/hooks/preferences/useResolvedTimezone";
import {
  useTablePageState,
  useTablePerPageState,
} from "@/hooks/query/useTableUrlState";
import { visitDocsCursorKey } from "@/lib/constants/tableQueryKeys";
import { fetcherSchema } from "@/lib/fetcher";
import { apiQueryOptions } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import { keepPreviousData } from "@/lib/query/placeholder";
import { getApiRoomAnalyticsUrl } from "@/lib/utils/routes/apiRoutes";

const EMPTY_VISITS: RoomVisitDocs["visits"] = [];

const roomVisitDocsSchema = z.object({
  visits: z.array(
    z.object({
      viewId: z.string(),
      documentId: z.string(),
      documentName: z.string(),
      documentPageCount: z.number().nullable(),
      documentType: z.string().nullable(),
      documentContentType: z.string().nullable(),
      documentLength: z.number().nullable(),
      versionNumber: z.number().nullable(),
      versionPageCount: z.number().nullable(),
      sheetNames: z.array(z.string()).nullable(),
      viewDurationTotal: z.number(),
      viewCompletionPercentage: z.number(),
      viewedAt: z.coerce.date(),
      downloadedAt: z.coerce.date().nullable(),
      isDownloadOnly: z.boolean(),
      dataRoomId: z.string(),
    }),
  ),
  total: z.number(),
  pageCount: z.number(),
  servedPage: z.number(),
  nextCursor: z.string().optional(),
});

export function useRoomVisitDocs({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  dataroomId,
  viewId,
  startDate,
  endDate,
  enabled = true,
}: {
  organizationSlug?: string | undefined;
  organizationId?: string | undefined;
  dataroomId: string;
  viewId: string;
  startDate?: Date | undefined;
  endDate?: Date | undefined;
  enabled?: boolean | undefined;
}) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const timeZone = useResolvedTimezone();
  const pageKey = `drvdPage_${viewId}`;
  const perPageKey = `drvdPerPage_${viewId}`;
  const { page, setPage } = useTablePageState(pageKey);
  const perPage = useTablePerPageState(
    perPageKey,
    ANALYTICS_DEFAULT_PER_PAGE,
    clampPerPage,
    ANALYTICS_MAX_PER_PAGE,
  );
  const canFetch =
    enabled &&
    Boolean(organizationSlug || organizationId) &&
    !!dataroomId &&
    !!viewId;
  const cursorKey = visitDocsCursorKey(viewId);
  // Scope identity includes perPage: cursors are minted against a page size,
  // and useTableCursor clears them during render when this changes.
  const scopeKey = `${organizationSlug ?? ""}|${organizationId ?? ""}|${dataroomId}|${viewId}|${startDate?.toISOString() ?? ""}|${endDate?.toISOString() ?? ""}|${perPage}`;
  const { cursorForPage, rememberNextPage, clearCursors } = useTableCursor({
    cursorKey,
    page,
    scopeKey,
  });
  useResetPageOnFilter(scopeKey, page, setPage, clearCursors);

  const cursor = cursorForPage(page);

  const url = canFetch
    ? getApiRoomAnalyticsUrl(
        organizationSlug ?? "",
        dataroomId,
        `visits/${viewId}/documents`,
        buildAnalyticsParams({
          timeZone,
          startDate,
          endDate,
          extra: {
            page,
            perPage,
            ...(cursor ? { cursor } : {}),
          },
        }),
      )
    : null;

  const key = canFetch
    ? orgDataKey(url, organizationSlug, organizationId)
    : null;

  const { data, error, isPending, isFetching, isPlaceholderData, refetch } =
    useQuery({
      ...apiQueryOptions<RoomVisitDocs>(
        key,
        "hooks/query/analytics/useRoomVisitDocs:key",
        (url, init) => fetcherSchema(url, roomVisitDocsSchema, init),
      ),
      placeholderData: keepPreviousData<RoomVisitDocs>(key),
    });

  useInvalidCursorRecovery(error, clearCursors, setPage);

  useEffect(() => {
    // Placeholder data is the previous page's answer: its cursor does not
    // belong to this page.
    if (isPlaceholderData) return;
    if (data?.nextCursor) {
      rememberNextPage(page, data.nextCursor);
    }
  }, [data?.nextCursor, page, rememberNextPage, isPlaceholderData]);

  const pageCount = Math.max(data?.pageCount ?? 1, 1);
  // Without a fresh answer there is no count to judge the page against.
  useResetPageBeyondCount(
    page,
    data && !isPlaceholderData ? pageCount : page,
    setPage,
    clearCursors,
  );
  // The page the server served, not the one that was asked for.
  useServedPage(
    isPlaceholderData ? undefined : data?.servedPage,
    page,
    setPage,
  );

  return {
    visits: data?.visits ?? EMPTY_VISITS,
    total: data?.total ?? 0,
    pageCount,
    perPage,
    isPending: canFetch && isPending,
    isFetching: canFetch && isFetching,
    error,
    refetch,
  };
}
