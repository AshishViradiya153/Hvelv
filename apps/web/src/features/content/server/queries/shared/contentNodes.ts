import "server-only";

import { cache } from "react";

import {
  aliasedTable,
  asc,
  db,
  desc,
  eq,
  ilike,
  sql,
  type SQL,
} from "@hvelv/db";
import {
  document,
  DocumentVersion,
  Link,
  node,
  NodeType,
  User,
  Viewer,
} from "@hvelv/db/schema";
import {
  boundedPage,
  boundedPageCount,
  type Page,
} from "@hvelv/shared/api/pagination";
import {
  clampListPerPage,
  escapeLikePattern,
} from "@hvelv/shared/lib/listParams";

import { libraryVisibleExpr } from "@/features/content/server/nodes/service/helpers/libraryPlacement";
import {
  countLibSubtreeByFolders,
  countPersonalFolders,
  countRoomSubtreeByFolders,
  getNodeTagIdsByNode,
  nodeTaggedAnyOfSql,
} from "@/features/content/server/nodes/service/helpers/queries";
import type { SubtreeCounts } from "@/features/content/server/nodes/service/lifecycle/subtreeCounts";
import {
  appendDocAttributeFilters,
  hasDocAttributeFilters,
} from "@/features/content/server/queries/documents/docFilterSql";
import { loadDocDatarooms } from "@/features/content/server/queries/documents/docListHydrate";
import { resolveFolderScope } from "@/features/content/server/queries/folders/scope/folderScope";
import {
  appendCreatedAtSql,
  hasCreatedAtFilter,
  type CreatedAtFilterOptions,
} from "@/features/content/server/queries/shared/createdAtFilter";
import {
  mapOwner,
  mapSourceLink,
  mapUploadedByViewer,
} from "@/features/content/server/queries/shared/rowMappers";
import { nodeScopePrefix } from "@/features/content/server/queries/shared/scopeSql";
import { ApiError } from "@/lib/api/errors";
import type { RoomVisibilityActor } from "@/lib/api/roomExclusion";
import { folderDbStatusFromFilter, type ContentFilter } from "@/lib/constants";
import { buildOrderBy } from "@/lib/db/orderBy";
import { andAll, orAll } from "@/lib/db/sqlPredicates";
import { singleflight } from "@/lib/utils/async/singleflight";
import type { SourceLinkRef } from "@/lib/utils/documentAddedByDisplay";

/** Unified folder+document list from `node` (one order, one pagination). */
type ContentNodeScope =
  | {
      kind: "library";
      organizationId: string;
      ownOnlyUserId?: string | undefined;
    }
  | {
      kind: "dataroom";
      organizationId: string;
      dataRoomId: string;
      ownOnlyUserId?: string | undefined;
    }
  | {
      kind: "personal";
      organizationId: string;
      ownerId: string;
    };
type ContentNodeOwner = {
  id: string;
  name: string | null;
  email: string;
  image: string | null;
} | null;
type ContentNodeViewer = {
  id: string;
  email: string;
} | null;
export type ContentNodeFolderRow = {
  kind: "folder";
  nodeId: string;
  name: string;
  parentId: string | null;
  position: string;
  indexNumber: number | null;
  createdAt: Date;
  deletedAt: Date | null;
  owner: ContentNodeOwner;
  uploadedByViewer: ContentNodeViewer;
  subtreeCounts: SubtreeCounts;
  tagIds: string[];
};
export type ContentNodeDocumentRow = {
  kind: "document";
  nodeId: string;
  documentId: string;
  name: string;
  parentId: string | null;
  position: string;
  indexNumber: number | null;
  createdAt: Date;
  deletedAt: Date | null;
  type: string | null;
  contentType: string | null;
  pageCount: number | null;
  convertedPdfPath: string | null;
  isAgreement: boolean;
  libraryVisible: boolean;
  downloadOnly: boolean;
  linkCount: number;
  viewCount: number;
  owner: ContentNodeOwner;
  uploadedByViewer: ContentNodeViewer;
  sourceLink: SourceLinkRef | null;
  datarooms: Array<{
    id: string;
    name: string;
  }>;
  tagIds: string[];
};
export type ContentNodeSectionRow = {
  kind: "section";
  nodeId: string;
  name: string;
  parentId: string | null;
  position: string;
  indexNumber: number | null;
  createdAt: Date;
  deletedAt: Date | null;
  owner: ContentNodeOwner;
  uploadedByViewer: ContentNodeViewer;
  tagIds: string[];
};
export type ContentNodeRow =
  ContentNodeFolderRow | ContentNodeDocumentRow | ContentNodeSectionRow;
type ContentHydrate = {
  tags: boolean;
  datarooms: boolean;
  subtreeCounts: boolean;
};
export type ContentNodesQuery = {
  scope: ContentNodeScope;
  activeFilter: ContentFilter;
  folderId?: string | null | undefined;
  page?: number | undefined;
  perPage?: number | undefined;
  sort?: string | undefined;
  name?: string | undefined;
  tagIds?: string[] | undefined;
  createdAt?: CreatedAtFilterOptions | undefined;
  ownerId?: string | undefined;
  uploadedBy?: string | undefined;
  fileTypes?: string[] | undefined;
  viewStatus?: "viewed" | "unviewed" | undefined;
  linkStatus?: "linked" | "unlinked" | undefined;
  agreement?: "agreement" | "file" | undefined;
  library?: "in" | "out" | undefined;
  filterDataRoomId?: string | undefined;
  /** Actor used to hide rooms they cannot see from chips/filters. */
  roomActor?: RoomVisibilityActor | undefined;
  hydrate?: Partial<ContentHydrate> | undefined;
  /** Keyset window after the last served row of the default order (export
   *  pagination). Ignored when an explicit sort is active. */
  after?: { at: Date | string; id: string } | undefined;
  /** The caller already knows the total (first export page): skip the COUNT. */
  knownTotal?: number | undefined;
};
export type ContentNodesPage = Page<ContentNodeRow> & {
  /** Rows reachable within the server page-offset wall (<= total). */
  reachableTotal?: number | undefined;
};
const FULL_HYDRATE: ContentHydrate = {
  tags: true,
  datarooms: true,
  subtreeCounts: true,
};
function resolveHydrate(partial?: Partial<ContentHydrate>): ContentHydrate {
  return { ...FULL_HYDRATE, ...partial };
}
/** Rows strictly after `after` in the default order (createdAt desc + id asc,
 *  or position asc + id asc in rooms), using the same expressions as the
 *  ORDER BY so existing indexes serve it and the OFFSET scan is skipped. */
function contentNodeKeysetCondition(
  scopeKind: ContentNodeScope["kind"],
  after: { at: Date | string; id: string },
): SQL {
  if (scopeKind === "dataroom") {
    const position = String(after.at);
    return sql`(
      (${node.position} collate "C") > ${position}
      OR (
        (${node.position} collate "C") = ${position}
        AND ${node.id} > ${after.id}
      )
    )`;
  }
  const at = after.at instanceof Date ? after.at : new Date(after.at);
  if (Number.isNaN(at.getTime())) {
    throw new ApiError({
      code: "bad_request",
      message: "Invalid after cursor",
    });
  }
  return sql`(
    ${node.createdAt} < ${at}
    OR (${node.createdAt} = ${at} AND ${node.id} > ${after.id})
  )`;
}

function resolveContentNodeWhere(query: ContentNodesQuery): SQL {
  const listStatus = folderDbStatusFromFilter(query.activeFilter);
  const scope = query.scope;
  const conds: SQL[] = [
    nodeScopePrefix(
      scope.kind === "dataroom"
        ? {
            space: "DATAROOM",
            dataRoomId: scope.dataRoomId,
            organizationId: scope.organizationId,
            ownerId: scope.ownOnlyUserId,
            nodeType: "ANY",
            status: listStatus,
          }
        : scope.kind === "personal"
          ? {
              space: "PERSONAL",
              organizationId: scope.organizationId,
              ownerId: scope.ownerId,
              nodeType: "ANY",
              status: listStatus,
            }
          : {
              space: "LIBRARY",
              organizationId: scope.organizationId,
              ownerId: scope.ownOnlyUserId,
              nodeType: "ANY",
              status: listStatus,
            },
    ),
    orAll(
      eq(node.nodeType, "FOLDER"),
      eq(node.nodeType, "DOCUMENT"),
      eq(node.nodeType, "SECTION"),
    ),
  ];
  const nameSearch = query.name?.trim() || "";
  const scopePred = resolveFolderScope({
    organizationId: scope.organizationId,
    folderId: query.folderId,
    name: query.name,
    tagIds: query.tagIds,
    hasDocFilters: hasDocAttributeFilters(query),
    hasCreatedAt: hasCreatedAtFilter(query.createdAt),
  });
  if (scopePred) conds.push(scopePred);
  if (nameSearch) {
    const pattern = `%${escapeLikePattern(nameSearch)}%`;
    conds.push(ilike(node.name, pattern));
  }
  const tagExpr = nodeTaggedAnyOfSql(node, query.tagIds);
  if (tagExpr) conds.push(tagExpr);
  // Placement SoT for both scopes (matches list order key).
  appendCreatedAtSql(conds, node.createdAt, query.createdAt);
  appendDocAttributeFilters(
    conds,
    { ...query, listStatus, organizationId: scope.organizationId },
    "folderPassThrough",
  );
  // Custom sorts order by a different key: a default-order cursor is meaningless.
  if (query.after && !query.sort) {
    conds.push(contentNodeKeysetCondition(scope.kind, query.after));
  }
  // Seeded with nodeScopePrefix above: never empty, must never degrade to "no scope filter".
  return andAll(...conds);
}
function buildContentNodeOrderBy(
  sort: string | undefined,
  scopeKind: ContentNodeScope["kind"],
): SQL[] {
  const positionCol = sql`${node.position} collate "C"`;
  const fallback: SQL[] =
    scopeKind === "dataroom"
      ? [sql`${node.position} collate "C" asc`, asc(node.id)]
      : [desc(node.createdAt), asc(node.id)];
  return buildOrderBy(
    sort,
    {
      cNm: node.name,
      name: node.name,
      createdAt: node.createdAt,
      // Coalesce: folders/sections join NULL here and DESC would NULLS FIRST.
      links: sql`coalesce(${document.linkCount}, 0)`,
      views: sql`coalesce(${document.viewCount}, 0)`,
      deletedAt: node.deletedAt,
      position: positionCol,
    },
    fallback,
    asc(node.id),
    { addedBy: addedBySortExpr },
  );
}
type ContentNodePageRow = {
  nodeId: string;
  nodeType: (typeof NodeType.enumValues)[number];
  name: string;
  parentId: string | null;
  position: string;
  indexNumber: number | null;
  nodeCreatedAt: Date;
  nodeDeletedAt: Date | null;
  documentId: string | null;
  type: string | null;
  contentType: string | null;
  pageCount: number | null;
  convertedPdfPath: string | null;
  isAgreement: boolean | null;
  libraryVisible: boolean | null;
  downloadOnly: boolean | null;
  linkCount: number | null;
  viewCount: number | null;
  ownerId: string | null;
  ownerName: string | null;
  ownerEmail: string | null;
  ownerImage: string | null;
  viewerId: string | null;
  viewerEmail: string | null;
  sourceLinkId: string | null;
  sourceLinkName: string | null;
  sourceLinkType: string | null;
};
const documentOwner = aliasedTable(User, "document_owner");
const folderOwner = aliasedTable(User, "folder_owner");
const documentViewer = aliasedTable(Viewer, "document_viewer");
const folderViewer = aliasedTable(Viewer, "folder_viewer");

/** Mirrors the client's `docAddedBySortKey`: uploader email, else owner name/email. */
const addedBySortExpr = sql`lower(coalesce(
  ${documentViewer.email},
  ${folderViewer.email},
  ${documentOwner.name},
  ${folderOwner.name},
  ${documentOwner.email},
  ${folderOwner.email},
  ''
))`;
const primaryVersion = aliasedTable(DocumentVersion, "primary_version");
/** Count from `node` only - doc filters use EXISTS, not outer document. */
async function selectContentNodeCount(where: SQL): Promise<number> {
  const rows = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(node)
    .where(where);
  return rows[0]?.count ?? 0;
}
async function selectContentNodePage(args: {
  where: SQL;
  orderBy: SQL[];
  offset: number;
  limit: number;
  organizationId: string;
  /** Library lists already are LIBRARY placements - skip per-row EXISTS. */
  skipLibraryVisibleLookup?: boolean | undefined;
}): Promise<ContentNodePageRow[]> {
  const libraryVisible = args.skipLibraryVisibleLookup
    ? sql<boolean>`true`.as("libraryVisible")
    : libraryVisibleExpr(document.id, "active", args.organizationId);
  return db
    .select({
      nodeId: node.id,
      nodeType: node.nodeType,
      name: node.name,
      parentId: node.parentId,
      position: node.position,
      indexNumber: node.indexNumber,
      nodeCreatedAt: node.createdAt,
      nodeDeletedAt: node.deletedAt,
      documentId: document.id,
      type: document.type,
      contentType: document.contentType,
      pageCount: document.pageCount,
      convertedPdfPath: primaryVersion.convertedPdfPath,
      isAgreement: document.isAgreement,
      libraryVisible,
      downloadOnly: document.downloadOnly,
      linkCount: document.linkCount,
      viewCount: document.viewCount,
      ownerId: sql<
        string | null
      >`coalesce(${documentOwner.id}, ${folderOwner.id})`,
      ownerName: sql<
        string | null
      >`coalesce(${documentOwner.name}, ${folderOwner.name})`,
      ownerEmail: sql<
        string | null
      >`coalesce(${documentOwner.email}, ${folderOwner.email})`,
      ownerImage: sql<
        string | null
      >`coalesce(${documentOwner.image}, ${folderOwner.image})`,
      viewerId: sql<
        string | null
      >`coalesce(${documentViewer.id}, ${folderViewer.id})`,
      viewerEmail: sql<
        string | null
      >`coalesce(${documentViewer.email}, ${folderViewer.email})`,
      sourceLinkId: Link.id,
      sourceLinkName: Link.name,
      sourceLinkType: Link.linkType,
    })
    .from(node)
    .leftJoin(
      document,
      andAll(eq(node.nodeType, "DOCUMENT"), eq(document.id, node.documentId)),
    )
    .leftJoin(
      documentOwner,
      andAll(
        eq(node.nodeType, "DOCUMENT"),
        eq(documentOwner.id, document.ownerId),
      ),
    )
    .leftJoin(
      folderOwner,
      andAll(
        orAll(eq(node.nodeType, "FOLDER"), eq(node.nodeType, "SECTION")),
        eq(folderOwner.id, node.createdBy),
      ),
    )
    .leftJoin(
      documentViewer,
      andAll(
        eq(node.nodeType, "DOCUMENT"),
        eq(documentViewer.id, document.uploadedByViewerId),
      ),
    )
    .leftJoin(
      folderViewer,
      andAll(
        orAll(eq(node.nodeType, "FOLDER"), eq(node.nodeType, "SECTION")),
        eq(folderViewer.id, node.uploadedByViewerId),
      ),
    )
    .leftJoin(Link, eq(Link.id, document.sourceLinkId))
    .leftJoin(
      primaryVersion,
      andAll(
        eq(node.nodeType, "DOCUMENT"),
        eq(primaryVersion.documentId, document.id),
        eq(primaryVersion.isPrimary, true),
      ),
    )
    .where(args.where)
    .orderBy(...args.orderBy)
    .offset(args.offset)
    .limit(args.limit);
}
const loadContentNodes = async (
  query: ContentNodesQuery,
): Promise<ContentNodesPage> => {
  const scope = query.scope;
  const organizationId = scope.organizationId;
  const listStatus = folderDbStatusFromFilter(query.activeFilter);
  const hydrate = resolveHydrate(query.hydrate);
  const perPage = clampListPerPage(query.perPage, {
    defaultPerPage: 10,
    maxPerPage: 100,
  });
  const pageWindow = boundedPage(query.page ?? 1, perPage);
  const servedPage = pageWindow.page;
  const where = resolveContentNodeWhere(query);
  const orderBy = buildContentNodeOrderBy(query.sort, scope.kind);
  const scopeKey =
    scope.kind === "dataroom"
      ? `${scope.dataRoomId}:${scope.ownOnlyUserId ?? ""}`
      : scope.kind === "personal"
        ? scope.ownerId
        : (scope.ownOnlyUserId ?? "");
  const afterKey = query.after
    ? `${query.after.at instanceof Date ? query.after.at.toISOString() : query.after.at}:${query.after.id}`
    : "";
  const knownTotal =
    query.knownTotal === undefined
      ? undefined
      : Math.max(0, Math.floor(query.knownTotal));
  const cacheKey = `content-nodes:${scope.kind}:${organizationId}:${scopeKey}:${query.activeFilter}:${query.folderId ?? ""}:${query.sort ?? ""}:${query.name ?? ""}:${(query.tagIds ?? []).join(",")}:${query.createdAt?.createdFrom?.toISOString() ?? ""}:${query.createdAt?.createdToExclusive?.toISOString() ?? ""}:${query.ownerId ?? ""}:${query.uploadedBy ?? ""}:${(query.fileTypes ?? []).join(",")}:${query.viewStatus ?? ""}:${query.linkStatus ?? ""}:${query.agreement ?? ""}:${query.library ?? ""}:${query.filterDataRoomId ?? ""}:${query.roomActor ? `${query.roomActor.userId}:${query.roomActor.scope}` : ""}:${hydrate.tags}:${hydrate.datarooms}:${hydrate.subtreeCounts}:${servedPage}:${perPage}:${afterKey}:${knownTotal ?? ""}`;
  return singleflight(cacheKey, async () => {
    const [rows, total] = await Promise.all([
      selectContentNodePage({
        where,
        orderBy,
        // A keyset window starts at the cursor, not at a page offset.
        offset: query.after ? 0 : pageWindow.offset,
        limit: perPage,
        organizationId,
        skipLibraryVisibleLookup: scope.kind === "library",
      }),
      knownTotal === undefined
        ? selectContentNodeCount(where)
        : Promise.resolve(knownTotal),
    ]);
    const pageCount = boundedPageCount(Math.ceil(total / perPage), perPage);
    const reachableTotal = Math.min(total, pageCount * perPage);
    if (rows.length === 0) {
      return { items: [], total, reachableTotal, pageCount, servedPage };
    }
    const nodeIds = rows.map((pageRow) => pageRow.nodeId);
    const folderIds = rows
      .filter((pageRow) => pageRow.nodeType === "FOLDER")
      .map((pageRow) => pageRow.nodeId);
    const documentIds = [
      ...new Set(
        rows
          .map((pageRow) => pageRow.documentId)
          .filter((documentId): documentId is string => !!documentId),
      ),
    ];
    const [tagIdsByNode, subtreeCounts, dataroomsByDocument] =
      await Promise.all([
        hydrate.tags
          ? getNodeTagIdsByNode(db, nodeIds)
          : Promise.resolve(new Map<string, string[]>()),
        hydrate.subtreeCounts && folderIds.length > 0
          ? scope.kind === "dataroom"
            ? countRoomSubtreeByFolders(
                db,
                scope.dataRoomId,
                folderIds,
                listStatus,
              )
            : scope.kind === "personal"
              ? countPersonalFolders(
                  db,
                  organizationId,
                  scope.ownerId,
                  folderIds,
                  listStatus,
                )
              : countLibSubtreeByFolders(
                  db,
                  organizationId,
                  folderIds,
                  listStatus,
                )
          : Promise.resolve(new Map<string, SubtreeCounts>()),
        hydrate.datarooms && documentIds.length > 0 && scope.kind === "library"
          ? loadDocDatarooms(
              documentIds,
              listStatus,
              scope.organizationId,
              query.roomActor,
            )
          : Promise.resolve(null),
      ]);
    const items: ContentNodeRow[] = rows.map((pageRow): ContentNodeRow => {
      const owner = mapOwner(pageRow);
      const uploadedByViewer = mapUploadedByViewer(pageRow);
      const tagIds = tagIdsByNode.get(pageRow.nodeId) ?? [];
      if (pageRow.nodeType === "SECTION") {
        const sectionRow: ContentNodeSectionRow = {
          kind: "section",
          nodeId: pageRow.nodeId,
          name: pageRow.name,
          parentId: pageRow.parentId,
          position: pageRow.position,
          indexNumber: pageRow.indexNumber,
          createdAt: pageRow.nodeCreatedAt,
          deletedAt: pageRow.nodeDeletedAt,
          owner,
          uploadedByViewer,
          tagIds,
        };
        return sectionRow;
      }
      if (pageRow.nodeType === "FOLDER") {
        const counts = subtreeCounts.get(pageRow.nodeId);
        const folderRow: ContentNodeFolderRow = {
          kind: "folder",
          nodeId: pageRow.nodeId,
          name: pageRow.name,
          parentId: pageRow.parentId,
          position: pageRow.position,
          indexNumber: pageRow.indexNumber,
          createdAt: pageRow.nodeCreatedAt,
          deletedAt: pageRow.nodeDeletedAt,
          owner,
          uploadedByViewer,
          subtreeCounts: {
            documents: counts?.documents ?? 0,
            folders: counts?.folders ?? 0,
          },
          tagIds,
        };
        return folderRow;
      }
      const documentRow: ContentNodeDocumentRow = {
        kind: "document",
        nodeId: pageRow.nodeId,
        documentId: pageRow.documentId ?? "",
        name: pageRow.name,
        parentId: pageRow.parentId,
        position: pageRow.position,
        indexNumber: pageRow.indexNumber,
        createdAt: pageRow.nodeCreatedAt,
        deletedAt: pageRow.nodeDeletedAt,
        type: pageRow.type,
        contentType: pageRow.contentType,
        pageCount: pageRow.pageCount,
        convertedPdfPath: pageRow.convertedPdfPath ?? null,
        isAgreement: pageRow.isAgreement ?? false,
        libraryVisible: pageRow.libraryVisible ?? false,
        downloadOnly: pageRow.downloadOnly ?? false,
        linkCount: pageRow.linkCount ?? 0,
        viewCount: pageRow.viewCount ?? 0,
        owner,
        uploadedByViewer,
        sourceLink: mapSourceLink(pageRow),
        datarooms: dataroomsByDocument?.get(pageRow.documentId ?? "") ?? [],
        tagIds,
      };
      return documentRow;
    });
    return { items, total, reachableTotal, pageCount, servedPage };
  });
};
export const getContentNodes = cache(loadContentNodes);
