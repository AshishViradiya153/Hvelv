"use client";

import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";

import { orgDataKey } from "@hvelv/shared/lib/orgSlugResolution";

import type { AuditViewers } from "@/features/analytics/server/queries/audit-logs/auditViewers";
import { auditViewersSchema } from "@/features/analytics/shared/audit/auditDto.ts";
import { buildRoomViewersParams } from "@/features/analytics/shared/viewers/queryParams.ts";
import {
  useInvalidCursorRecovery,
  useResetPageBeyondCount,
  useResetPageOnFilter,
  useTableCursor,
  VERIFIED_VALUE,
  type NuqsUpdate,
} from "@/features/content";
import { useResolvedTimezone } from "@/hooks/preferences/useResolvedTimezone";
import {
  AUDIT_VIEWER_VERIFIED,
  GROUP_VIEWERS_CURSOR_KEY,
} from "@/lib/constants/tableQueryKeys";
import { fetcherSchema } from "@/lib/fetcher";
import { apiQueryOptions, queryPending } from "@/lib/query/options";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import type { OrgScope } from "@/lib/query/orgScope";
import { keepPreviousData } from "@/lib/query/placeholder";
import { getApiRoomAnalyticsUrl } from "@/lib/utils/routes/apiRoutes";

type AuditViewersOptions = OrgScope & {
  dataroomId: string;
  groupId?: string | undefined;
  page?: number | undefined;
  perPage?: number | undefined;
  startDate?: Date | undefined;
  endDate?: Date | undefined;
  viewerFilters?: string[] | undefined;
  targets?: string[] | undefined;
  verifiedOnly?: boolean | undefined;
  enabled?: boolean | undefined;
  cursor?: string | undefined;
  onNextCursor?:
    ((page: number, nextCursor: string | undefined) => void) | undefined;
};

function useAuditViewersQuery({
  organizationSlug: organizationSlugProp,
  organizationId: organizationIdProp,
  dataroomId,
  groupId,
  page = 1,
  perPage = 100,
  startDate,
  endDate,
  viewerFilters,
  targets,
  verifiedOnly,
  enabled = true,
  cursor,
  onNextCursor,
}: AuditViewersOptions) {
  const { organizationSlug, organizationId } = useOrgQueryIdentity({
    organizationSlug: organizationSlugProp,
    organizationId: organizationIdProp,
  });
  const timeZone = useResolvedTimezone();

  const queryParams = buildRoomViewersParams({
    timeZone,
    startDate,
    endDate,
    groupId,
    page,
    perPage,
    cursor,
    viewerFilters,
    targets,
    verifiedOnly,
    verifiedKey: AUDIT_VIEWER_VERIFIED,
    verifiedValue: VERIFIED_VALUE,
  });

  const url = getApiRoomAnalyticsUrl(
    organizationSlug ?? "",
    dataroomId,
    "viewers",
    queryParams,
  );
  const queryEnabled =
    enabled &&
    Boolean(dataroomId) &&
    Boolean(organizationSlug || organizationId);
  const key = queryEnabled
    ? orgDataKey(url, organizationSlug, organizationId)
    : null;

  const { data, error, isFetching, isPlaceholderData, refetch } = useQuery({
    ...apiQueryOptions<AuditViewers>(
      key,
      "hooks/query/analytics/useAuditViewers:key",
      (url, init) =>
        fetcherSchema(url, auditViewersSchema({ page, perPage }), init),
    ),
    placeholderData: keepPreviousData<AuditViewers>(key),
  });

  useEffect(() => {
    // Placeholder data is the previous page's response: remembering its
    // nextCursor under this page number poisons the cursor map.
    if (isPlaceholderData) return;
    onNextCursor?.(page, data?.nextCursor);
  }, [data?.nextCursor, onNextCursor, page, isPlaceholderData]);

  return {
    data,
    error,
    isPending: queryPending(key, data, error),
    isFetching,
    isPlaceholderData,
    refetch,
  };
}

export function useAuditViewers(
  params: Omit<AuditViewersOptions, "cursor" | "onNextCursor"> & {
    filterKey: string;
    page: number;
    setPage: (page: number) => NuqsUpdate;
    cursorKey?: string | undefined;
  },
) {
  const {
    filterKey,
    page,
    setPage,
    cursorKey = GROUP_VIEWERS_CURSOR_KEY,
    ...rest
  } = params;

  const { cursorForPage, rememberNextPage, clearCursors } = useTableCursor({
    cursorKey,
    page,
    scopeKey: filterKey,
  });
  useResetPageOnFilter(filterKey, page, setPage, clearCursors);

  const query = useAuditViewersQuery({
    ...rest,
    page,
    cursor: cursorForPage(page),
    onNextCursor: rememberNextPage,
  });

  useInvalidCursorRecovery(query.error, clearCursors, setPage);
  // A page past the count does not exist: fall back to the last real one.
  useResetPageBeyondCount(
    page,
    query.data?.pageCount ?? page,
    setPage,
    clearCursors,
  );

  return { ...query, clearCursors };
}
