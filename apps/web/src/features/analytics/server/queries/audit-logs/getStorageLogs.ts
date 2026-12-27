/* @license Enterprise */

import "server-only";

import { z } from "zod";

import { boundedPage } from "@hvelv/shared/api/pagination";
import { clampListPerPage } from "@hvelv/shared/lib/listParams";

import {
  runPipe,
  safeJsonParse,
} from "@/features/analytics/server/utils/analyticsHelpers";
import {
  isStorageAction,
  type StorageAction,
} from "@/features/analytics/shared/audit/auditLogTypes.ts";
import { getStorageAuditLogs } from "@/lib/tinybird/pipes";
import { isJsonObject } from "@/lib/types/jsonValue";
import { formatDateForTinybird } from "@/lib/utils/text/format";

const metaSchema = z.object({
  bucket: z.string().optional(),
  region: z.string().optional(),
  keyPrefix: z.string().optional(),
  accessKeyIdLast4: z.string().optional(),
});

export type StorageLogRow = {
  id: string;
  timestamp: string;
  action: StorageAction;
  actorName: string;
  bucket: string | null;
  region: string | null;
  keyPrefix: string | null;
  accessKeyIdLast4: string | null;
};

export async function getStorageLogs(args: {
  organizationId: string;
  page?: number | undefined;
  pageSize?: number | undefined;
  startDate?: Date | undefined;
  endDate?: Date | undefined;
}): Promise<{ logs: StorageLogRow[]; hasMore: boolean }> {
  const pageSize = clampListPerPage(args.pageSize, {
    defaultPerPage: 10,
    maxPerPage: 50,
  });
  // The endpoint has no cursor; keep the page within the same offset wall
  // every other list uses, so deep admin paging can't walk storage logs.
  const window = boundedPage(args.page ?? 1, pageSize);
  const limit = pageSize + 1;
  const offset = window.offset;

  const tinybirdStart = args.startDate
    ? formatDateForTinybird(args.startDate)
    : undefined;
  const tinybirdEnd = args.endDate
    ? formatDateForTinybird(args.endDate)
    : undefined;

  const rows = await runPipe(
    "storage_audit_logs",
    getStorageAuditLogs({
      organizationId: args.organizationId,
      ...(tinybirdStart && { start: tinybirdStart }),
      ...(tinybirdEnd && { end: tinybirdEnd }),
      limit,
      offset,
    }),
  );

  const raw = rows.data;
  const hasMore = raw.length > pageSize;
  const pageRows = hasMore ? raw.slice(0, pageSize) : raw;

  const logs: StorageLogRow[] = [];

  for (const row of pageRows) {
    if (!isStorageAction(row.action)) continue;

    const metaRaw = safeJsonParse(row.metadata);
    const parsed =
      metaRaw !== null && isJsonObject(metaRaw)
        ? metaSchema.safeParse(metaRaw)
        : null;
    const meta = parsed?.success ? parsed.data : null;

    logs.push({
      id: row.id,
      timestamp: row.timestamp,
      action: row.action,
      actorName: row.actorName || "-",
      bucket: meta?.bucket ?? null,
      region: meta?.region ?? null,
      keyPrefix: meta?.keyPrefix ?? null,
      accessKeyIdLast4: meta?.accessKeyIdLast4 ?? null,
    });
  }

  return { logs, hasMore };
}
