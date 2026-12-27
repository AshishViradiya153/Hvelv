import type {
  AuditViewer,
  AuditViewers,
} from "@/features/analytics/shared/audit/auditDto";

import "server-only";

import { db } from "@hvelv/db";
import { boundedPageCount } from "@hvelv/shared/api/pagination";
import {
  clampListPage,
  clampListPerPage,
  normalizeOptionSearch,
  OPTION_SEARCH_LIMIT,
} from "@hvelv/shared/lib/listParams";

import {
  parseViewerRow,
  type ViewerRow,
} from "@/features/analytics/server/queries/audit-logs/parseViewerRow";
import { collectExportPages } from "@/features/analytics/server/queries/shared/exportPages";
import { viewFlags } from "@/features/analytics/server/queries/shared/viewFlags";
import { runPipe } from "@/features/analytics/server/utils/analyticsHelpers";
import {
  ANALYTICS_DEFAULT_PER_PAGE,
  ANALYTICS_MAX_PER_PAGE,
} from "@/features/analytics/shared/dataroom/params/limits.ts";
import {
  ANALYTICS_PAGE_OPTIONS,
  analyticsMaxPage,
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
  dataroomViewersCountPipe,
  dataroomViewersPipe,
  dataroomViewerTargetPipe,
} from "@/lib/tinybird/pipes";
import { formatDateForTinybird } from "@/lib/utils/text/format";

export type {
  AuditViewer,
  AuditViewers,
} from "@/features/analytics/shared/audit/auditDto";

export interface AuditViewersOptions {
  dataroomId: string;
  organizationId: string;
  groupId?: string | undefined;
  linkId?: string | undefined;
  page?: number | undefined;
  perPage?: number | undefined;
  startDate?: Date | undefined;
  endDate?: Date | undefined;
  verifiedOnly?: boolean | undefined;
  viewers?: string[] | undefined;
  targets?: string[] | undefined;
  cursor?: string | undefined;
  /** Skip the count scan (cursor/export consumers); default true. */
  includeTotal?: boolean | undefined;
}

type BaseViewer = Omit<AuditViewer, "isEmailVerified" | "isAgreementAccepted">;

function toBaseViewer(parsed: ViewerRow): BaseViewer {
  return {
    viewId: parsed.viewId,
    viewerId: null,
    viewerName: parsed.viewerName,
    viewerEmail: parsed.viewerEmail,
    visitedAt: parsed.visitedAt,
    isInternal: parsed.isInternal,
    action: parsed.action,
    targetName: parsed.targetName,
    targetType: parsed.targetType,
    targetId: parsed.targetId,
  };
}

const _getAuditViewers = async ({
  dataroomId,
  organizationId,
  groupId,
  linkId,
  page = 1,
  perPage: requestedPerPage = 10,
  startDate,
  endDate,
  verifiedOnly,
  viewers: viewerFilter,
  targets: targetFilter,
  cursor,
  includeTotal,
}: AuditViewersOptions): Promise<AuditViewers> => {
  const perPage = clampListPerPage(requestedPerPage, {
    defaultPerPage: ANALYTICS_DEFAULT_PER_PAGE,
    maxPerPage: ANALYTICS_MAX_PER_PAGE,
  });
  // Same deal as the logs path: cap the served page so the claim and the data agree.
  const pg = Math.min(clampListPage(page), analyticsMaxPage(perPage));

  const tinybirdStart = startDate
    ? formatDateForTinybird(startDate)
    : undefined;
  const tinybirdEnd = endDate ? formatDateForTinybird(endDate) : undefined;

  const pipeScope = {
    organizationId,
    dataroomId,
    ...(tinybirdStart && { start: tinybirdStart }),
    ...(tinybirdEnd && { end: tinybirdEnd }),
    ...(groupId && { groupId }),
    ...(linkId && { linkId }),
    ...(verifiedOnly && { verifiedOnly: true }),
  };

  const sessions = {
    ...pipeScope,
    ...(viewerFilter?.length && { viewers: JSON.stringify(viewerFilter) }),
    ...(targetFilter?.length && { targets: JSON.stringify(targetFilter) }),
  };
  const cursorScope = buildCursorScope("audit-viewers", sessions);
  const rowCursor = decodeDateCursorStrict(cursor, cursorScope);
  const [viewerRows, countRows] = await Promise.all([
    runPipe(
      "dataroomViewers",
      dataroomViewersPipe({
        ...sessions,
        ...tinybirdListPaging({
          perPage,
          page: pg,
          cursor: rowCursor,
          offset: listOffset,
        }),
      }),
    ),
    includeTotal !== false
      ? runPipe("dataroomViewersCount", dataroomViewersCountPipe(sessions))
      : Promise.resolve({ data: [] as { total: number }[] }),
  ]);
  const { items: pageRows, hasMore } = slicePage(viewerRows.data, perPage);
  const resolvedViewers = pageRows.flatMap((log) => {
    const parsed = parseViewerRow(log);
    return parsed ? [toBaseViewer(parsed)] : [];
  });
  const lastRow = pageRows.at(-1);
  const nextCursor = nextCursorFromRow(
    lastRow
      ? { sortTime: lastRow.visitedAt, rowId: lastRow.viewId }
      : undefined,
    hasMore,
    cursorScope,
  );
  const total = countRows.data[0]?.total ?? pageRows.length + (hasMore ? 1 : 0);
  const pageCount = boundedPageCount(
    Math.ceil(total / perPage),
    perPage,
    ANALYTICS_PAGE_OPTIONS,
  );

  const pageViewIds = resolvedViewers.map(
    (resolvedViewer) => resolvedViewer.viewId,
  );
  const viewVerificationMap = new Map<string, boolean>();
  const viewAgreementMap = new Map<string, boolean>();
  const viewInternalMap = new Map<string, boolean>();
  const viewViewerIdMap = new Map<string, string | null>();

  if (pageViewIds.length > 0) {
    const views = await db.query.View.findMany({
      where: {
        id: { in: pageViewIds },
        organizationId,
        dataRoomId: dataroomId,
      },
      columns: {
        id: true,
        verified: true,
        viewerId: true,
      },
      with: {
        Viewer: {
          columns: {
            verified: true,
            isInternal: true,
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
      viewInternalMap.set(view.id, flags.isInternal);
      viewViewerIdMap.set(view.id, view.viewerId);
    }
  }

  const data: AuditViewer[] = resolvedViewers.map((viewer) => ({
    ...viewer,
    viewerId: viewViewerIdMap.get(viewer.viewId) ?? viewer.viewerId,
    isInternal: viewInternalMap.get(viewer.viewId) ?? viewer.isInternal,
    isEmailVerified: viewVerificationMap.get(viewer.viewId) || false,
    isAgreementAccepted: viewAgreementMap.get(viewer.viewId) || false,
  }));

  return {
    data,
    total,
    pageCount,
    servedPage: pg,
    ...(nextCursor ? { nextCursor } : {}),
  };
};

/** Call only behind a room gate; membership is not re-checked here. */
export async function queryAuditViewers(
  params: AuditViewersOptions,
): Promise<AuditViewers> {
  return _getAuditViewers(params);
}

const EXPORT_PAGE = 100;

/** All matching viewers for an export, paged on the keyset cursor. */
export async function exportAuditViewers(
  params: Omit<AuditViewersOptions, "page" | "perPage" | "cursor">,
  maxRows: number,
): Promise<{ data: AuditViewer[]; total: number; truncated: boolean }> {
  // A negative or zero cap would silently drop rows; fall back to the shared ceiling.
  const maxSafe = maxRows > 0 ? maxRows : EXPORT_MAX_ROWS;
  const result = await collectExportPages<AuditViewer>({
    perPage: EXPORT_PAGE,
    maxRows: maxSafe,
    fetchPage: async (cursor, page) => {
      const viewersPage = await _getAuditViewers({
        ...params,
        perPage: page.perPage,
        // Count once (first page); follow pages are cursor-only.
        ...(cursor ? { cursor, includeTotal: false } : {}),
      });
      return {
        items: viewersPage.data,
        total: viewersPage.total,
        nextCursor: viewersPage.nextCursor,
      };
    },
  });
  return {
    data: result.items,
    total: result.total,
    truncated: result.truncated,
  };
}

/** Target labels matching `search`, never narrowed by selected targets. Call behind a room gate. */
export async function queryAuditTargetOptions(
  params: Omit<
    AuditViewersOptions,
    "page" | "perPage" | "cursor" | "viewers" | "targets"
  > & {
    search?: string | undefined;
    include?: string[] | undefined;
  },
): Promise<{ options: { value: string; label: string }[] }> {
  const search = normalizeOptionSearch(params.search);
  const rows = await runPipe(
    "dataroomViewersTargetFilterOptions",
    dataroomViewerTargetPipe({
      organizationId: params.organizationId,
      dataroomId: params.dataroomId,
      ...(params.startDate && {
        start: formatDateForTinybird(params.startDate),
      }),
      ...(params.endDate && { end: formatDateForTinybird(params.endDate) }),
      ...(params.groupId && { groupId: params.groupId }),
      ...(params.linkId && { linkId: params.linkId }),
      ...(params.verifiedOnly && { verifiedOnly: true }),
      ...(search && { search }),
      ...(params.include?.length
        ? { include: JSON.stringify(params.include) }
        : {}),
      limit: OPTION_SEARCH_LIMIT,
    }),
  );
  const seen = new Set<string>();
  return {
    options: rows.data.flatMap((row) => {
      if (seen.has(row.targetLabel)) return [];
      seen.add(row.targetLabel);
      return [{ value: row.targetLabel, label: row.targetLabel }];
    }),
  };
}
