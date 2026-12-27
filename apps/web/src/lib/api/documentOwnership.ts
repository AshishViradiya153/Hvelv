import {
  existsLibraryPlacement,
  hasLibraryPlacement,
  libraryPlacedDocIds,
} from "@/features/content/server/nodes/service/helpers/libraryPlacement";

import "server-only";

import { cache } from "react";

import {
  and,
  db,
  eq,
  exists,
  inArray,
  ne,
  notExists,
  sql,
  type DbOrTx,
  type SQL,
} from "@hvelv/db";
import { dataRoomExcludedMember, document, node } from "@hvelv/db/schema";

// admin/owner → owner → LIBRARY node → linked room (not excluded) → else 404

import { contentScopeForRole, isAdmin } from "@/features/auth/shared/roles";
import { isDocumentVisibleToActor } from "@/features/datarooms/shared/documentVisibility";
import type {
  DocumentAccessRecord,
  OrganizationContext,
} from "@/lib/api/context";
import { ApiError } from "@/lib/api/errors";
import { andAll, orAll } from "@/lib/db/sqlPredicates";

const NOT_FOUND = "Document not found";

/** Minimal context for document ACL helpers (session or API-key actor). */
export type DocumentAccessContext = Pick<
  OrganizationContext,
  "organizationId" | "userId" | "role"
>;

export type DocumentAclFields = {
  ownerId: string | null;
};

type DocumentAccessInput = {
  organizationId: string;
  documentId: string;
  userId?: string | null | undefined;
  scope: "ALL" | "SHARED";
  document?: DocumentAclFields | undefined;
  dbOrTx?: DbOrTx | undefined;
};

function linkedRoomAccess(
  dbOrTx: DbOrTx,
  documentId: string,
  userId: string,
  organizationId: string,
  status: "active" | "trashed" = "active",
) {
  return dbOrTx
    .select({ one: sql`1` })
    .from(node)
    .where(
      and(
        eq(node.documentId, documentId),
        eq(node.organizationId, organizationId),
        eq(node.spaceType, "DATAROOM"),
        eq(node.nodeType, "DOCUMENT"),
        eq(node.status, status),
        notExists(
          dbOrTx
            .select({ one: sql`1` })
            .from(dataRoomExcludedMember)
            .where(
              and(
                eq(dataRoomExcludedMember.dataRoomId, node.dataRoomId),
                eq(dataRoomExcludedMember.userId, userId),
              ),
            ),
        ),
      ),
    )
    .limit(1);
}

export function documentMemberAccessSql(
  userId: string,
  organizationId: string,
): SQL {
  return orAll(
    eq(document.ownerId, userId),
    existsLibraryPlacement(document.id, "active", organizationId),
    exists(
      db
        .select({ one: sql`1` })
        .from(node)
        .where(
          and(
            eq(node.documentId, document.id),
            eq(node.organizationId, organizationId),
            eq(node.spaceType, "DATAROOM"),
            eq(node.nodeType, "DOCUMENT"),
            eq(node.status, "active"),
            notExists(
              db
                .select({ one: sql`1` })
                .from(dataRoomExcludedMember)
                .where(
                  and(
                    eq(dataRoomExcludedMember.dataRoomId, node.dataRoomId),
                    eq(dataRoomExcludedMember.userId, userId),
                  ),
                ),
            ),
          ),
        ),
    ),
  );
}

/** True when the doc has only PERSONAL placements at the given status (`any` = all). */
async function personalOnlyPlacement(
  dbOrTx: DbOrTx,
  documentId: string,
  organizationId: string,
  status: "active" | "trashed" | "any" = "active",
): Promise<boolean> {
  const rows = await dbOrTx
    .select({ spaceType: node.spaceType })
    .from(node)
    .where(
      and(
        eq(node.documentId, documentId),
        eq(node.organizationId, organizationId),
        eq(node.nodeType, "DOCUMENT"),
        ...(status === "any" ? [] : [eq(node.status, status)]),
      ),
    );
  if (rows.length === 0) return false;
  const hasPersonal = rows.some((row) => row.spaceType === "PERSONAL");
  const hasShared = rows.some((row) => row.spaceType !== "PERSONAL");
  return hasPersonal && !hasShared;
}

/** SQL predicate: docs that are private to another member are never visible. */
export function personalVisibilitySql(
  userId: string,
  organizationId: string,
): SQL {
  return orAll(
    eq(document.ownerId, userId),
    notPersonalOnlySql(db, organizationId),
  );
}

async function hasOwnerPlacement(
  dbOrTx: DbOrTx,
  documentId: string,
  ownerId: string,
  organizationId: string,
  status: "active" | "trashed" | "any" = "active",
): Promise<boolean> {
  const rows = await dbOrTx
    .select({ id: node.id })
    .from(node)
    .where(
      and(
        eq(node.documentId, documentId),
        eq(node.organizationId, organizationId),
        eq(node.spaceType, "PERSONAL"),
        eq(node.ownerId, ownerId),
        eq(node.nodeType, "DOCUMENT"),
        ...(status === "any" ? [] : [eq(node.status, status)]),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

/** Batch form of hasOwnerPlacement: documents with the owner's PERSONAL node. */
export async function ownerPlacedDocumentIds(
  dbOrTx: DbOrTx,
  documentIds: string[],
  ownerId: string,
  organizationId: string,
  opts?: { placementStatus?: "active" | "any" | undefined },
): Promise<Set<string>> {
  if (documentIds.length === 0) return new Set();
  const rows = await dbOrTx
    .select({ documentId: node.documentId })
    .from(node)
    .where(
      and(
        inArray(node.documentId, documentIds),
        eq(node.organizationId, organizationId),
        eq(node.spaceType, "PERSONAL"),
        eq(node.ownerId, ownerId),
        eq(node.nodeType, "DOCUMENT"),
        ...(opts?.placementStatus === "any" ? [] : [eq(node.status, "active")]),
      ),
    );
  const owned = new Set<string>();
  for (const row of rows) {
    if (row.documentId) owned.add(row.documentId);
  }
  return owned;
}

/** True when the doc is active only in a personal space for `documentId`. */
export function personalOnlySql(
  organizationId: string,
  callerUserId: string,
  documentId: SQL,
): SQL {
  return sql`exists (
    select 1
    from node pn
    where pn."documentId" = ${documentId}
      and pn."organizationId" = ${organizationId}
      and pn."spaceType" = 'PERSONAL'
      and pn."nodeType" = 'DOCUMENT'
      and pn."status" = 'active'
      and not exists (
        select 1
        from node sn
        where sn."documentId" = ${documentId}
          and sn."organizationId" = ${organizationId}
          and sn."spaceType" <> 'PERSONAL'
          and sn."nodeType" = 'DOCUMENT'
          and sn."status" = 'active'
      )
      and not exists (
        select 1
        from node qn
        where qn."documentId" = ${documentId}
          and qn."organizationId" = ${organizationId}
          and qn."spaceType" = 'PERSONAL'
          and qn."ownerId" = ${callerUserId}
          and qn."nodeType" = 'DOCUMENT'
          and qn."status" = 'active'
      )
  )`;
}

/** Not personal-only: no active PERSONAL placement, or ≥1 active shared placement.
 * Client-bound, so it stays correct inside transactions. */
export function notPersonalOnlySql(
  client: DbOrTx,
  organizationId: string,
): SQL {
  return orAll(
    notExists(
      client
        .select({ one: sql`1` })
        .from(node)
        .where(
          and(
            eq(node.documentId, document.id),
            eq(node.organizationId, organizationId),
            eq(node.spaceType, "PERSONAL"),
            eq(node.nodeType, "DOCUMENT"),
            eq(node.status, "active"),
          ),
        ),
    ),
    exists(
      client
        .select({ one: sql`1` })
        .from(node)
        .where(
          and(
            eq(node.documentId, document.id),
            eq(node.organizationId, organizationId),
            ne(node.spaceType, "PERSONAL"),
            eq(node.nodeType, "DOCUMENT"),
            eq(node.status, "active"),
          ),
        ),
    ),
  );
}

/** Ids of docs that are active only in a personal space. */
export async function personalOnlyDocumentIds(
  dbOrTx: DbOrTx,
  documentIds: string[],
  organizationId: string,
  opts?: { placementStatus?: "active" | "any" | undefined },
): Promise<Set<string>> {
  if (documentIds.length === 0) return new Set();
  const rows = await dbOrTx
    .select({ documentId: node.documentId, spaceType: node.spaceType })
    .from(node)
    .where(
      and(
        inArray(node.documentId, documentIds),
        eq(node.nodeType, "DOCUMENT"),
        ...(opts?.placementStatus === "any" ? [] : [eq(node.status, "active")]),
        ...(organizationId ? [eq(node.organizationId, organizationId)] : []),
      ),
    );
  const hasPersonal = new Set<string>();
  const hasShared = new Set<string>();
  for (const row of rows) {
    if (!row.documentId) continue;
    if (row.spaceType === "PERSONAL") hasPersonal.add(row.documentId);
    else hasShared.add(row.documentId);
  }
  return new Set(
    [...hasPersonal].filter((documentId) => !hasShared.has(documentId)),
  );
}

export async function isDocumentAccessible(
  params: DocumentAccessInput,
): Promise<boolean> {
  if (!params.userId) return false;

  const dbOrTx = params.dbOrTx ?? db;

  const doc =
    params.document ??
    (await dbOrTx.query.document.findFirst({
      columns: { ownerId: true },
      where: { id: params.documentId, organizationId: params.organizationId },
    }));

  if (!doc) return false;

  const personalOnly = await personalOnlyPlacement(
    dbOrTx,
    params.documentId,
    params.organizationId,
  );
  const personalOwned = personalOnly
    ? await hasOwnerPlacement(
        dbOrTx,
        params.documentId,
        params.userId,
        params.organizationId,
      )
    : false;
  // without them, so load lazily to keep those paths at a single query.
  let inLibrary = false;
  let linkedRoom = false;
  if (
    !personalOnly &&
    doc.ownerId !== params.userId &&
    params.scope === "SHARED"
  ) {
    const [libraryPlacement, linked] = await Promise.all([
      hasLibraryPlacement(dbOrTx, params.documentId, {
        organizationId: params.organizationId,
      }),
      linkedRoomAccess(
        dbOrTx,
        params.documentId,
        params.userId,
        params.organizationId,
      ),
    ]);
    inLibrary = libraryPlacement;
    linkedRoom = linked.length > 0;
  }

  return isDocumentVisibleToActor({
    personalOnly,
    personalOwned,
    ownerId: doc.ownerId,
    userId: params.userId,
    scope: params.scope,
    inLibrary,
    linkedRoom,
  });
}

export async function assertDocumentAccess(
  organizationId: string,
  documentId: string,
  context?: {
    userId?: string | null | undefined;
    scope: "ALL" | "SHARED";
    document?: DocumentAclFields | undefined;
    dbOrTx?: DbOrTx | undefined;
  },
): Promise<void> {
  const ok = await isDocumentAccessible({
    organizationId,
    documentId,
    userId: context?.userId ?? null,
    scope: context?.scope ?? "SHARED",
    document: context?.document,
    dbOrTx: context?.dbOrTx,
  });
  if (!ok) {
    throw new ApiError({ code: "not_found", message: NOT_FOUND });
  }
}

/** `?space=personal` skips a route permission, so prove the target is
 *  personal-only and the caller's: any shared placement means team content
 *  (mirrors previewAccess ownsPersonalOnlyPlacements). */
export async function assertPersonalDownloadOwnership(input: {
  organizationId: string;
  userId: string;
  documentId: string;
}): Promise<void> {
  const personalOnly = await personalOnlyPlacement(
    db,
    input.documentId,
    input.organizationId,
  );
  const owned =
    personalOnly &&
    (await hasOwnerPlacement(
      db,
      input.documentId,
      input.userId,
      input.organizationId,
    ));
  if (!owned) {
    throw new ApiError({ code: "not_found", message: NOT_FOUND });
  }
}

/** Shared row lookup for both resolvers; `includeTrashed` opts into trash-first flows. */
async function findDocumentRow(
  context: DocumentAccessContext,
  documentId: string,
  includeTrashed: boolean,
): Promise<DocumentAccessRecord> {
  const row = await db.query.document.findFirst({
    columns: {
      id: true,
      name: true,
      ownerId: true,
      isAgreement: true,
      isArchived: true,
    },
    where: {
      id: documentId,
      organizationId: context.organizationId,
      ...(includeTrashed ? {} : { status: "active" as const }),
    },
  });
  if (!row) {
    throw new ApiError({ code: "not_found", message: NOT_FOUND });
  }
  return row;
}

/** ACL row for the gate; hydrate in handlers. */
async function loadDocumentForAccess(
  context: DocumentAccessContext,
  documentId: string,
): Promise<DocumentAccessRecord> {
  const row = await findDocumentRow(context, documentId, false);

  await assertDocumentAccess(context.organizationId, documentId, {
    userId: context.userId,
    scope: contentScopeForRole(context.role),
    document: row,
  });

  return row;
}

/** Restore targets trashed docs; access mirrors who could have trashed them. */
export async function resolveTrashedDoc(
  context: DocumentAccessContext,
  documentId: string,
): Promise<DocumentAccessRecord> {
  // One read supplies both the ACL row and the status branch; a second query
  // for status would fetch the same unchanged row.
  const row = await db.query.document.findFirst({
    columns: {
      id: true,
      name: true,
      ownerId: true,
      isAgreement: true,
      isArchived: true,
      status: true,
      deletedAt: true,
    },
    where: { id: documentId, organizationId: context.organizationId },
  });
  if (!row) {
    throw new ApiError({ code: "not_found", message: NOT_FOUND });
  }
  const isTrashed = row.status !== "active" || row.deletedAt != null;
  if (!isTrashed) {
    await assertDocumentAccess(context.organizationId, documentId, {
      userId: context.userId,
      scope: contentScopeForRole(context.role),
      document: row,
    });
    return row;
  }

  const anyPlacement = await db.query.node.findFirst({
    columns: { id: true },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.documentId, documentId),
          eq(t.organizationId, context.organizationId),
          eq(t.nodeType, "DOCUMENT"),
        ),
    },
  });
  if (!anyPlacement) {
    throw new ApiError({ code: "not_found", message: NOT_FOUND });
  }

  // Personal-only is evaluated over placements of ANY status: mixed states (concurrent restore/create,
  // legacy data) must fail closed, or personal docs leak to ALL-scope.
  if (
    await personalOnlyPlacement(db, documentId, context.organizationId, "any")
  ) {
    const ownerPlacement = await hasOwnerPlacement(
      db,
      documentId,
      context.userId,
      context.organizationId,
      "any",
    );
    if (!ownerPlacement) {
      throw new ApiError({ code: "not_found", message: NOT_FOUND });
    }
    return row;
  }

  const isPrivileged = isAdmin(context.role) || row.ownerId === context.userId;
  if (!isPrivileged) {
    const [library, linked] = await Promise.all([
      db.query.node.findFirst({
        columns: { id: true },
        where: {
          RAW: (t) =>
            andAll(
              eq(t.documentId, documentId),
              eq(t.organizationId, context.organizationId),
              eq(t.spaceType, "LIBRARY"),
              eq(t.nodeType, "DOCUMENT"),
              eq(t.status, "trashed"),
            ),
        },
      }),
      linkedRoomAccess(
        db,
        documentId,
        context.userId,
        context.organizationId,
        "trashed",
      ),
    ]);
    if (!library && linked.length === 0) {
      throw new ApiError({ code: "not_found", message: NOT_FOUND });
    }
  }

  return row;
}

export const resolveDocumentForAccess = cache(loadDocumentForAccess);

async function findOrgDocumentsByIds(ids: string[], organizationId: string) {
  return db.query.document.findMany({
    columns: { id: true, ownerId: true },
    where: {
      id: { in: ids },
      organizationId,
    },
  });
}

/** Minimal actor shape the accessibility filter reads (session or API-key actor). */
export type AccessibleDocumentsActor = {
  userId: string;
  organizationId: string;
  role: "owner" | "admin" | "member";
};

export async function filterAccessibleDocuments(
  context: AccessibleDocumentsActor,
  documentIds: string[],
): Promise<Set<string>> {
  const ids = [...new Set(documentIds.filter(Boolean))];
  const accessible = new Set<string>();
  if (ids.length === 0) return accessible;

  const { userId, role } = context;
  const docs = await findOrgDocumentsByIds(ids, context.organizationId);

  // Match the single-document gate: a personal-only placement is visible only
  // through the caller's own PERSONAL node, never via document.ownerId alone.
  const personalOnly = await personalOnlyDocumentIds(
    db,
    docs.map((row) => row.id),
    context.organizationId,
  );
  const personalOwned = await ownerPlacedDocumentIds(
    db,
    docs.filter((doc) => personalOnly.has(doc.id)).map((doc) => doc.id),
    userId,
    context.organizationId,
  );
  const isVisible = (
    doc: (typeof docs)[number],
    placements: { inLibrary: boolean; linkedRoom: boolean },
  ) =>
    isDocumentVisibleToActor({
      personalOnly: personalOnly.has(doc.id),
      personalOwned: personalOwned.has(doc.id),
      ownerId: doc.ownerId,
      userId,
      scope: contentScopeForRole(role),
      ...placements,
    });

  if (role !== "member") {
    for (const doc of docs) {
      if (isVisible(doc, { inLibrary: false, linkedRoom: false })) {
        accessible.add(doc.id);
      }
    }
    return accessible;
  }

  const inLibrary = await libraryPlacedDocIds(
    db,
    docs.map((docRow) => docRow.id),
    { organizationId: context.organizationId },
  );
  const roomCheck: string[] = [];
  for (const doc of docs) {
    if (
      isVisible(doc, { inLibrary: inLibrary.has(doc.id), linkedRoom: false })
    ) {
      accessible.add(doc.id);
    } else {
      roomCheck.push(doc.id);
    }
  }
  if (roomCheck.length === 0) return accessible;

  const linked = await db
    .select({ documentId: node.documentId })
    .from(node)
    .where(
      and(
        inArray(node.documentId, roomCheck),
        eq(node.organizationId, context.organizationId),
        eq(node.spaceType, "DATAROOM"),
        eq(node.nodeType, "DOCUMENT"),
        eq(node.status, "active"),
        notExists(
          db
            .select({ one: sql`1` })
            .from(dataRoomExcludedMember)
            .where(
              and(
                eq(dataRoomExcludedMember.dataRoomId, node.dataRoomId),
                eq(dataRoomExcludedMember.userId, userId),
              ),
            ),
        ),
      ),
    );
  for (const row of linked) {
    if (row.documentId) accessible.add(row.documentId);
  }

  return accessible;
}
