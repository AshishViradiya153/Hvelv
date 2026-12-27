import "server-only";

import { boundedPage } from "@hvelv/shared/api/pagination";

import { NOT_MEASURED } from "@/features/analytics";
import type { ContactVisitsListOptions } from "@/features/content/shared/filters/contactVisits.ts";
import { visitsPageMeta } from "@/features/content/shared/misc/visitsPagination.ts";
import { type ViewerContentType } from "@/features/viewer/server";
import { ApiError } from "@/lib/api/errors";
import {
  tryParseColumnSortParam,
  type ColumnSortParam,
} from "@/lib/parsers/columnSortParam";

import {
  contactVisitsCursorScope,
  decodeContactVisitCursor,
  encodeContactVisitCursor,
} from "./contactVisitsCursor";
import {
  attachUploads,
  fetchDurations,
  readAllGroups,
  readGroupPage,
} from "./viewerVisitsQueries";
import {
  documentIds,
  hydrateDurations,
  incompleteFlag,
  mediaDocumentIds,
  toVisits,
  type ViewerVisit,
  type ViewerVisits,
} from "./viewerVisitsShared";

type ViewerVisitsOptions = {
  viewerId: string;
  organizationId: string;
  callerUserId: string;
  callerMemberRole?: string | undefined;
  callerScope?: "ALL" | "SHARED" | undefined;
  since?: Date | undefined;
  until?: Date | undefined;
  includeDurations?: boolean | undefined;
  throwOnError?: boolean | undefined;
  /** Deep-offset ceiling for bounded export reads (default PAGE_MAX_OFFSET). */
  offsetCap?: number | undefined;
  /** Skip the count scan on follow pages of a paged export; default true. */
  includeTotal?: boolean | undefined;
  /** View ids read before flagging duration columns incomplete. */
  maxViewIds?: number | undefined;
  /** Keyset position from a previous page (default order only). */
  cursor?: string | undefined;
} & ContactVisitsListOptions;

export const MAX_DOCS = 200;

export const MAX_VIEW_IDS = 4_000;
/** Duration sort must materialize groups to rank them; cap the materialization
 * and flag the result incomplete instead of loading a viewer's whole history. */
export const MAX_DURATION_GROUPS = 10_000;

export type VisitScope = {
  organizationId: string;
  callerUserId: string;
  callerMemberRole?: string | undefined;
  callerScope?: "ALL" | "SHARED" | undefined;
  viewerId: string;
  since?: Date | undefined;
  until?: Date | undefined;
  contentName?: string | undefined;
};

export type SortParam = ColumnSortParam[number];

export type GroupRow = {
  contentType: ViewerContentType;
  contentId: string;
  contentName: string;
  viewCount: number;
  lastViewedAt: Date;
  downloadedAt: Date | string | null;
  documentType: string | null;
  documentContentType: string | null;
  documentPageCount: number | null;
};

export type RawGroupRow = {
  contentType: string | null;
  contentId: string | null;
  contentName: string | null;
  viewCount: number | string | null;
  lastViewedAt: Date | string | null;
  downloadedAt: Date | string | null;
  documentType: string | null;
  documentContentType: string | null;
  documentPageCount: number | null;
  total?: number | string | null | undefined;
};

export type ContentDurations = {
  page: Map<string, number>;
  media: Map<string, number>;
  pageIncomplete: boolean;
  mediaIncomplete: boolean;
};

function byViewedAtDesc(a: ViewerVisit, b: ViewerVisit): number {
  return (
    b.viewedAt.getTime() - a.viewedAt.getTime() ||
    a.contentId.localeCompare(b.contentId)
  );
}

export async function getViewerVisits(
  params: ViewerVisitsOptions,
): Promise<ViewerVisits> {
  const {
    viewerId,
    organizationId,
    page: requestedPage = 1,
    perPage: requestedPerPage = 10,
    sort,
    since,
    until,
    includeDurations = true,
    throwOnError = false,
  } = params;
  // Bound here too: raw `?page=&perPage=` must never reach LIMIT/OFFSET.
  const window = boundedPage(requestedPage, requestedPerPage, {
    maxOffset: params.offsetCap,
  });
  const page = window.page;
  const perPage = window.perPage;

  try {
    let sortParam: SortParam | null = null;
    if (sort) {
      const parsed = tryParseColumnSortParam(sort);
      if (parsed && parsed.length > 0) sortParam = parsed[0] ?? null;
    }
    const sortByDuration = sortParam?.id === "viewDurationTotal";
    const scope: VisitScope = {
      organizationId,
      callerUserId: params.callerUserId,
      callerMemberRole: params.callerMemberRole,
      callerScope: params.callerScope,
      viewerId,
      since,
      until,
      contentName: params.contentName?.trim() || undefined,
    };
    const includeTotal = params.includeTotal !== false;
    // The grouped visit query only has a keyset for its default order
    // (`viewCount desc, lastViewedAt desc, contentId asc`).
    const keysetEligible =
      !sortParam || (sortParam.id === "viewCount" && sortParam.desc);
    if (params.cursor && !keysetEligible) {
      throw new ApiError({
        code: "bad_request",
        message: "Cursor is only supported for the default sort order",
      });
    }
    const cursorScope = contactVisitsCursorScope({
      organizationId,
      viewerId,
      since,
      until,
      contentName: scope.contentName,
    });
    const cursor = decodeContactVisitCursor(params.cursor, cursorScope);

    if (sortByDuration) {
      const { rows, total, capped } = await readAllGroups(scope);
      const sortedPageMeta = visitsPageMeta(total, perPage);
      if (total === 0) return { visits: [], ...sortedPageMeta };
      // Ranking a capped subset would order the page by an arbitrary slice.
      if (capped) {
        return {
          visits: [],
          ...sortedPageMeta,
          durationsIncomplete: true,
          durationSortTruncated: true,
        };
      }

      const media = mediaDocumentIds(rows);
      const durations = await fetchDurations({
        scope,
        documentIds: documentIds(rows),
        isMedia: (documentId) => media.has(documentId),
        maxViewIds: params.maxViewIds,
      });
      const sortDesc = sortParam?.desc ?? true;
      const pageSlice = hydrateDurations(toVisits(rows), durations, media)
        .toSorted((a, b) => {
          const aUnknown = a.viewDurationTotal === NOT_MEASURED;
          const bUnknown = b.viewDurationTotal === NOT_MEASURED;
          if (aUnknown !== bUnknown) return aUnknown ? 1 : -1;
          const c = sortDesc
            ? b.viewDurationTotal - a.viewDurationTotal
            : a.viewDurationTotal - b.viewDurationTotal;
          return c || byViewedAtDesc(a, b);
        })
        .slice((page - 1) * perPage, (page - 1) * perPage + perPage);

      return {
        visits: await attachUploads({
          visits: pageSlice,
          viewerId,
          organizationId,
          callerUserId: scope.callerUserId,
          since,
          until,
        }),
        ...sortedPageMeta,
        ...incompleteFlag(durations, capped),
      };
    }

    const { rows, total } = await readGroupPage(
      scope,
      page,
      perPage,
      sortParam,
      { cursor, includeTotal },
    );
    // Uncounted pages omit total/pageCount; they never report a page-local one.
    const pageMeta = visitsPageMeta(total, perPage);
    if (rows.length === 0) {
      return { visits: [], ...pageMeta };
    }

    // Offset pages emit a cursor too (only in the default order): a cursor
    // consumer starts with none and would otherwise stop after page 1.
    const hasMore = cursor
      ? rows.length > perPage
      : keysetEligible &&
        (total !== undefined
          ? page * perPage < total
          : rows.length === perPage);
    const pageRows =
      cursor && rows.length > perPage ? rows.slice(0, perPage) : rows;
    const lastRow = pageRows.at(-1);
    const nextCursor =
      hasMore && lastRow
        ? encodeContactVisitCursor(
            {
              viewCount: lastRow.viewCount,
              lastViewedAt: lastRow.lastViewedAt,
              contentId: lastRow.contentId,
            },
            cursorScope,
          )
        : undefined;
    const visits = toVisits(pageRows);
    if (!includeDurations) {
      return {
        visits: await attachUploads({
          visits,
          viewerId,
          organizationId,
          callerUserId: scope.callerUserId,
          since,
          until,
        }),
        ...pageMeta,
        ...(nextCursor ? { nextCursor } : {}),
      };
    }

    const media = mediaDocumentIds(pageRows);
    const durations = await fetchDurations({
      scope,
      documentIds: documentIds(pageRows),
      isMedia: (documentId) => media.has(documentId),
      maxViewIds: params.maxViewIds,
    });
    return {
      visits: await attachUploads({
        visits: hydrateDurations(visits, durations, media),
        viewerId,
        organizationId,
        callerUserId: scope.callerUserId,
        since,
        until,
      }),
      ...pageMeta,
      ...incompleteFlag(durations),
      ...(nextCursor ? { nextCursor } : {}),
    };
  } catch (error) {
    console.error("Error in getViewerVisits:", error);
    // A malformed cursor is a client mistake, never an empty page.
    if (throwOnError || error instanceof ApiError) throw error;
    return { visits: [], total: 0, pageCount: 1 };
  }
}
