import { isAdmin } from "@/features/auth";

import "server-only";

import { asc, db, desc, eq, exists, isNull, sql } from "@hvelv/db";
import type { PageProcessingStatus } from "@hvelv/db/enums";
import { document, DocumentVersion, node } from "@hvelv/db/schema";
import { clampListPerPage } from "@hvelv/shared/lib/listParams";

import {
  assertListDataroomScope,
  assertNotLinkScoped,
  type ApiActor,
} from "@/features/auth/server";
import { keysetCondition, type CursorPosition } from "@/lib/api/cursorPage";
import {
  assertDocumentAccess,
  documentMemberAccessSql,
  personalVisibilitySql,
} from "@/lib/api/documentOwnership";
import { ApiError } from "@/lib/api/errors";
import {
  filterVisibleRooms,
  roomVisibleToActor,
} from "@/lib/api/roomExclusion";
import { andAll } from "@/lib/db/sqlPredicates";

export type ListDocumentsFilters = {
  isArchived?: boolean | undefined;
  dataroomId?: string | undefined;
  /** Rows to read: the page size plus one, so the caller can tell more exist. */
  take: number;
  after?: CursorPosition | undefined;
  /** Backward window: rows strictly newer than this position. */
  before?: CursorPosition | undefined;
  order?: "asc" | "desc" | undefined;
};
export interface Document {
  id: string;
  name: string;
  description: string | null;
  type: string | null;
  contentType: string | null;
  pageCount: number | null;
  fileSize: number | null;
  downloadOnly: boolean;
  isArchived: boolean;
  viewsCount: number;
  linksCount: number;
  createdAt: Date;
  updatedAt: Date;
}
const listColumns = {
  id: true,
  name: true,
  description: true,
  type: true,
  contentType: true,
  pageCount: true,
  fileSize: true,
  downloadOnly: true,
  isArchived: true,
  viewCount: true,
  linkCount: true,
  createdAt: true,
  updatedAt: true,
} as const;
function toDocument(row: {
  id: string;
  name: string;
  description: string | null;
  type: string | null;
  contentType: string | null;
  pageCount: number | null;
  fileSize: number | null;
  downloadOnly: boolean;
  isArchived: boolean;
  viewCount: number;
  linkCount: number;
  createdAt: Date;
  updatedAt: Date;
}): Document {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    type: row.type,
    contentType: row.contentType,
    pageCount: row.pageCount,
    fileSize: row.fileSize,
    downloadOnly: row.downloadOnly,
    isArchived: row.isArchived,
    viewsCount: row.viewCount,
    linksCount: row.linkCount,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}
function inDataroom(dataroomId: string) {
  return exists(
    db
      .select({ one: sql`1` })
      .from(node)
      .where(
        andAll(
          eq(node.documentId, document.id),
          eq(node.spaceType, "DATAROOM"),
          eq(node.dataRoomId, dataroomId),
          eq(node.status, "active"),
        ),
      ),
  );
}
function documentListWhere(
  actor: ApiActor,
  filters: Pick<ListDocumentsFilters, "isArchived" | "dataroomId">,
) {
  const isArchived = filters.isArchived ?? false;
  return andAll(
    eq(document.organizationId, actor.organizationId),
    eq(document.status, "active"),
    isNull(document.deletedAt),
    eq(document.isArchived, isArchived),
    ...(filters.dataroomId ? [inDataroom(filters.dataroomId)] : []),
    ...(isAdmin(actor.role)
      ? [personalVisibilitySql(actor.userId, actor.organizationId)]
      : [documentMemberAccessSql(actor.userId, actor.organizationId)]),
  );
}

/** Exact count for `?includeTotal=true`; same guards and predicate as the list. */
export async function countDocuments(
  actor: ApiActor,
  filters: Pick<ListDocumentsFilters, "isArchived" | "dataroomId">,
): Promise<number> {
  if (actor.dataroomIds && actor.dataroomIds.length === 0) {
    return 0;
  }
  assertListDataroomScope(
    actor,
    filters.dataroomId,
    "Link-scoped keys cannot list documents",
  );
  if (
    filters.dataroomId &&
    !(await roomVisibleToActor(filters.dataroomId, actor))
  ) {
    return 0;
  }
  return db.$count(document, documentListWhere(actor, filters));
}

export async function listDocuments(
  actor: ApiActor,
  filters: ListDocumentsFilters,
): Promise<Document[]> {
  if (actor.dataroomIds && actor.dataroomIds.length === 0) {
    return [];
  }
  assertListDataroomScope(
    actor,
    filters.dataroomId,
    "Link-scoped keys cannot list documents",
  );
  if (
    filters.dataroomId &&
    !(await roomVisibleToActor(filters.dataroomId, actor))
  ) {
    return [];
  }
  const where = andAll(
    documentListWhere(actor, filters),
    ...((filters.after ?? filters.before)
      ? [
          keysetCondition(
            document.createdAt,
            document.id,
            (filters.after ?? filters.before) as CursorPosition,
            filters.order === "asc" ? "asc" : "desc",
          ),
        ]
      : []),
  );
  const idRows = await db
    .select({ id: document.id })
    .from(document)
    .where(where)
    .orderBy(
      ...((filters.order ?? "desc") === "asc"
        ? [asc(document.createdAt), asc(document.id)]
        : [desc(document.createdAt), desc(document.id)]),
    )
    .limit(
      clampListPerPage(filters.take, { defaultPerPage: 25, maxPerPage: 101 }),
    );
  const ids = idRows.map((idRow) => idRow.id);
  if (ids.length === 0) {
    return [];
  }
  const rows = await db.query.document.findMany({
    columns: listColumns,
    where: { id: { in: ids }, organizationId: actor.organizationId },
  });
  const byId = new Map(rows.map((r) => [r.id, r]));
  return ids
    .map((id) => byId.get(id))
    .filter((r): r is NonNullable<typeof r> => Boolean(r))
    .map(toDocument);
}
export async function findDocument(
  actor: ApiActor,
  id: string,
): Promise<Document | null> {
  if (actor.linkIds) {
    const links = await db.query.Link.findMany({
      columns: { id: true, dataRoomId: true },
      where: {
        id: { in: actor.linkIds },
        documentId: id,
        organizationId: actor.organizationId,
      },
    });
    if (links.length === 0) return null;
    const roomIds = links.flatMap((link) =>
      link.dataRoomId ? [link.dataRoomId] : [],
    );
    const visibleRoomIds = new Set(await filterVisibleRooms(actor, roomIds));
    if (
      !links.some(
        (link) => !link.dataRoomId || visibleRoomIds.has(link.dataRoomId),
      )
    ) {
      return null;
    }
  }
  const row = await db.query.document.findFirst({
    columns: {
      ...listColumns,
      ownerId: true,
    },
    with: {
      nodes: {
        columns: { dataRoomId: true, spaceType: true },
        where: { status: "active", spaceType: "DATAROOM" },
      },
    },
    where: {
      id,
      organizationId: actor.organizationId,
      status: "active",
      deletedAt: { isNull: true },
    },
  });
  if (!row) return null;
  if (actor.dataroomIds) {
    const roomIds = row.nodes
      .map((n) => n.dataRoomId)
      .filter((roomId): roomId is string => Boolean(roomId));
    const allowedRooms = roomIds.filter((roomId) =>
      actor.dataroomIds?.includes(roomId),
    );
    if (
      allowedRooms.length === 0 ||
      (await filterVisibleRooms(actor, allowedRooms)).length === 0
    ) {
      return null;
    }
  }
  await assertDocumentAccess(actor.organizationId, id, {
    userId: actor.userId,
    scope: actor.scope,
    document: { ownerId: row.ownerId },
  });
  return toDocument(row);
}
export type UpdateDocumentInput = {
  name?: string | undefined;
  downloadOnly?: boolean | undefined;
  folderId?: string | null | undefined;
  tagIds?: string[] | undefined;
};
export { updateDocument } from "./documents.lifecycle";

export type DocumentVersionForDownload = Pick<
  typeof DocumentVersion.$inferSelect,
  | "id"
  | "versionNumber"
  | "versionName"
  | "originalFileName"
  | "originalFilePath"
  | "transcodedFilePath"
  | "type"
  | "contentType"
  | "storageType"
  | "fileSize"
  | "pageCount"
  | "isPrimary"
  | "processingStatus"
  | "processingError"
  | "createdAt"
  | "updatedAt"
  | "bucket"
  | "region"
  | "provider"
  | "endpoint"
  | "credentialId"
  | "keyPrefix"
  | "forcePathStyle"
>;
async function getDocumentVersion(params: {
  documentId: string;
  versionId: string;
  organizationId: string;
  /** Set when the caller already proved the document is active in this org. */
  skipDocumentCheck?: boolean | undefined;
}): Promise<DocumentVersionForDownload | null> {
  const columns = {
    id: true,
    versionNumber: true,
    versionName: true,
    originalFileName: true,
    originalFilePath: true,
    transcodedFilePath: true,
    type: true,
    contentType: true,
    storageType: true,
    fileSize: true,
    pageCount: true,
    isPrimary: true,
    processingStatus: true,
    processingError: true,
    createdAt: true,
    updatedAt: true,
    bucket: true,
    region: true,
    provider: true,
    endpoint: true,
    credentialId: true,
    keyPrefix: true,
    forcePathStyle: true,
  } as const;
  const where = { id: params.versionId, documentId: params.documentId };

  if (params.skipDocumentCheck) {
    const version = await db.query.DocumentVersion.findFirst({
      columns,
      where,
    });
    return version ?? null;
  }

  const version = await db.query.DocumentVersion.findFirst({
    columns,
    where,
    with: {
      document: {
        columns: {
          id: true,
          name: true,
          organizationId: true,
          status: true,
          deletedAt: true,
        },
      },
    },
  });
  if (
    !version ||
    version.document.organizationId !== params.organizationId ||
    version.document.status !== "active" ||
    version.document.deletedAt !== null
  ) {
    return null;
  }
  return version;
}
export async function requireDocumentVersion(
  actor: ApiActor,
  documentId: string,
  versionId: string,
  existingDoc?: Document,
): Promise<{
  doc: Document;
  version: DocumentVersionForDownload;
}> {
  assertNotLinkScoped(
    actor,
    "Link-scoped keys cannot access document versions",
  );
  const doc = existingDoc ?? (await findDocument(actor, documentId));
  if (!doc) {
    throw new ApiError({
      code: "not_found",
      message: "Document not found",
    });
  }
  const version = await getDocumentVersion({
    documentId,
    versionId,
    organizationId: actor.organizationId,
    skipDocumentCheck: Boolean(existingDoc),
  });
  if (!version) {
    throw new ApiError({
      code: "not_found",
      message: "Version not found",
    });
  }
  return { doc, version };
}

export type DocumentVersionSummary = {
  id: string;
  versionNumber: number;
  versionName: string | null;
  type: string | null;
  contentType: string | null;
  originalFileName: string | null;
  fileSize: number | null;
  pageCount: number | null;
  isPrimary: boolean;
  processingStatus: PageProcessingStatus;
  processingError: string | null;
  createdAt: Date;
  updatedAt: Date;
};
