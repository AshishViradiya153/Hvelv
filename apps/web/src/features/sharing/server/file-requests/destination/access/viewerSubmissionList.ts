import "server-only";

import {
  asc,
  count,
  countDistinct,
  db,
  desc,
  eq,
  inArray,
  isNull,
  sql,
} from "@hvelv/db";
import { document, node } from "@hvelv/db/schema";
import {
  boundedPage,
  boundedPageCount,
  PAGE_MAX_OFFSET,
} from "@hvelv/shared/api/pagination";
import { escapeLikePattern } from "@hvelv/shared/lib/escapeLike";

import { folderInDestTree } from "@/features/sharing/server/file-requests/destination/access/viewerFolderAccess";
import {
  listViewerFolders,
  type ViewerFolderListRow,
} from "@/features/sharing/server/file-requests/destination/folders/viewerFolders";
import {
  clientFacingParentId,
  filterFolders,
  planPage,
  VIEWER_UPLOADS_MAX_PER_PAGE,
  VIEWER_UPLOADS_PER_PAGE,
  type ViewerUploadsSort,
} from "@/features/sharing/shared/file-requests/destination/folders/viewerFolderScope.ts";
import { MY_UPLOADS_Q_MAX } from "@/features/sharing/shared/file-requests/uploads/myUploads.ts";
import { andAll } from "@/lib/db/sqlPredicates";

type OwnedDocSort = ViewerUploadsSort;

type OwnedDocRow = {
  documentId: string;
  name: string;
  contentType: string | null;
  type: string | null;
  updatedAt: string | null;
  /** null = dest root */
  parentId: string | null;
};

async function listOwnedDocs(opts: {
  organizationId: string;
  linkId: string;
  viewerId: string;
  dataRoomId?: string | null | undefined;
  page?: number | undefined;
  perPage?: number | undefined;
  offset?: number | undefined;
  limit?: number | undefined;
  q?: string | null | undefined;
  sort?: OwnedDocSort | null | undefined;
  dir?: "asc" | "desc" | null | undefined;
  /** Folder id, null/omit = all, "root" = dest root. */
  parentId?: string | null | undefined;
  /** Link dest; viewer "root" maps here. */
  destinationFolderId?: string | null | undefined;
}): Promise<{
  uploads: OwnedDocRow[];
  total: number;
  page: number;
  perPage: number;
  pageCount: number;
}> {
  const perPage = Math.min(
    VIEWER_UPLOADS_MAX_PER_PAGE,
    Math.max(
      1,
      Math.floor(opts.perPage ?? VIEWER_UPLOADS_PER_PAGE) ||
        VIEWER_UPLOADS_PER_PAGE,
    ),
  );
  const window = boundedPage(opts.page ?? 1, perPage);
  const page = window.page;
  const offset =
    opts.offset != null
      ? Math.min(PAGE_MAX_OFFSET, Math.max(0, Math.floor(opts.offset) || 0))
      : window.offset;
  const limit =
    opts.limit != null
      ? Math.min(
          VIEWER_UPLOADS_MAX_PER_PAGE,
          Math.max(0, Math.floor(opts.limit) || 0),
        )
      : perPage;
  const q = opts.q?.trim().slice(0, MY_UPLOADS_Q_MAX) ?? "";
  const sort: OwnedDocSort = opts.sort === "name" ? opts.sort : "recent";
  const dir = opts.dir === "asc" || opts.dir === "desc" ? opts.dir : undefined;

  // LIKE wildcards in q match literally (explicit ESCAPE).
  const likePattern = q ? `%${escapeLikePattern(q.toLowerCase())}%` : null;

  const baseFilter = (t: typeof document) =>
    andAll(
      eq(t.organizationId, opts.organizationId),
      eq(t.sourceLinkId, opts.linkId),
      eq(t.uploadedByViewerId, opts.viewerId),
      eq(t.status, "active"),
      eq(t.isAgreement, false),
      isNull(t.deletedAt),
      ...(likePattern
        ? [sql`lower(${t.name}) like ${likePattern} escape '\\'`]
        : []),
    );

  // `id` tie-breaker: bulk uploads share updatedAt/name across offset pages.
  const orderBy =
    sort === "name"
      ? [
          dir === "desc" ? desc(document.name) : asc(document.name),
          asc(document.id),
        ]
      : [
          dir === "asc" ? asc(document.updatedAt) : desc(document.updatedAt),
          asc(document.id),
        ];

  const hasParentFilter = opts.parentId !== undefined && opts.parentId !== null;
  const dataRoomId = opts.dataRoomId ?? null;
  const destinationFolderId = opts.destinationFolderId ?? null;
  const placementSpace = dataRoomId
    ? ("DATAROOM" as const)
    : ("LIBRARY" as const);

  type CandidateRow = {
    id: string;
    name: string;
    contentType: string | null;
    type: string | null;
    updatedAt: Date | null;
  };

  // Unknown folder: empty page.
  if (
    hasParentFilter &&
    destinationFolderId &&
    opts.parentId !== "root" &&
    opts.parentId !== destinationFolderId &&
    !(await folderInDestTree({
      organizationId: opts.organizationId,
      folderId: opts.parentId as string,
      destinationFolderId,
      dataRoomId,
    }))
  ) {
    return { uploads: [], total: 0, page, perPage, pageCount: 1 };
  }

  const viewerRootParent = destinationFolderId ?? null;

  // Parent filter in SQL (exact count).
  let rows: CandidateRow[];
  let totalCount: number;
  if (hasParentFilter) {
    const wanted = opts.parentId as string;
    const matchParent = wanted === "root" ? viewerRootParent : wanted;
    const joinCond = andAll(
      eq(node.documentId, document.id),
      eq(node.organizationId, opts.organizationId),
      eq(node.spaceType, placementSpace),
      eq(node.nodeType, "DOCUMENT"),
      eq(node.status, "active"),
      ...(dataRoomId ? [eq(node.dataRoomId, dataRoomId)] : []),
      matchParent === null
        ? isNull(node.parentId)
        : eq(node.parentId, matchParent),
    );
    // Select-builder ordering (findMany object form does not apply here).
    const selectOrder =
      sort === "name"
        ? [
            dir === "desc" ? desc(document.name) : asc(document.name),
            asc(document.id),
          ]
        : [
            dir === "asc" ? asc(document.updatedAt) : desc(document.updatedAt),
            asc(document.id),
          ];
    // DISTINCT: a doc can hold several same-space placements (room
    // junctions); the folder view shows each doc once, like the list below.
    const [countRow, pageRows] = await Promise.all([
      db
        .select({ value: countDistinct(document.id) })
        .from(document)
        .innerJoin(node, joinCond)
        .where(baseFilter(document))
        .then((r) => r[0]),
      limit === 0
        ? Promise.resolve([] as CandidateRow[])
        : db
            .selectDistinct({
              id: document.id,
              name: document.name,
              contentType: document.contentType,
              type: document.type,
              updatedAt: document.updatedAt,
            })
            .from(document)
            .innerJoin(node, joinCond)
            .where(baseFilter(document))
            .orderBy(...selectOrder)
            .limit(limit)
            .offset(offset),
    ]);
    totalCount = Number(countRow?.value ?? 0);
    rows = pageRows;
  } else {
    const [countRow, pageRows] = await Promise.all([
      db
        .select({ value: count() })
        .from(document)
        .where(baseFilter(document))
        .then((r) => r[0]),
      limit === 0
        ? Promise.resolve([] as CandidateRow[])
        : db
            .select({
              id: document.id,
              name: document.name,
              contentType: document.contentType,
              type: document.type,
              updatedAt: document.updatedAt,
            })
            .from(document)
            .where(baseFilter(document))
            .orderBy(...orderBy)
            .limit(limit)
            .offset(offset),
    ]);
    totalCount = Number(countRow?.value ?? 0);
    rows = pageRows;
  }

  const docIds = rows.map((r) => r.id);

  const parentByDoc = new Map<string, string | null>();
  if (docIds.length > 0) {
    const placements = await db.query.node.findMany({
      columns: { documentId: true, parentId: true },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.organizationId, opts.organizationId),
            eq(t.spaceType, placementSpace),
            eq(t.nodeType, "DOCUMENT"),
            eq(t.status, "active"),
            ...(dataRoomId ? [eq(t.dataRoomId, dataRoomId)] : []),
            inArray(t.documentId, docIds),
          ),
      },
    });
    for (const p of placements) {
      if (p.documentId && !parentByDoc.has(p.documentId)) {
        parentByDoc.set(p.documentId, p.parentId ?? null);
      }
    }

    // Fallback only when listing all (no room dest): room-only docs.
    if (!dataRoomId) {
      const missingIds = docIds.filter((id) => !parentByDoc.has(id));
      if (missingIds.length > 0) {
        const roomPlacements = await db.query.node.findMany({
          columns: { documentId: true, parentId: true },
          where: {
            RAW: (t) =>
              andAll(
                eq(t.organizationId, opts.organizationId),
                eq(t.spaceType, "DATAROOM"),
                eq(t.nodeType, "DOCUMENT"),
                eq(t.status, "active"),
                inArray(t.documentId, missingIds),
              ),
          },
        });
        for (const p of roomPlacements) {
          if (p.documentId && !parentByDoc.has(p.documentId)) {
            parentByDoc.set(p.documentId, p.parentId ?? null);
          }
        }
      }
    }
  }

  const uploads: OwnedDocRow[] = rows.map((row) => ({
    documentId: row.id,
    name: row.name,
    contentType: row.contentType,
    type: row.type,
    updatedAt: row.updatedAt ? new Date(row.updatedAt).toISOString() : null,
    parentId: clientFacingParentId(
      parentByDoc.get(row.id) ?? null,
      destinationFolderId,
    ),
  }));

  return {
    uploads,
    total: totalCount,
    page,
    perPage,
    pageCount: boundedPageCount(
      Math.max(1, Math.ceil(totalCount / perPage) || 1),
      perPage,
    ),
  };
}

type OwnedContent = {
  folders: ViewerFolderListRow[];
  uploads: OwnedDocRow[];
  total: number;
  page: number;
  perPage: number;
  pageCount: number;
};

/** Folders first, then files. Flag off → files only (all parents). */
export async function listOwnedContent(
  opts: Parameters<typeof listOwnedDocs>[0] & { includeFolders: boolean },
): Promise<OwnedContent> {
  const perPage = Math.min(
    VIEWER_UPLOADS_MAX_PER_PAGE,
    Math.max(
      1,
      Math.floor(opts.perPage ?? VIEWER_UPLOADS_PER_PAGE) ||
        VIEWER_UPLOADS_PER_PAGE,
    ),
  );
  const window = boundedPage(opts.page ?? 1, perPage);
  const page = window.page;
  const sort: OwnedDocSort = opts.sort === "name" ? opts.sort : "recent";
  const dir = opts.dir === "asc" || opts.dir === "desc" ? opts.dir : undefined;
  const sortDir = dir ?? (sort === "name" ? "asc" : "desc");

  if (!opts.includeFolders) {
    const files = await listOwnedDocs(opts);
    return { folders: [], ...files };
  }

  const allFolders = await listViewerFolders({
    organizationId: opts.organizationId,
    linkId: opts.linkId,
    viewerId: opts.viewerId,
    destinationFolderId: opts.destinationFolderId ?? null,
    dataRoomId: opts.dataRoomId ?? null,
  });
  const matches = filterFolders({
    folders: allFolders,
    parentId: opts.parentId ?? "root",
    q: opts.q,
    sort,
    dir: sortDir,
  });
  if (matches.length === 0) {
    const files = await listOwnedDocs(opts);
    return { folders: [], ...files };
  }
  const counted = await listOwnedDocs({ ...opts, offset: 0, limit: 0 });
  const plan = planPage({
    folderCount: matches.length,
    fileTotal: counted.total,
    page,
    perPage,
  });
  const filePage =
    plan.fileLimit === 0
      ? { uploads: [] as OwnedDocRow[] }
      : await listOwnedDocs({
          ...opts,
          offset: plan.fileOffset,
          limit: plan.fileLimit,
        });
  return {
    folders: matches.slice(
      plan.folderOffset,
      plan.folderOffset + plan.folderLimit,
    ),
    uploads: filePage.uploads,
    total: plan.total,
    page,
    perPage,
    pageCount: boundedPageCount(plan.pageCount, perPage),
  };
}
