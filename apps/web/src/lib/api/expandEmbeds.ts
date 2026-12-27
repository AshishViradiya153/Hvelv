import "server-only";

import { db } from "@hvelv/db";

import { type ApiActor } from "@/features/auth/server/api-key/actor";

/** A document slim embed for `?expand=document`. */
function slimDocument(row: {
  id: string;
  name: string;
  pageCount: number | null;
  fileSize: number | null;
  downloadOnly: boolean;
  isArchived: boolean;
  viewCount: number | null;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: row.id,
    name: row.name,
    pageCount: row.pageCount,
    fileSize: row.fileSize,
    downloadOnly: row.downloadOnly,
    isArchived: row.isArchived,
    viewsCount: row.viewCount ?? 0,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

/** A dataroom slim embed for `?expand=dataroom`. */
function slimDataroom(row: {
  id: string;
  name: string;
  isArchived: boolean;
  enableQA: boolean;
  purposeType: string | null;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: row.id,
    name: row.name,
    isArchived: row.isArchived,
    enableQA: row.enableQA,
    purposeType: row.purposeType,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

type SlimDocument = ReturnType<typeof slimDocument>;
type SlimDataroom = ReturnType<typeof slimDataroom>;

function slimPrimaryVersion(row: {
  id: string;
  documentId: string;
  versionNumber: number;
  versionName: string | null;
  type: string | null;
  contentType: string | null;
  originalFileName: string | null;
  fileSize: number | null;
  pageCount: number | null;
  isPrimary: boolean;
  processingStatus: string;
  processingError: string | null;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: row.id,
    versionNumber: row.versionNumber,
    versionName: row.versionName,
    type: row.type,
    contentType: row.contentType,
    originalFileName: row.originalFileName,
    fileSize: row.fileSize,
    pageCount: row.pageCount,
    isPrimary: row.isPrimary,
    processingStatus: row.processingStatus,
    processingError: row.processingError,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

type SlimPrimaryVersion = ReturnType<typeof slimPrimaryVersion>;

function slimOwner(user: {
  id: string;
  name: string | null;
  image: string | null;
}) {
  return {
    id: user.id,
    name: user.name,
    ...(user.image ? { image: user.image } : {}),
  };
}

type SlimOwner = ReturnType<typeof slimOwner>;

function unique(ids: Array<string | null | undefined>): string[] {
  return [
    ...new Set(
      ids.filter((id): id is string => typeof id === "string" && id.length > 0),
    ),
  ];
}

const SLIM_DOCUMENT_COLUMNS = {
  id: true,
  name: true,
  pageCount: true,
  fileSize: true,
  downloadOnly: true,
  isArchived: true,
  viewCount: true,
  createdAt: true,
  updatedAt: true,
} as const;

async function loadSlimDocuments(
  actor: ApiActor,
  ids: string[],
): Promise<Map<string, ReturnType<typeof slimDocument>>> {
  const byId = new Map<string, ReturnType<typeof slimDocument>>();
  if (ids.length === 0) return byId;
  const rows = await db.query.document.findMany({
    columns: SLIM_DOCUMENT_COLUMNS,
    where: {
      id: { in: ids },
      organizationId: actor.organizationId,
      status: "active",
      deletedAt: { isNull: true },
    },
  });
  for (const row of rows) byId.set(row.id, slimDocument(row));
  return byId;
}

/** Embed the linked document/dataroom into each link entry (Detail/List). */
export async function expandLinkEmbeds<
  T extends Record<string, unknown> & {
    documentId?: string | null | undefined;
    dataroomId?: string | null | undefined;
  },
>(
  actor: ApiActor,
  entries: T[],
  expandItems: readonly string[],
): Promise<
  Array<T & { document?: SlimDocument | null; dataroom?: SlimDataroom | null }>
> {
  const wantDoc = expandItems.includes("document");
  const wantRoom = expandItems.includes("dataroom");
  const documentIds = wantDoc ? unique(entries.map((e) => e.documentId)) : [];
  const roomIds = wantRoom ? unique(entries.map((e) => e.dataroomId)) : [];

  const documentById = await loadSlimDocuments(actor, documentIds);

  const roomById = new Map<string, ReturnType<typeof slimDataroom>>();
  if (roomIds.length > 0) {
    const rows = await db.query.dataRoom.findMany({
      columns: {
        id: true,
        name: true,
        isArchived: true,
        enableQA: true,
        purposeType: true,
        createdAt: true,
        updatedAt: true,
      },
      where: {
        id: { in: roomIds },
        organizationId: actor.organizationId,
      },
    });
    for (const row of rows) roomById.set(row.id, slimDataroom(row));
  }

  return entries.map((entry) => ({
    ...entry,
    ...(wantDoc
      ? {
          document: entry.documentId
            ? (documentById.get(entry.documentId) ?? null)
            : null,
        }
      : {}),
    ...(wantRoom
      ? {
          dataroom: entry.dataroomId
            ? (roomById.get(entry.dataroomId) ?? null)
            : null,
        }
      : {}),
  }));
}

/** Scope via `document`: DocumentVersion has no organizationId. */
export async function expandDocumentEmbeds<
  T extends Record<string, unknown> & { id: string },
>(
  actor: ApiActor,
  entries: T[],
  expandItems: readonly string[],
): Promise<Array<T & { primaryVersion?: SlimPrimaryVersion | null }>> {
  if (!expandItems.includes("primaryVersion")) return entries;
  const ids = unique(entries.map((e) => e.id));
  const byDocument = new Map<string, SlimPrimaryVersion>();
  if (ids.length > 0) {
    const scopedDocs = await db.query.document.findMany({
      columns: { id: true },
      where: { id: { in: ids }, organizationId: actor.organizationId },
    });
    const scopedIds = scopedDocs.map((doc) => doc.id);
    if (scopedIds.length > 0) {
      const rows = await db.query.DocumentVersion.findMany({
        columns: {
          id: true,
          documentId: true,
          versionNumber: true,
          versionName: true,
          type: true,
          contentType: true,
          originalFileName: true,
          fileSize: true,
          pageCount: true,
          isPrimary: true,
          processingStatus: true,
          processingError: true,
          createdAt: true,
          updatedAt: true,
        },
        where: { documentId: { in: scopedIds }, isPrimary: true },
      });
      for (const row of rows) {
        byDocument.set(row.documentId, slimPrimaryVersion(row));
      }
    }
  }
  return entries.map((entry) => ({
    ...entry,
    primaryVersion: byDocument.get(entry.id) ?? null,
  }));
}

/** Embed the owning member for each dataroom entry (Detail/List). */
export async function expandDataroomEmbeds<
  T extends Record<string, unknown> & { id?: string | null | undefined },
>(
  actor: ApiActor,
  entries: T[],
  expandItems: readonly string[],
): Promise<Array<T & { owner?: SlimOwner | null }>> {
  if (!expandItems.includes("owner")) return entries;
  const roomColumns = await db.query.dataRoom.findMany({
    columns: { id: true, ownerId: true },
    where: {
      id: { in: unique(entries.map((e) => e.id)) },
      organizationId: actor.organizationId,
    },
  });
  const ownerByRoom = new Map<string, string>();
  const ownerIds = new Set<string>();
  for (const room of roomColumns) {
    ownerByRoom.set(room.id, room.ownerId);
    ownerIds.add(room.ownerId);
  }
  const users = ownerIds.size
    ? await db.query.User.findMany({
        columns: { id: true, name: true, image: true },
        where: { id: { in: [...ownerIds] } },
      })
    : [];
  const userById = new Map(users.map((u) => [u.id, u]));
  return entries.map((entry) => {
    const ownerId = entry.id ? ownerByRoom.get(entry.id) : undefined;
    const user = ownerId ? userById.get(ownerId) : undefined;
    return {
      ...entry,
      owner: user ? slimOwner(user) : null,
    };
  });
}

/** Embed the ranked document into each most-visited analytics row. */
export async function expandMostVisitedDocEmbeds<
  T extends Record<string, unknown> & {
    documentId?: string | null | undefined;
  },
>(
  actor: ApiActor,
  entries: T[],
  expandItems: readonly string[],
): Promise<Array<T & { document?: SlimDocument | null }>> {
  if (!expandItems.includes("document")) return entries;
  const ids = unique(entries.map((e) => e.documentId));
  const byId = await loadSlimDocuments(actor, ids);
  return entries.map((entry) => ({
    ...entry,
    document: entry.documentId ? (byId.get(entry.documentId) ?? null) : null,
  }));
}
