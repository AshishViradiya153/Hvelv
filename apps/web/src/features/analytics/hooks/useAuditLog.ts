/* @license Enterprise */

"use client";

import { useEffect, useEffectEvent, useMemo, useRef } from "react";
import { useQuery } from "@tanstack/react-query";

import type { AuditLogs } from "@/features/analytics/server/queries/audit-logs/auditLogs";
import type { AuditViewers } from "@/features/analytics/server/queries/audit-logs/auditViewers";
import {
  auditLogsSchema,
  auditViewersSchema,
} from "@/features/analytics/shared/audit/auditDto.ts";
import { emptyRoomPollDelay } from "@/features/analytics/shared/audit/emptyRoomPollDelay.ts";
import {
  buildRoomAuditLogsParams,
  buildRoomViewersParams,
} from "@/features/analytics/shared/viewers/queryParams.ts";
import { VERIFIED_VALUE } from "@/features/content";
import { useResolvedTimezone } from "@/hooks/preferences/useResolvedTimezone";
import {
  AUDIT_LOG_VERIFIED,
  AUDIT_VIEWER_VERIFIED,
} from "@/lib/constants/tableQueryKeys";
import { planCache } from "@/lib/indexeddb/cache";
import { loadForClientCache } from "@/lib/indexeddb/load";
import { fetchWithClientCache } from "@/lib/indexeddb/revalidate";
import {
  buildPeriodCacheKey,
  resolvePeriodFetch,
} from "@/lib/localization/queryPeriod";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import { keepPreviousDataForPath } from "@/lib/query/placeholder";
import { useCacheHydration } from "@/lib/query/useCacheHydration";
import type { TimeRangeOption } from "@/lib/utils/dateRange";
import {
  getApiRoomAnalyticsUrl,
  getApiRoomAuditLogsUrl,
} from "@/lib/utils/routes/apiRoutes";

/** Live-room cadence once rows exist; matches the endpoints' 60s freshness grant. */
const AUDIT_LIVE_REFRESH_MS = 60_000;

export interface AuditLogOptions {
  organizationSlug: string;
  dataroomId: string;
  tab: "viewer" | "all";
  page: number;
  perPage: number;
  timeRange: TimeRangeOption;
  customStart?: Date | undefined;
  customEnd?: Date | undefined;
  groupId?: string | undefined;
  verifiedOnly?: boolean | undefined;
  allVerifiedOnly?: boolean | undefined;
  viewerFilters?: string[] | undefined;
  targets?: string[] | undefined;
  /** Audit log actor/action filters, applied by the server. */
  actors?: string[] | undefined;
  actions?: string[] | undefined;
  /** Target-id filter for the All tab (distinct from viewer-tab `targets`). */
  auditTargets?: string[] | undefined;
  cursor?: string | undefined;
  onLogsNextCursor?:
    ((page: number, nextCursor: string | undefined) => void) | undefined;
  onViewersNextCursor?:
    ((page: number, nextCursor: string | undefined) => void) | undefined;
}

export interface AuditLogState {
  logs: AuditLogs | null;
  viewers: AuditViewers | null;
  /** The last fetch failed: the table must say so instead of loading forever. */
  error: Error | null;
  isPending: boolean;
  isPlaceholderData: boolean;
  isFetching: boolean;
  refetch: () => Promise<unknown>;
}

export function useAuditLog({
  organizationSlug,
  dataroomId,
  tab,
  page,
  perPage,
  timeRange,
  customStart,
  customEnd,
  groupId,
  verifiedOnly,
  allVerifiedOnly,
  viewerFilters,
  targets,
  actors,
  actions,
  auditTargets,
  cursor,
  onLogsNextCursor,
  onViewersNextCursor,
}: AuditLogOptions): AuditLogState {
  const timeZone = useResolvedTimezone();
  const { organizationId } = useOrgQueryIdentity({ organizationSlug });
  const periodKey = useMemo(
    () => buildPeriodCacheKey(timeRange, timeZone, customStart, customEnd),
    [timeRange, timeZone, customStart, customEnd],
  );

  // Parent callbacks change every render: useEffectEvent keeps them out of deps.
  const onLogsNextCursorEvent = useEffectEvent(
    (page: number, nextCursor: string | undefined) =>
      onLogsNextCursor?.(page, nextCursor),
  );
  const onViewersNextCursorEvent = useEffectEvent(
    (page: number, nextCursor: string | undefined) =>
      onViewersNextCursor?.(page, nextCursor),
  );

  // The cache is keyed by the request, so the rolling window is bucketed.
  const scope = useMemo(
    () => ({ organizationId, organizationSlug }),
    [organizationId, organizationSlug],
  );
  const rolling = useMemo(
    () => ({ startDate: periodKey, endDate: periodKey }),
    [periodKey],
  );
  const queryEnabled =
    Boolean(dataroomId) && Boolean(organizationSlug || organizationId);

  const logsUrl = useMemo(() => {
    const period = resolvePeriodFetch(
      timeRange,
      timeZone,
      customStart,
      customEnd,
    );
    return getApiRoomAuditLogsUrl(
      organizationSlug,
      dataroomId,
      buildRoomAuditLogsParams({
        timeZone,
        startDate: period.start,
        endDate: period.end,
        actorType: "all",
        groupId,
        page,
        perPage,
        cursor,
        actors,
        actions,
        targets: auditTargets,
        verifiedOnly: allVerifiedOnly,
        verifiedKey: AUDIT_LOG_VERIFIED,
        verifiedValue: VERIFIED_VALUE,
      }),
    );
  }, [
    organizationSlug,
    dataroomId,
    timeRange,
    timeZone,
    customStart,
    customEnd,
    page,
    perPage,
    cursor,
    actors,
    actions,
    auditTargets,
    allVerifiedOnly,
    groupId,
  ]);

  const viewersUrl = useMemo(() => {
    const period = resolvePeriodFetch(
      timeRange,
      timeZone,
      customStart,
      customEnd,
    );
    return getApiRoomAnalyticsUrl(
      organizationSlug,
      dataroomId,
      "viewers",
      buildRoomViewersParams({
        timeZone,
        startDate: period.start,
        endDate: period.end,
        groupId,
        page,
        perPage,
        cursor,
        viewerFilters,
        targets,
        verifiedOnly,
        verifiedKey: AUDIT_VIEWER_VERIFIED,
        verifiedValue: VERIFIED_VALUE,
      }),
    );
  }, [
    organizationSlug,
    dataroomId,
    timeRange,
    timeZone,
    customStart,
    customEnd,
    groupId,
    page,
    perPage,
    cursor,
    viewerFilters,
    targets,
    verifiedOnly,
  ]);

  useCacheHydration({ url: logsUrl, scope, enabled: tab === "all", rolling });
  useCacheHydration({
    url: viewersUrl,
    scope,
    enabled: tab === "viewer",
    rolling,
  });

  const pollAttemptRef = useRef(0);
  useEffect(() => {
    pollAttemptRef.current = 0;
  }, [logsUrl]);
  // eslint-disable-next-line @tanstack/query/exhaustive-deps -- logsUrl encodes scope+rolling; poll ref read live
  const logsQuery = useQuery<AuditLogs>({
    queryKey: [logsUrl],
    enabled: tab === "all" && queryEnabled && Boolean(logsUrl),
    queryFn: async ({ signal }) => {
      const handle = planCache({ url: logsUrl, scope, rolling });
      try {
        const result = await fetchWithClientCache<AuditLogs>({
          handle,
          family: "audit-logs",
          signal,
          load: (init) =>
            loadForClientCache<AuditLogs>(logsUrl, init, auditLogsSchema),
        });
        pollAttemptRef.current =
          result.data.length > 0 ? 0 : pollAttemptRef.current + 1;
        return result;
      } catch (error) {
        // Count failures too, or a hard error polls at the 2.5s base forever.
        pollAttemptRef.current += 1;
        throw error;
      }
    },
    // Room-scoped URLs carry no org params, so the org-checked placeholder
    // can never apply here; the room id in the path is the identity scope.
    placeholderData: keepPreviousDataForPath<AuditLogs>(logsUrl),
    retry: false,
    refetchInterval: (query) =>
      query.state.data && query.state.data.data.length > 0
        ? AUDIT_LIVE_REFRESH_MS
        : emptyRoomPollDelay(pollAttemptRef.current),
  });

  const viewersPollAttemptRef = useRef(0);
  useEffect(() => {
    viewersPollAttemptRef.current = 0;
  }, [viewersUrl]);
  // eslint-disable-next-line @tanstack/query/exhaustive-deps -- viewersUrl encodes scope+rolling; poll ref read live
  const viewersQuery = useQuery<AuditViewers>({
    queryKey: [viewersUrl],
    enabled: tab === "viewer" && queryEnabled && Boolean(viewersUrl),
    queryFn: async ({ signal }) => {
      const handle = planCache({ url: viewersUrl, scope, rolling });
      try {
        const result = await fetchWithClientCache<AuditViewers>({
          handle,
          family: "audit-viewers",
          signal,
          load: (init) =>
            loadForClientCache<AuditViewers>(
              viewersUrl,
              init,
              auditViewersSchema({ page, perPage }),
            ),
        });
        viewersPollAttemptRef.current =
          result.data.length > 0 ? 0 : viewersPollAttemptRef.current + 1;
        return result;
      } catch (error) {
        viewersPollAttemptRef.current += 1;
        throw error;
      }
    },
    placeholderData: keepPreviousDataForPath<AuditViewers>(viewersUrl),
    retry: false,
    refetchInterval: (query) =>
      query.state.data && query.state.data.data.length > 0
        ? AUDIT_LIVE_REFRESH_MS
        : emptyRoomPollDelay(viewersPollAttemptRef.current),
  });

  useEffect(() => {
    if (logsQuery.data && logsQuery.data.data.length > 0) {
      pollAttemptRef.current = 0;
    }
  }, [logsQuery.data]);

  useEffect(() => {
    if (logsQuery.isPlaceholderData) return;
    if (tab === "all" && logsQuery.data) {
      onLogsNextCursorEvent(page, logsQuery.data.nextCursor);
    }
  }, [tab, page, logsQuery.data, logsQuery.isPlaceholderData]);

  useEffect(() => {
    if (viewersQuery.isPlaceholderData) return;
    if (tab === "viewer" && viewersQuery.data) {
      onViewersNextCursorEvent(page, viewersQuery.data.nextCursor);
    }
  }, [tab, page, viewersQuery.data, viewersQuery.isPlaceholderData]);

  const activeQuery = tab === "all" ? logsQuery : viewersQuery;
  const error = activeQuery.error ?? null;

  return {
    logs: tab === "all" ? (logsQuery.data ?? null) : null,
    viewers: tab === "viewer" ? (viewersQuery.data ?? null) : null,
    error: error instanceof Error ? error : null,
    isPending: queryEnabled && activeQuery.isPending,
    isPlaceholderData: activeQuery.isPlaceholderData,
    isFetching: activeQuery.isFetching,
    refetch: activeQuery.refetch,
  };
}
