import "server-only";

import {
  and,
  db,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  ne,
  sql,
  type SQL,
} from "@hvelv/db";
import {
  dataRoom,
  document,
  Link,
  node,
  View as ViewTable,
} from "@hvelv/db/schema";

import {
  folderPathsForDocuments,
  toVisitUpload,
  withUploadPlacement,
  type CollectUpload,
} from "@/features/analytics/server";
import { contentKey, visitKeySql } from "@/features/viewer/server";
import {
  documentMemberAccessSql,
  personalOnlyDocumentIds,
  personalOnlySql,
} from "@/lib/api/documentOwnership";
import { fetchByViewIds } from "@/lib/tinybird/chunkedViewIds";
import { getPageDurations, getVideoDurations } from "@/lib/tinybird/pipes";
import { formatDateForTinybird } from "@/lib/utils/text/format";

import type { ContactVisitCursor } from "./contactVisitsCursor";
import {
  MAX_DOCS,
  MAX_DURATION_GROUPS,
  MAX_VIEW_IDS,
  type ContentDurations,
  type GroupRow,
  type RawGroupRow,
  type SortParam,
  type VisitScope,
} from "./shared";
import { toGroupRows, type ViewerVisit } from "./viewerVisitsShared";

export async function attachUploads(params: {
  visits: ViewerVisit[];
  viewerId: string;
  organizationId: string;
  callerUserId: string;
  since?: Date | undefined;
  until?: Date | undefined;
}): Promise<ViewerVisit[]> {
  const { visits, viewerId, organizationId, callerUserId, since, until } =
    params;
  const createdAt = {
    ...(since ? { gte: since } : {}),
    ...(until ? { lt: until } : {}),
  };
  const hasCreatedRange = since !== undefined || until !== undefined;
  const createdInRange = [
    ...(since ? [gte(document.createdAt, since)] : []),
    ...(until ? [lt(document.createdAt, until)] : []),
  ];
  const collectIds = visits.flatMap((visit) =>
    visit.contentType === "collect" ? [visit.contentId] : [],
  );
  const roomIds = visits.flatMap((visit) =>
    visit.contentType === "dataroom" ? [visit.contentId] : [],
  );
  if (collectIds.length === 0 && roomIds.length === 0) {
    return visits;
  }

  const [viewer, collectDocs, roomRows] = await Promise.all([
    db.query.Viewer.findFirst({
      columns: { email: true },
      where: { id: viewerId, organizationId },
    }),
    collectIds.length > 0
      ? db.query.document.findMany({
          columns: {
            id: true,
            name: true,
            type: true,
            contentType: true,
            createdAt: true,
            sourceLinkId: true,
            ownerId: true,
          },
          where: {
            organizationId,
            uploadedByViewerId: viewerId,
            sourceLinkId: { in: collectIds },
            status: "active",
            isArchived: false,
            isAgreement: false,
            ...(hasCreatedRange ? { createdAt } : {}),
          },
        })
      : Promise.resolve([]),
    roomIds.length > 0
      ? db
          .select({
            id: document.id,
            name: document.name,
            type: document.type,
            contentType: document.contentType,
            createdAt: document.createdAt,
            dataRoomId: node.dataRoomId,
          })
          .from(document)
          .innerJoin(node, eq(node.documentId, document.id))
          .where(
            and(
              eq(document.organizationId, organizationId),
              eq(document.uploadedByViewerId, viewerId),
              eq(document.status, "active"),
              eq(document.isArchived, false),
              eq(document.isAgreement, false),
              isNull(document.sourceLinkId),
              eq(node.spaceType, "DATAROOM"),
              eq(node.nodeType, "DOCUMENT"),
              eq(node.status, "active"),
              inArray(node.dataRoomId, roomIds),
              ...createdInRange,
            ),
          )
      : Promise.resolve([]),
  ]);
  const email = viewer?.email ?? null;
  const personalOnly = await personalOnlyDocumentIds(
    db,
    collectDocs.map((row) => row.id),
    organizationId,
  );
  const visibleCollectDocs = collectDocs.filter(
    (row) => !personalOnly.has(row.id) || row.ownerId === callerUserId,
  );
  const paths = await folderPathsForDocuments(organizationId, [
    ...visibleCollectDocs.map((row) => row.id),
    ...roomRows.map((row) => row.id),
  ]);

  const byKey = new Map<string, CollectUpload[]>();
  const add = (key: string, upload: CollectUpload) => {
    const list = byKey.get(key);
    if (list) list.push(upload);
    else byKey.set(key, [upload]);
  };

  for (const row of visibleCollectDocs) {
    if (!row.sourceLinkId) continue;
    add(
      contentKey("collect", row.sourceLinkId),
      toVisitUpload(withUploadPlacement(row, paths), email),
    );
  }
  for (const row of roomRows) {
    if (!row.dataRoomId) continue;
    add(
      contentKey("dataroom", row.dataRoomId),
      toVisitUpload(withUploadPlacement(row, paths), email),
    );
  }
  for (const list of byKey.values()) {
    list.sort((a, b) => a.uploadedAt.getTime() - b.uploadedAt.getTime());
  }

  return visits.map((visit) => {
    if (visit.contentType !== "collect" && visit.contentType !== "dataroom") {
      return visit;
    }
    const uploads =
      byKey.get(contentKey(visit.contentType, visit.contentId)) ?? [];
    return { ...visit, uploadCount: uploads.length, uploads };
  });
}

/** Groups views by content in Postgres and filters there; no LIMIT — callers add it. */
function visitGroupsCte(scope: VisitScope): SQL {
  const { organizationId, callerUserId, viewerId, since, until, contentName } =
    scope;
  const { callerScope } = scope;
  const restrictScope = Boolean(callerUserId) && callerScope !== "ALL";
  const key = visitKeySql(sql`v`);
  return sql`
    WITH grouped AS (
      SELECT
        ${key.type} AS "contentType",
        ${key.id} AS "contentId",
        count(*)::int AS "viewCount",
        max(v."viewedAt") AS "lastViewedAt",
        max(v."downloadedAt") AS "downloadedAt"
      FROM ${ViewTable} v
      WHERE v."organizationId" = ${organizationId}
        AND v."viewerId" = ${viewerId}
        AND v."isArchived" = false
        ${since ? sql`AND v."viewedAt" >= ${since}` : sql.empty()}
        ${until ? sql`AND v."viewedAt" < ${until}` : sql.empty()}
        AND ${key.present}
      GROUP BY 1, 2
    ),
    named AS (
      SELECT
        g."contentType",
        g."contentId",
        g."viewCount",
        g."lastViewedAt",
        g."downloadedAt",
        CASE g."contentType"
          WHEN 'document' THEN d.name
          WHEN 'dataroom' THEN r.name
          ELSE COALESCE(NULLIF(btrim(l.name), ''), 'Collect link')
        END AS "contentName",
        d.type AS "documentType",
        d."contentType" AS "documentContentType",
        d."pageCount" AS "documentPageCount",
        d."ownerId" AS "documentOwnerId",
        r."ownerId" AS "roomOwnerId",
        CASE g."contentType"
          WHEN 'document' THEN d.id
          WHEN 'dataroom' THEN r.id
          ELSE l.id
        END AS "resolvedId"
      FROM grouped g
      LEFT JOIN ${document} d
        ON g."contentType" = 'document'
        AND d.id = g."contentId"
        AND d."organizationId" = ${organizationId}
      LEFT JOIN ${dataRoom} r
        ON g."contentType" = 'dataroom'
        AND r.id = g."contentId"
        AND r."organizationId" = ${organizationId}
      LEFT JOIN ${Link} l
        ON g."contentType" = 'collect'
        AND l.id = g."contentId"
        AND l."organizationId" = ${organizationId}
    ),
    filtered AS (
      SELECT
        "contentType",
        "contentId",
        "contentName",
        "viewCount",
        "lastViewedAt",
        "downloadedAt",
        "documentType",
        "documentContentType",
        "documentPageCount",
        "documentOwnerId",
        "roomOwnerId"
      FROM named
      WHERE ("contentType" = 'collect' OR "resolvedId" IS NOT NULL)
        ${
          callerUserId
            ? sql`AND NOT ${personalOnlySql(organizationId, callerUserId, sql`"resolvedId"`)}`
            : sql.empty()
        }
        ${
          restrictScope
            ? sql`AND (
                "contentType" <> 'document'
                OR EXISTS (
                  SELECT 1 FROM "document"
                  WHERE "document"."id" = "resolvedId"
                    AND ${documentMemberAccessSql(callerUserId, organizationId)}
                )
              )`
            : sql.empty()
        }
        ${
          restrictScope
            ? sql`AND (
                "contentType" <> 'dataroom'
                OR NOT EXISTS (
                  SELECT 1 FROM "dataRoomExcludedMember" e
                  WHERE e."dataRoomId" = "resolvedId"
                    AND e."userId" = ${callerUserId}
                )
              )`
            : sql.empty()
        }
        ${contentName ? sql`AND strpos(lower("contentName"), lower(${contentName})) > 0` : sql.empty()}
    )
  `;
}

function orderSql(sortParam: SortParam | null): SQL {
  const direction = (desc: boolean) => (desc ? sql`DESC` : sql`ASC`);
  if (!sortParam) {
    return sql`"viewCount" DESC, "lastViewedAt" DESC, "contentId" ASC`;
  }
  switch (sortParam.id) {
    case "contentName":
      return sql`lower("contentName") ${direction(sortParam.desc)}, "lastViewedAt" DESC, "contentId" ASC`;
    case "viewedAt":
      return sql`"lastViewedAt" ${direction(sortParam.desc)}, "contentId" ASC`;
    case "downloadedAt":
      return sql`"downloadedAt" ${direction(sortParam.desc)} NULLS LAST, "lastViewedAt" DESC, "contentId" ASC`;
    case "viewCount":
      return sql`"viewCount" ${direction(sortParam.desc)}, "lastViewedAt" DESC, "contentId" ASC`;
    default:
      return sql`"lastViewedAt" DESC, "contentId" ASC`;
  }
}

/** Rows after the cursor in the contact-visits default order. */
function contactVisitKeysetSql(cursor: ContactVisitCursor): SQL {
  return sql`(
    "viewCount" < ${cursor.viewCount}
    OR (
      "viewCount" = ${cursor.viewCount}
      AND (
        "lastViewedAt" < ${cursor.lastViewedAt}
        OR (
          "lastViewedAt" = ${cursor.lastViewedAt}
          AND "contentId" > ${cursor.contentId}
        )
      )
    )
  )`;
}

export async function readGroupPage(
  scope: VisitScope,
  page: number,
  perPage: number,
  sortParam: SortParam | null,
  options?: {
    cursor?: ContactVisitCursor | undefined;
    includeTotal?: boolean | undefined;
  },
): Promise<{ rows: GroupRow[]; total: number | undefined }> {
  const cursor = options?.cursor;
  const includeTotal = options?.includeTotal !== false;
  const skip = cursor ? 0 : (page - 1) * perPage;
  // One extra row proves there is a next page without a count.
  const take = cursor ? perPage + 1 : perPage;
  const window = sql`
    SELECT * FROM filtered
    ${cursor ? sql`WHERE ${contactVisitKeysetSql(cursor)}` : sql.empty()}
    ORDER BY ${orderSql(sortParam)}
    LIMIT ${take} OFFSET ${skip}
  `;
  const result = await db.execute<RawGroupRow>(
    includeTotal
      ? sql`
          ${visitGroupsCte(scope)}
          SELECT f.*, t.total
          FROM (SELECT count(*)::int AS total FROM filtered) t
          LEFT JOIN LATERAL (${window}) f ON true
        `
      : sql`
          ${visitGroupsCte(scope)}
          SELECT f.* FROM (${window}) f
        `,
  );
  // No count scan means no total: the rows on this page are not the matching
  // count (a cursor page also probes one row past the page).
  const total = includeTotal ? Number(result.rows[0]?.total ?? 0) : undefined;
  return { rows: toGroupRows(result.rows), total };
}

export async function readAllGroups(scope: VisitScope): Promise<{
  rows: GroupRow[];
  total: number;
  capped: boolean;
}> {
  const result = await db.execute<RawGroupRow & { total: number }>(sql`
    ${visitGroupsCte(scope)}
    SELECT f.*, t.total
    FROM (SELECT count(*)::int AS total FROM filtered) t
    LEFT JOIN LATERAL (
      SELECT * FROM filtered
      ORDER BY "contentId" ASC
      LIMIT ${MAX_DURATION_GROUPS + 1}
    ) f ON true
  `);
  const capped = result.rows.length > MAX_DURATION_GROUPS;
  return {
    rows: toGroupRows(result.rows.slice(0, MAX_DURATION_GROUPS)),
    total: Number(result.rows[0]?.total ?? 0),
    capped,
  };
}

function durationViewsWhere(scope: VisitScope, documentIds: string[]): SQL {
  const condition = and(
    eq(ViewTable.organizationId, scope.organizationId),
    eq(ViewTable.viewerId, scope.viewerId),
    eq(ViewTable.isArchived, false),
    ne(ViewTable.viewType, "FILE_REQUEST_VIEW"),
    isNotNull(ViewTable.documentId),
    inArray(ViewTable.documentId, documentIds),
    ...(scope.since ? [gte(ViewTable.viewedAt, scope.since)] : []),
    ...(scope.until ? [lt(ViewTable.viewedAt, scope.until)] : []),
  );
  if (!condition) throw new Error("expected a duration views predicate");
  return condition;
}

/** The non-archived view ids that define the contact list's duration scope. */
async function loadViews(
  scope: VisitScope,
  documentIds: string[],
  maxViewIds: number,
): Promise<{
  views: Array<{ id: string; documentId: string }>;
  truncated: boolean;
}> {
  const cap = Math.max(1, Math.floor(maxViewIds));
  const rows = await db
    .select({ id: ViewTable.id, documentId: ViewTable.documentId })
    .from(ViewTable)
    .where(durationViewsWhere(scope, documentIds))
    .limit(cap + 1);
  const truncated = rows.length > cap;
  return {
    views: rows
      .slice(0, cap)
      .flatMap((row) =>
        row.documentId ? [{ id: row.id, documentId: row.documentId }] : [],
      ),
    truncated,
  };
}

export async function fetchDurations(params: {
  scope: VisitScope;
  documentIds: string[];
  isMedia: (documentId: string) => boolean;
  /** View ids read before flagging the durations incomplete (default MAX_VIEW_IDS). */
  maxViewIds?: number | undefined;
}): Promise<ContentDurations> {
  const { scope, documentIds, isMedia } = params;
  const { organizationId, viewerId, since, until } = scope;
  const durations: ContentDurations = {
    page: new Map(),
    media: new Map(),
    pageIncomplete: false,
    mediaIncomplete: false,
  };
  if (documentIds.length === 0) return durations;

  const tinybirdSince = since ? formatDateForTinybird(since) : undefined;
  const tinybirdUntil = until ? formatDateForTinybird(until) : undefined;
  const common = {
    organizationId,
    viewerId,
    ...(tinybirdSince ? { since: tinybirdSince } : {}),
    ...(tinybirdUntil ? { until: tinybirdUntil } : {}),
  };

  const mediaIds: string[] = [];
  const pageIds: string[] = [];
  for (const documentId of documentIds) {
    (isMedia(documentId) ? mediaIds : pageIds).push(documentId);
  }

  const views: Array<{ id: string; documentId: string }> = [];
  const maxViewIds = Math.max(1, params.maxViewIds ?? MAX_VIEW_IDS);
  for (let i = 0; i < documentIds.length; i += MAX_DOCS) {
    const chunk = documentIds.slice(i, i + MAX_DOCS);
    const resolved = await loadViews(scope, chunk, maxViewIds - views.length);
    if (
      resolved.truncated ||
      views.length + resolved.views.length > maxViewIds
    ) {
      durations.pageIncomplete = true;
      durations.mediaIncomplete = true;
      return durations;
    }
    views.push(...resolved.views);
  }

  const mediaViewIds: string[] = [];
  const pageViewIds: string[] = [];
  for (const view of views) {
    (isMedia(view.documentId) ? mediaViewIds : pageViewIds).push(view.id);
  }

  const loadPage = async () => {
    if (pageViewIds.length === 0) return;
    try {
      const rows = await fetchByViewIds(pageViewIds, (viewIds) =>
        getPageDurations({
          ...common,
          documentIds: pageIds,
          viewIds,
        }),
      );
      for (const row of rows) {
        durations.page.set(
          row.documentId,
          (durations.page.get(row.documentId) ?? 0) + row.sumDuration,
        );
      }
    } catch (error) {
      console.error("Tinybird page duration read failed:", error);
      durations.pageIncomplete = true;
    }
  };

  const loadMedia = async () => {
    if (mediaViewIds.length === 0) return;
    try {
      const rows = await fetchByViewIds(mediaViewIds, (viewIds) =>
        getVideoDurations({
          ...common,
          documentIds: mediaIds,
          viewIds,
        }),
      );
      for (const row of rows) {
        durations.media.set(
          row.documentId,
          (durations.media.get(row.documentId) ?? 0) + row.uniqueDuration,
        );
      }
    } catch (error) {
      console.error("Tinybird video duration read failed:", error);
      durations.mediaIncomplete = true;
    }
  };

  await Promise.all([loadPage(), loadMedia()]);
  return durations;
}
