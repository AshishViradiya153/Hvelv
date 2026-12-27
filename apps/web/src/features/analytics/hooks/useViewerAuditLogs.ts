"use client";

import { useEffect, useMemo, useRef } from "react";
import { useQuery } from "@tanstack/react-query";

import type { AuditLogs } from "@/features/analytics/server/queries/audit-logs/auditLogs";
import { auditLogsSchema } from "@/features/analytics/shared/audit/auditDto";
import { emptyRoomPollDelay } from "@/features/analytics/shared/audit/emptyRoomPollDelay.ts";
import {
  mergeAuditLogs,
  mergeAuditLogsFollowPage,
  sinceFromCache,
} from "@/features/analytics/shared/audit/roomAuditLogSync.ts";
import { buildRoomAuditLogsParams } from "@/features/analytics/shared/viewers/queryParams.ts";
import { useResolvedTimezone } from "@/hooks/preferences/useResolvedTimezone";
import {
  planCache,
  readCacheEntry,
  writeCacheEntry,
} from "@/lib/indexeddb/cache";
import { loadFromServer } from "@/lib/indexeddb/load";
import { captureCacheStamp } from "@/lib/indexeddb/scope";
import {
  buildPeriodCacheKey,
  resolvePeriodFetch,
} from "@/lib/localization/queryPeriod";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import type { TimeRangeOption } from "@/lib/utils/dateRange";
import { getApiRoomAuditLogsUrl } from "@/lib/utils/routes/apiRoutes";

const MAX_DELTA_FOLLOW_PAGES = 5;

export interface ViewerAuditLogsOptions {
  viewId: string;
  dataroomId: string;
  organizationSlug: string;
  timeRange: TimeRangeOption;
  customStart?: Date | undefined;
  customEnd?: Date | undefined;
}

export interface ViewerAuditLogsState {
  data: AuditLogs | null;
  isLoading: boolean;
  error: Error | null;
  retry: () => void;
}

export function useViewerAuditLogs({
  viewId,
  dataroomId,
  organizationSlug,
  timeRange,
  customStart,
  customEnd,
}: ViewerAuditLogsOptions): ViewerAuditLogsState {
  const timeZone = useResolvedTimezone();
  const { organizationId } = useOrgQueryIdentity({ organizationSlug });
  const periodKey = useMemo(
    () => buildPeriodCacheKey(timeRange, timeZone, customStart, customEnd),
    [timeRange, timeZone, customStart, customEnd],
  );

  const sig = useMemo(
    () =>
      [
        viewId,
        dataroomId,
        organizationSlug,
        organizationId,
        periodKey,
        timeZone,
      ].join("|"),
    [viewId, dataroomId, organizationSlug, organizationId, periodKey, timeZone],
  );

  const pollAttemptRef = useRef(0);
  const failedRef = useRef(false);
  useEffect(() => {
    pollAttemptRef.current = 0;
    failedRef.current = false;
  }, [sig]);

  const queryEnabled = Boolean(viewId && dataroomId && organizationSlug);

  // eslint-disable-next-line @tanstack/query/exhaustive-deps -- sig encodes all listed deps; refs read live
  const query = useQuery<AuditLogs>({
    queryKey: ["fr-viewer-audit-logs", sig],
    enabled: queryEnabled,
    retry: false,
    refetchInterval: (q) =>
      (q.state.data?.data.length ?? 0) > 0
        ? 60_000
        : emptyRoomPollDelay(pollAttemptRef.current),
    queryFn: async ({ signal }) => {
      const stamp = captureCacheStamp();
      const period = resolvePeriodFetch(
        timeRange,
        timeZone,
        customStart,
        customEnd,
      );
      const scope = { organizationId, organizationSlug };
      const rolling = { startDate: periodKey, endDate: periodKey };
      const baseParams = buildRoomAuditLogsParams({
        timeZone,
        startDate: period.start,
        endDate: period.end,
        actorType: "VIEWER",
        viewId,
        page: 1,
        perPage: 500,
      });
      const canonicalUrl = getApiRoomAuditLogsUrl(
        organizationSlug,
        dataroomId,
        baseParams,
      );
      const handle = planCache({ url: canonicalUrl, scope, rolling });

      try {
        const cached = await readCacheEntry<AuditLogs>(handle);
        const existing = cached?.data.data ?? [];
        const sinceDate =
          !failedRef.current && cached ? sinceFromCache(cached) : undefined;

        const fetchPage = (cursor: string | undefined) =>
          loadFromServer<AuditLogs>(
            getApiRoomAuditLogsUrl(organizationSlug, dataroomId, {
              ...baseParams,
              ...(cursor ? { cursor } : {}),
              ...(sinceDate ? { sinceDate: sinceDate.toISOString() } : {}),
            }),
            signal,
            auditLogsSchema,
          );

        // First page keeps the original merge semantics (cache fallback, period filter). Follow pages
        // accumulate by id: mergeAuditLogs' `sinceDate` gate is first-page-only, so the loop merges directly.
        const first = await fetchPage(undefined);
        let merged = mergeAuditLogs(
          existing,
          first,
          sinceDate,
          cached?.data,
          period,
        );
        // A non-delta first page carries the server's exact total; follow
        // rows are already counted in it (adding them would double-count).
        const exactTotal = sinceDate ? undefined : first.total;
        let cursor = first.nextCursor;
        for (
          let followed = 1;
          cursor && followed < MAX_DELTA_FOLLOW_PAGES;
          followed++
        ) {
          const next = await fetchPage(cursor);
          if (next.data.length === 0) {
            // Drained: the previous full page was exact-size. Strip its
            // stale "maybe more" cursor instead of inviting a no-op fetch.
            const knownTotal = Math.max(
              exactTotal ?? merged.total,
              merged.data.length,
            );
            merged = {
              data: merged.data,
              total: knownTotal,
              pageCount: 1,
              servedPage: 1,
              // Rows dropped by the display cap earlier stay honestly flagged.
              ...(merged.data.length < knownTotal ? { truncated: true } : {}),
            };
            cursor = undefined;
            break;
          }
          merged = mergeAuditLogsFollowPage(merged, next, exactTotal);
          cursor = next.nextCursor;
        }

        await writeCacheEntry({
          handle,
          family: "audit-logs",
          data: merged,
          stamp,
        });
        if (merged.data.length > 0) {
          pollAttemptRef.current = 0;
          failedRef.current = false;
        } else {
          pollAttemptRef.current += 1;
        }
        return merged;
      } catch (error) {
        pollAttemptRef.current += 1;
        failedRef.current = true;
        throw error;
      }
    },
  });

  const error = query.error instanceof Error ? query.error : null;

  return {
    data: query.data ?? null,
    isLoading: queryEnabled && query.isPending,
    error,
    retry: () => void query.refetch(),
  };
}
