"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";

import {
  auditLogsSchema,
  buildRoomAuditLogsParams,
  type AuditLogEntry,
  type AuditLogs,
} from "@/features/analytics";
import { useResolvedTimezone } from "@/hooks/preferences/useResolvedTimezone";
import { loadFromServer } from "@/lib/indexeddb/load";
import { useOrgQueryIdentity } from "@/lib/query/orgQueryIdentity";
import { getApiRoomAuditLogsUrl } from "@/lib/utils/routes/apiRoutes";

const EMPTY_ENTRIES: AuditLogEntry[] = [];

const ACTIVITY_PAGE_SIZE = 500;
/** Bound the full-history walk: 20 pages x 500 rows per poll cycle. */
const MAX_ACTIVITY_PAGES = 20;
const ACTIVITY_REFRESH_MS = 60_000;

/** The API defaults to a rolling window; pin a floor for old tasks. */
const ACTIVITY_HISTORY_START = new Date("2020-01-01T00:00:00.000Z");

export interface TaskActivityOptions {
  taskId: string | null;
  dataroomId: string;
  organizationSlug: string;
  /** ISO creation time of the task; bounds the scan to the task's lifetime. */
  since?: string | undefined;
}

export interface TaskActivityState {
  entries: AuditLogEntry[];
  isLoading: boolean;
  isFetching: boolean;
  error: Error | null;
  refetch: () => void;
}

/** All audit events for one task: the task, comments, submissions, checklist actions, viewer events. */
export function useTaskActivity({
  taskId,
  dataroomId,
  organizationSlug,
  since,
}: TaskActivityOptions): TaskActivityState {
  const timeZone = useResolvedTimezone();
  const { organizationId } = useOrgQueryIdentity({ organizationSlug });
  // Clock skew: the creation audit row can precede the stored createdAt.
  const startDate = useMemo(() => {
    if (!since) return ACTIVITY_HISTORY_START;
    const created = new Date(since);
    if (Number.isNaN(created.getTime())) return ACTIVITY_HISTORY_START;
    return new Date(created.getTime() - 60_000);
  }, [since]);
  const queryEnabled =
    Boolean(taskId) && Boolean(dataroomId) && Boolean(organizationSlug);

  const query = useQuery<AuditLogEntry[]>({
    queryKey: [
      "task-activity",
      organizationId,
      organizationSlug,
      dataroomId,
      taskId,
      startDate.toISOString(),
      timeZone,
    ],
    enabled: queryEnabled,
    retry: false,
    // Keep the sidebar live, but stop polling a failing endpoint.
    refetchInterval: (query) =>
      query.state.status === "error" ? false : ACTIVITY_REFRESH_MS,
    queryFn: async ({ signal }) => {
      if (!taskId) return EMPTY_ENTRIES;

      const baseParams = buildRoomAuditLogsParams({
        timeZone,
        startDate,
        actorType: "all",
        page: 1,
        perPage: ACTIVITY_PAGE_SIZE,
        taskId,
      });
      const url = (cursor?: string) =>
        getApiRoomAuditLogsUrl(organizationSlug, dataroomId, {
          ...baseParams,
          ...(cursor ? { cursor } : {}),
        });

      const first = await loadFromServer<AuditLogs>(
        url(),
        signal,
        auditLogsSchema,
      );
      const seen = new Set<string>();
      const entries: AuditLogEntry[] = [];
      const collect = (rows: AuditLogEntry[]) => {
        for (const row of rows) {
          if (seen.has(row.id)) continue;
          seen.add(row.id);
          entries.push(row);
        }
      };
      collect(first.data);

      // Read to the end; a cursor cycle, empty page, or the page cap must
      // terminate the walk, never spin or fetch unbounded history per poll.
      let cursor = first.nextCursor;
      const seenCursors = new Set<string>();
      let pagesFetched = 1;
      while (
        cursor &&
        !seenCursors.has(cursor) &&
        pagesFetched < MAX_ACTIVITY_PAGES
      ) {
        seenCursors.add(cursor);
        pagesFetched += 1;
        const next = await loadFromServer<AuditLogs>(
          url(cursor),
          signal,
          auditLogsSchema,
        );
        collect(next.data);
        if (next.data.length === 0) break;
        cursor = next.nextCursor;
      }

      return entries;
    },
  });

  return {
    entries: query.data ?? EMPTY_ENTRIES,
    isLoading: queryEnabled && query.isPending,
    isFetching: query.isFetching,
    error: query.error instanceof Error ? query.error : null,
    refetch: () => void query.refetch(),
  };
}
