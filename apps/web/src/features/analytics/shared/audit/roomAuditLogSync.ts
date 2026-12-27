import { DELTA_CAP } from "@/features/analytics/shared/dataroom/params/limits.ts";
import { isInPeriod } from "@/lib/localization/queryPeriod";
import type { DateRange } from "@/lib/utils/dateRange";

import type { AuditLogEntry, AuditLogs } from "./auditDto";

export type LogsCacheMeta = {
  data: AuditLogs;
  storedAt: number;
};

function filterLogsToPeriod(result: AuditLogs, period: DateRange): AuditLogs {
  const data = result.data.filter((log) => isInPeriod(log.timestamp, period));
  const removed = result.data.length - data.length;
  return {
    data,
    total: Math.max(data.length, result.total - removed),
    pageCount: 1,
    servedPage: 1,
    // Continuation belongs to the unconsumed server window, not the rows:
    // period filtering must never drop it or deltas silently truncate.
    ...(result.nextCursor ? { nextCursor: result.nextCursor } : {}),
    ...(result.truncated ? { truncated: true } : {}),
  };
}

export function mergeAuditLogs(
  existing: AuditLogEntry[],
  fresh: AuditLogs,
  sinceDate: Date | undefined,
  cachedFallback: AuditLogs | undefined,
  period: DateRange,
): AuditLogs {
  let merged: AuditLogs;

  if (sinceDate && fresh.data.length > 0) {
    const byId = new Map<string, AuditLogEntry>();
    for (const log of existing) byId.set(log.id, log);
    const freshNewCount = fresh.data.filter((log) => !byId.has(log.id)).length;
    for (const log of fresh.data) byId.set(log.id, log);
    const mergedList = Array.from(byId.values()).toSorted((a, b) => {
      const byTime =
        new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();
      return byTime !== 0 ? byTime : b.id.localeCompare(a.id);
    });
    const capped = mergedList.slice(0, DELTA_CAP);
    const truncated =
      capped.length < mergedList.length ||
      Boolean(fresh.nextCursor) ||
      Boolean(fresh.truncated);
    merged = {
      data: capped,
      // Known total grows by genuinely new rows; the cap slices only the
      // display list, and `truncated` says the list is a newest-N window.
      total: Math.max(
        capped.length,
        (cachedFallback?.total ?? 0) + freshNewCount,
      ),
      pageCount: 1,
      servedPage: 1,
      // Full delta page ⇒ server window may hold more: pass the cursor through.
      ...(fresh.nextCursor ? { nextCursor: fresh.nextCursor } : {}),
      ...(truncated ? { truncated: true } : {}),
    };
  } else if (sinceDate && fresh.data.length === 0 && cachedFallback) {
    merged = cachedFallback;
  } else {
    merged = fresh;
  }

  return filterLogsToPeriod(merged, period);
}

/** Merge one follow page; `exactTotal` (non-delta first page) already counts follow rows — never add them. */
export function mergeAuditLogsFollowPage(
  merged: AuditLogs,
  next: AuditLogs,
  exactTotal: number | undefined,
): AuditLogs {
  const byId = new Map(merged.data.map((log) => [log.id, log]));
  const addedCount = next.data.filter((log) => !byId.has(log.id)).length;
  for (const log of next.data) byId.set(log.id, log);
  const list = Array.from(byId.values())
    .toSorted((a, b) => {
      const byTime =
        new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime();
      return byTime !== 0 ? byTime : b.id.localeCompare(a.id);
    })
    .slice(0, DELTA_CAP);
  const knownTotal =
    exactTotal !== undefined
      ? Math.max(exactTotal, byId.size)
      : Math.max(merged.total + addedCount, byId.size);
  const truncated =
    list.length < byId.size ||
    Boolean(next.nextCursor) ||
    Boolean(next.truncated);
  return {
    data: list,
    total: knownTotal,
    pageCount: 1,
    servedPage: 1,
    ...(next.nextCursor ? { nextCursor: next.nextCursor } : {}),
    ...(truncated ? { truncated: true } : {}),
  };
}

export function sinceFromCache(cache: LogsCacheMeta | null): Date | undefined {
  const existing = cache?.data.data ?? [];
  if (existing.length === 0) return undefined;
  // Order-independent watermark: the newest timestamp the cache knows,
  // regardless of how the merged list happened to be sorted when stored.
  let latestMs = Number.NEGATIVE_INFINITY;
  for (const log of existing) {
    const ms = new Date(log.timestamp).getTime();
    if (ms > latestMs) latestMs = ms;
  }
  return Number.isFinite(latestMs) ? new Date(latestMs) : undefined;
}
