import { defined } from "@/lib/defined";

import "server-only";

import {
  asc,
  count,
  db,
  desc,
  eq,
  exists,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  notExists,
  notInArray,
  sql,
  type SQL,
} from "@hvelv/db";
import { dataRoom, document, Link, node, View } from "@hvelv/db/schema";
import {
  boundedPage,
  boundedPageCount,
  MAX_PER_PAGE,
} from "@hvelv/shared/api/pagination";

import { viewFlags } from "@/features/analytics/server/queries/shared/viewFlags";
import {
  nextVisitCursor,
  visitKeysetDesc,
  type VisitCursor,
} from "@/features/analytics/server/queries/visits/visitCursor";
import { clampPerPage } from "@/features/analytics/shared/dataroom/reads/analytics.ts";
import { withVisitFilters } from "@/features/content/server";
import { andAll, orAll } from "@/lib/db/sqlPredicates";
import { getViewAgreementAcceptances } from "@/lib/db/viewAgreementAcceptance";
import { tryParseColumnSortParam } from "@/lib/parsers/columnSortParam";

import {
  fetchVisitUploads,
  toVisitUpload,
  type VisitUpload,
} from "./visitUploads";

export type CollectUpload = VisitUpload;
export type CollectVisit = {
  viewId: string;
  viewedAt: Date;
  viewerName: string | null;
  viewerEmail: string | null;
  viewerId: string | null;
  isEmailVerified: boolean;
  isInternal: boolean;
  isAgreementAccepted: boolean;
  linkId: string;
  linkName: string | null;
  uploadCount: number;
  uploads: CollectUpload[];
};
export type CollectOptions = {
  organizationId: string;
  linkId?: string | undefined;
  page?: number | undefined;
  perPage?: number | undefined;
  since?: Date | undefined;
  until?: Date | undefined;
  verifiedOnly?: boolean | undefined;
  viewer?: string | undefined;
  sort?: string | undefined;
  /** Rooms the caller is excluded from (link + collect-destination rooms). */
  excludedDataRoomIds?: string[] | undefined;
  ownOnlyUserId?: string | undefined;
  /** Keyset position (default `viewedAt desc, id desc` order only). */
  cursor?: VisitCursor | undefined;
  /** Deep-offset ceiling for bounded export reads (default PAGE_MAX_OFFSET). */
  offsetCap?: number | undefined;
  /** Skip the count scan on follow pages of a paged export; default true. */
  includeTotal?: boolean | undefined;
};
export type Collect = {
  visits: CollectVisit[];
  total: number;
  pageCount: number;
  servedPage: number;
  cursor?: VisitCursor | undefined;
  hasMore?: boolean | undefined;
};
function buildCollectVisitsOrderBy(sort: string | undefined) {
  const fallback = [desc(View.viewedAt), desc(View.id)];
  const sortItems = tryParseColumnSortParam(sort);
  if (!sortItems || sortItems.length === 0) return fallback;

  const parts: SQL[] = [];
  for (const sortItem of sortItems) {
    const dir = sortItem.desc ? desc : asc;
    if (sortItem.id === "linkName") {
      parts.push(dir(Link.name));
    } else if (sortItem.id === "viewedAt") {
      parts.push(dir(View.viewedAt));
    }
  }
  return parts.length > 0
    ? [...parts, desc(View.viewedAt), desc(View.id)]
    : fallback;
}
export async function getCollectVisits(
  options: CollectOptions,
): Promise<Collect> {
  const {
    organizationId,
    linkId,
    excludedDataRoomIds,
    ownOnlyUserId,
    page: rawPage = 1,
    perPage: rawPp = 10,
    since,
    until,
    verifiedOnly = false,
    viewer,
    sort,
  } = options;
  const perPage = clampPerPage(rawPp, {
    defaultPerPage: 10,
    maxPerPage: MAX_PER_PAGE,
  });
  const window = boundedPage(rawPage, perPage, {
    maxOffset: options.offsetCap,
  });
  const page = window.page;
  const baseConds = [
    eq(View.organizationId, organizationId),
    eq(View.isArchived, false),
    eq(View.viewType, "FILE_REQUEST_VIEW"),
    isNotNull(View.linkId),
    exists(
      db
        .select({ one: sql`1` })
        .from(Link)
        .where(
          andAll(
            eq(Link.id, View.linkId),
            eq(Link.linkType, "FILE_REQUEST_LINK"),
            eq(Link.isArchived, false),
            ...(linkId ? [eq(Link.id, linkId)] : []),
            ...(excludedDataRoomIds?.length
              ? [
                  // NULL-safe: library collect links have no room, and
                  // `NULL NOT IN (...)` is NULL (false) — they must not
                  // vanish for room-excluded actors.
                  orAll(
                    isNull(Link.dataRoomId),
                    notInArray(Link.dataRoomId, excludedDataRoomIds),
                  ),
                  notExists(
                    db
                      .select({ one: sql`1` })
                      .from(node)
                      .where(
                        andAll(
                          eq(node.id, Link.fileRequestDataRoomNodeId),
                          inArray(node.dataRoomId, excludedDataRoomIds),
                        ),
                      ),
                  ),
                ]
              : []),
            ...(ownOnlyUserId
              ? [
                  orAll(
                    exists(
                      db
                        .select({ one: sql`1` })
                        .from(document)
                        .where(
                          andAll(
                            eq(document.id, Link.documentId),
                            eq(document.ownerId, ownOnlyUserId),
                          ),
                        ),
                    ),
                    exists(
                      db
                        .select({ one: sql`1` })
                        .from(dataRoom)
                        .where(
                          andAll(
                            eq(dataRoom.id, Link.dataRoomId),
                            eq(dataRoom.ownerId, ownOnlyUserId),
                          ),
                        ),
                    ),
                    // Library collect links (no document/room): destination
                    // folder owner sees its visits.
                    exists(
                      db
                        .select({ one: sql`1` })
                        .from(node)
                        .where(
                          andAll(
                            eq(node.id, Link.fileRequestNodeId),
                            eq(node.organizationId, organizationId),
                            eq(node.ownerId, ownOnlyUserId),
                          ),
                        ),
                    ),
                  ),
                ]
              : []),
          ),
        ),
    ),
  ];
  if (since) baseConds.push(gte(View.viewedAt, since));
  if (until) baseConds.push(lt(View.viewedAt, until));
  const sortItem = tryParseColumnSortParam(sort)?.[0];
  const needsLinkJoin = sortItem?.id === "linkName";
  // Keyset is only defined for the default descending order; any other
  // requested sort silently falls back to the offset window.
  const keyset =
    options.cursor &&
    !needsLinkJoin &&
    (sortItem === undefined || (sortItem.id === "viewedAt" && sortItem.desc))
      ? options.cursor
      : null;
  // Count scope excludes the keyset predicate (else total shrinks per
  // page); row scope includes it. Mirrors docVisits.
  const filt = withVisitFilters(baseConds, { viewer, verifiedOnly });
  const pageFilt = keyset
    ? withVisitFilters([...baseConds, visitKeysetDesc(keyset)], {
        viewer,
        verifiedOnly,
      })
    : filt;
  const skip = keyset ? 0 : window.offset;
  const take = keyset ? perPage + 1 : perPage;
  const orderBy = buildCollectVisitsOrderBy(sort);
  const includeTotal = options.includeTotal !== false;
  const [totalRow, idRows] = await Promise.all([
    includeTotal
      ? db
          .select({ value: count() })
          .from(View)
          .where(filt)
          .then((rows) => rows[0]?.value ?? 0)
      : Promise.resolve(0),
    needsLinkJoin
      ? db
          .select({ id: View.id })
          .from(View)
          .innerJoin(Link, eq(View.linkId, Link.id))
          .where(pageFilt)
          .orderBy(...orderBy)
          .offset(skip)
          .limit(take)
      : db
          .select({ id: View.id })
          .from(View)
          .where(pageFilt)
          .orderBy(...orderBy)
          .offset(skip)
          .limit(take),
  ]);
  const keysetHasMore = keyset ? idRows.length > perPage : false;
  const servedIdRows = keysetHasMore ? idRows.slice(0, perPage) : idRows;
  const ids = servedIdRows.map((row) => row.id);
  const viewsUnordered =
    ids.length === 0
      ? []
      : await db.query.View.findMany({
          where: { id: { in: ids } },
          columns: {
            id: true,
            viewedAt: true,
            viewerName: true,
            viewerEmail: true,
            viewerId: true,
            verified: true,
            linkId: true,
          },
          with: {
            Viewer: {
              columns: {
                verified: true,
                isInternal: true,
              },
            },
            Link: {
              columns: {
                name: true,
              },
            },
          },
        });
  const viewById = new Map(viewsUnordered.map((row) => [row.id, row]));
  const views = ids.flatMap((id) => {
    const row = viewById.get(id);
    return row ? [row] : [];
  });
  // Without the count the served page is the only known lower bound.
  const total = includeTotal ? Number(totalRow) : servedIdRows.length;
  const agreementAcceptances = await getViewAgreementAcceptances(
    views.map((view) => view.id),
    organizationId,
  );
  const uploadsByView = await fetchVisitUploads(
    organizationId,
    views.map((view) => view.id),
  );
  const visits: CollectVisit[] = views.map((view) => {
    const uploads = (uploadsByView.get(view.id) ?? []).map((row) =>
      toVisitUpload(row, view.viewerEmail),
    );
    return {
      viewId: view.id,
      viewedAt: view.viewedAt,
      viewerName: view.viewerName,
      viewerEmail: view.viewerEmail,
      viewerId: view.viewerId,
      ...viewFlags(view, agreementAcceptances.get(view.id)),
      linkId: defined(view.linkId),
      linkName: view.Link?.name ?? null,
      uploadCount: uploads.length,
      uploads,
    };
  });
  // Emit a cursor in offset mode too (default desc order): cursor-driven
  // exporters start with cursor=undefined and need a nextCursor from the
  // first page or they silently stop at one page.
  const canCursor =
    !needsLinkJoin &&
    (sortItem === undefined || (sortItem.id === "viewedAt" && sortItem.desc));
  const hasMore = keyset
    ? keysetHasMore
    : canCursor && total > skip + servedIdRows.length;
  const cursor = canCursor
    ? nextVisitCursor(
        views.map((view) => ({ viewedAt: view.viewedAt, viewId: view.id })),
        { hasMore },
      )
    : undefined;
  return {
    visits,
    total,
    pageCount: boundedPageCount(Math.ceil(total / perPage), perPage),
    servedPage: page,
    ...(hasMore ? { hasMore: true } : {}),
    ...(cursor ? { cursor } : {}),
  };
}
