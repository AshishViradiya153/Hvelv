import "server-only";

import { db } from "@hvelv/db";
import { boundedPageCount } from "@hvelv/shared/api/pagination";
import { clampListPage } from "@hvelv/shared/lib/listParams";

import { collectExportPages } from "@/features/analytics/server/queries/shared/exportPages";
import { viewFlags } from "@/features/analytics/server/queries/shared/viewFlags";
import {
  runPipe,
  safeJsonParse,
} from "@/features/analytics/server/utils/analyticsHelpers";
import type {
  AuditLogEntry,
  AuditLogs,
} from "@/features/analytics/shared/audit/auditDto";
import {
  AUDIT_TARGET_TYPES,
  type AuditAction,
  type AuditTargetType,
} from "@/features/analytics/shared/audit/auditLogTypes.ts";
import {
  ANALYTICS_PAGE_OPTIONS,
  analyticsMaxPage,
  clampPerPage,
  listOffset,
} from "@/features/analytics/shared/dataroom/reads/analytics.ts";
import { EXPORT_MAX_ROWS } from "@/features/content";
import {
  buildCursorScope,
  decodeDateCursorStrict,
  nextCursorFromRow,
  slicePage,
  tinybirdListPaging,
} from "@/lib/api/scopedCursor";
import { getViewAgreementAcceptances } from "@/lib/db/viewAgreementAcceptance";
import {
  dataroomAuditLogCountPipe,
  dataroomAuditLogPipe,
  dataroomTaskAuditLogCountPipe,
  dataroomTaskAuditLogPipe,
} from "@/lib/tinybird/pipes";
import { isJsonObject, type JsonValue } from "@/lib/types/jsonValue";
import {
  formatDateForTinybird,
  toTinybirdDateTime,
} from "@/lib/utils/text/format";

export type {
  AuditLogEntry,
  AuditLogs,
} from "@/features/analytics/shared/audit/auditDto";

export interface AuditLogsOptions {
  dataroomId: string;
  organizationId: string;
  groupId?: string | undefined;
  action?: AuditAction | undefined;
  page?: number | undefined;
  perPage?: number | undefined;
  actorType?: "VIEWER" | "all" | undefined;
  viewId?: string | undefined;
  startDate?: Date | undefined;
  endDate?: Date | undefined;
  sinceDate?: Date | undefined;
  verifiedOnly?: boolean | undefined;
  cursor?: string | undefined;
  actors?: string[] | undefined;
  actions?: string[] | undefined;
  /** Target ids: rows whose targets include any of these ids. */
  targets?: string[] | undefined;
  /** One task's whole history: target ids plus task ids in metadata. */
  taskId?: string | undefined;
  /** Skip the count scan (cursor-only consumers); default true. */
  includeTotal?: boolean | undefined;
}

const _getAuditLogs = async ({
  dataroomId,
  organizationId,
  groupId,
  action,
  page = 1,
  perPage = 10,
  actorType = "all",
  viewId,
  startDate,
  endDate,
  sinceDate,
  verifiedOnly = false,
  cursor,
  actors,
  actions,
  targets,
  taskId,
  includeTotal,
}: AuditLogsOptions): Promise<AuditLogs> => {
  const pipe = dataroomAuditLogPipe;
  const countPipe = dataroomAuditLogCountPipe;

  const safePerPage = clampPerPage(perPage);
  // Cap the served page so a hand-typed page cannot claim a row window it never saw.
  const currentPage = Math.min(
    clampListPage(page),
    analyticsMaxPage(safePerPage),
  );

  const tinybirdStart = startDate
    ? formatDateForTinybird(startDate)
    : undefined;
  const tinybirdEnd = endDate ? formatDateForTinybird(endDate) : undefined;
  const tinybirdSince = sinceDate
    ? formatDateForTinybird(sinceDate)
    : undefined;

  const incremental = Boolean(sinceDate);

  const commonParams = {
    organizationId,
    dataroomId,
    ...(groupId && { groupId }),
    ...(viewId && { viewId }),
    ...(actorType !== "all" && { actorType }),
    ...(action && { action }),
    ...(tinybirdStart && { start: tinybirdStart }),
    ...(tinybirdEnd && { end: tinybirdEnd }),
    ...(tinybirdSince && { since: tinybirdSince }),
    ...(verifiedOnly && { verifiedOnly: true }),
    ...(actors?.length && { actors: JSON.stringify(actors) }),
    ...(actions?.length && { actions: JSON.stringify(actions) }),
    ...(targets?.length && { targets: JSON.stringify(targets) }),
  };

  const taskCommonParams = taskId ? { ...commonParams, taskId } : null;

  const canUseKeyset = !incremental;
  const cursorScope = buildCursorScope(
    "audit-logs",
    taskCommonParams ?? commonParams,
  );
  const rowCursor = decodeDateCursorStrict(cursor, cursorScope);
  const paging = canUseKeyset
    ? tinybirdListPaging({
        perPage: safePerPage,
        page: currentPage,
        cursor: rowCursor,
        offset: listOffset,
      })
    : {
        limit: safePerPage + 1,
        ...(rowCursor
          ? {
              cursorTime: toTinybirdDateTime(rowCursor.sortTime),
              cursorId: rowCursor.rowId,
            }
          : {}),
      };

  const [logs, countResult] = await Promise.all([
    taskCommonParams
      ? runPipe(
          "dataroomTaskAuditLog",
          dataroomTaskAuditLogPipe({
            ...taskCommonParams,
            ...paging,
          }),
        )
      : runPipe("dataroomAuditLog", pipe({ ...commonParams, ...paging })),
    canUseKeyset && includeTotal !== false
      ? taskCommonParams
        ? runPipe(
            "dataroomTaskAuditLogCount",
            dataroomTaskAuditLogCountPipe(taskCommonParams),
          )
        : runPipe("dataroomAuditLogCount", countPipe(commonParams))
      : Promise.resolve({ data: [] }),
  ]);

  // One response is one page in both modes; the cursor carries the rest.
  const rawRows = slicePage(logs.data, safePerPage);
  const hasMore = rawRows.hasMore;
  const pageRows = rawRows.items;
  const lastTbRow = pageRows.at(-1);
  const nextCursor = nextCursorFromRow(
    lastTbRow
      ? { sortTime: lastTbRow.timestamp, rowId: lastTbRow.id }
      : undefined,
    hasMore,
    cursorScope,
  );

  // Fallback: count unknown — report the rows on this page and let the
  // cursor continue; extrapolating a multi-page total from one page is wrong.
  const logTotal =
    countResult.data[0]?.total ?? pageRows.length + (hasMore ? 1 : 0);

  const normalizeTargets = (
    raw: JsonValue | null,
  ): AuditLogEntry["targets"] => {
    if (!Array.isArray(raw)) return null;
    const valid: NonNullable<AuditLogEntry["targets"]> = [];
    for (const t of raw) {
      if (!isJsonObject(t)) continue;
      if (
        typeof t["type"] !== "string" ||
        !(AUDIT_TARGET_TYPES as readonly string[]).includes(t["type"]) ||
        typeof t["id"] !== "string"
      )
        continue;
      const meta = t["metadata"];
      const metadata =
        meta !== undefined && isJsonObject(meta) ? meta : undefined;
      valid.push({ type: t["type"] as AuditTargetType, id: t["id"], metadata });
    }
    return valid.length > 0 ? valid : null;
  };

  const parsedAuditLogs: AuditLogEntry[] = pageRows.map(
    (log): AuditLogEntry => {
      const rawTargets = safeJsonParse(log.targets);
      const rawMetadata = safeJsonParse(log.metadata);
      const targets = normalizeTargets(rawTargets);
      const metadata: AuditLogEntry["metadata"] =
        rawMetadata !== null && isJsonObject(rawMetadata) ? rawMetadata : null;

      let viewIdValue: string | null = null;
      if (log.viewId && log.viewId.length > 0) {
        viewIdValue = log.viewId;
      } else if (
        metadata &&
        "viewId" in metadata &&
        typeof metadata["viewId"] === "string"
      ) {
        viewIdValue = metadata["viewId"];
      }

      return {
        id: log.id,
        timestamp: log.timestamp,
        action: log.action,
        dataroomId: log.dataroomId || undefined,
        actorId: log.actorId,
        actorType: log.actorType,
        actorName: log.actorName,
        targets,
        metadata,
        viewId: viewIdValue,
        isEmailVerified: false,
        isAgreementAccepted: false,
      };
    },
  );

  const total = incremental ? parsedAuditLogs.length : logTotal;

  const viewIdsSet = new Set<string>();
  for (const log of parsedAuditLogs) {
    if (log.viewId) {
      viewIdsSet.add(log.viewId);
    }
  }
  const viewIds = Array.from(viewIdsSet);

  const dataroomIdSet = new Set<string>();
  for (const log of parsedAuditLogs) {
    if (log.dataroomId) dataroomIdSet.add(log.dataroomId);
  }
  const dataroomIds = Array.from(dataroomIdSet);
  const dataroomNameMap = new Map<string, string>();
  if (dataroomIds.length > 0) {
    const dataRooms = await db.query.dataRoom.findMany({
      where: { id: { in: dataroomIds }, organizationId },
      columns: { id: true, name: true },
    });
    for (const dataRoom of dataRooms)
      dataroomNameMap.set(dataRoom.id, dataRoom.name);
  }

  const viewVerificationMap = new Map<string, boolean>();
  const viewAgreementMap = new Map<string, boolean>();
  if (viewIds.length > 0) {
    const views = await db.query.View.findMany({
      where: { id: { in: viewIds }, organizationId },
      columns: {
        id: true,
        verified: true,
      },
      with: {
        Viewer: {
          columns: {
            verified: true,
          },
        },
      },
    });

    const agreementAcceptances = await getViewAgreementAcceptances(
      views.map((view) => view.id),
      organizationId,
    );
    for (const view of views) {
      const flags = viewFlags(view, agreementAcceptances.get(view.id));
      viewVerificationMap.set(view.id, flags.isEmailVerified);
      viewAgreementMap.set(view.id, flags.isAgreementAccepted);
    }
  }

  const data: AuditLogEntry[] = parsedAuditLogs.map((log): AuditLogEntry => {
    const isEmailVerified = log.viewId
      ? viewVerificationMap.get(log.viewId) || log.isEmailVerified || false
      : log.isEmailVerified || false;
    const isAgreementAccepted = log.viewId
      ? viewAgreementMap.get(log.viewId) || log.isAgreementAccepted || false
      : log.isAgreementAccepted || false;

    const dataroomName = log.dataroomId
      ? dataroomNameMap.get(log.dataroomId)
      : undefined;

    return {
      ...log,
      isEmailVerified,
      isAgreementAccepted,
      metadata:
        dataroomName && log.metadata
          ? { ...log.metadata, dataroomName }
          : log.metadata,
    };
  });

  const pageCount = incremental
    ? 1
    : boundedPageCount(
        Math.ceil(total / safePerPage),
        safePerPage,
        ANALYTICS_PAGE_OPTIONS,
      );

  return {
    data,
    total,
    pageCount,
    servedPage: currentPage,
    ...(nextCursor ? { nextCursor } : {}),
    ...(incremental && hasMore ? { truncated: true } : {}),
  };
};

/** Call only behind a room gate; membership is not re-checked here. */
export async function queryAuditLogs(
  params: AuditLogsOptions,
): Promise<AuditLogs> {
  return _getAuditLogs(params);
}

const EXPORT_PAGE = 500;

/** All matching entries for an export, paged on the keyset cursor. */
export async function exportAuditLogs(
  params: Omit<AuditLogsOptions, "page" | "perPage" | "cursor" | "sinceDate">,
  maxRows: number,
): Promise<{ data: AuditLogEntry[]; total: number; truncated: boolean }> {
  // A negative or zero cap would silently drop rows; fall back to the shared ceiling.
  const maxSafe = maxRows > 0 ? maxRows : EXPORT_MAX_ROWS;
  const result = await collectExportPages<AuditLogEntry>({
    perPage: EXPORT_PAGE,
    maxRows: maxSafe,
    fetchPage: async (cursor, page) => {
      const logsPage = await _getAuditLogs({
        ...params,
        perPage: page.perPage,
        // Count once (first page); follow pages are cursor-only.
        ...(cursor ? { cursor, includeTotal: false } : {}),
      });
      return {
        items: logsPage.data,
        total: logsPage.total,
        nextCursor: logsPage.nextCursor,
      };
    },
  });
  return {
    data: result.items,
    total: result.total,
    truncated: result.truncated,
  };
}
