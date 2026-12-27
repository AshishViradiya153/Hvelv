import { defined } from "@/lib/defined";

import "server-only";

import { asc, db, desc, eq, isNull } from "@hvelv/db";
import { node } from "@hvelv/db/schema";
import { clampListPerPage } from "@hvelv/shared/lib/listParams";

import {
  assertDataroomAllowed,
  assertListDataroomScope,
  assertNotLinkScoped,
  dataroomAllowed,
  type ApiActor,
} from "@/features/auth/server";
import { featureAllowed } from "@/features/billing/server";
import {
  lockNodeParents,
  NodeRestoreMissingError,
} from "@/features/content/server";
import { dataroomAccessErrors } from "@/features/datarooms/server";
import { createDataroomFolderCore } from "@/features/folders/server/dataroomFolderCrud";
import {
  AgreementTrashBlockedError,
  createFolderCore,
  moveFolderCore,
  restoreFolderTreeCore,
  RestoreParentMissingError,
  trashFolderTreeCore,
} from "@/features/folders/server/folderCrud";
import { keysetCondition, type CursorPosition } from "@/lib/api/cursorPage";
import { ApiError } from "@/lib/api/errors";
import { roomVisibleToActor } from "@/lib/api/roomExclusion";
import { claimRowVersion, VERSIONED } from "@/lib/api/rowVersion";
import { andAll } from "@/lib/db/sqlPredicates";
import {
  buildNodeDispatch,
  buildObjectDispatchBatch,
} from "@/lib/webhooks/objectDispatch";

export type ListFoldersFilters = {
  parentId?: string | null | undefined;
  dataroomId?: string | undefined;
  /** Rows to read: the page size plus one, so the caller can tell more exist. */
  take: number;
  after?: CursorPosition | undefined;
  /** Backward window: rows strictly newer than this position. */
  before?: CursorPosition | undefined;
  order?: "asc" | "desc" | undefined;
};
export interface Folder {
  id: string;
  name: string;
  parentId: string | null;
  dataroomId: string | null;
  /** Placement space; personal folders surface here by owner match only. */
  space: "LIBRARY" | "PERSONAL" | "DATAROOM";
  createdAt: Date;
  updatedAt: Date;
}
export type CreateFolderInput = {
  name: string;
  parentId?: string | null | undefined;
  dataroomId?: string | null | undefined;
  beforeNodeId?: string | null | undefined;
  afterNodeId?: string | null | undefined;
  intoSectionId?: string | null | undefined;
};
/** LIBRARY only; room-scoped keys get 404 so existence is not confirmed. */
function assertLibraryWriteScope(actor: ApiActor): void {
  if (actor.dataroomIds) {
    throw new ApiError({ code: "not_found", message: "Folder not found" });
  }
}
function mapFolderError(error: string): never {
  switch (error) {
    case "parent_not_found":
      throw new ApiError({
        code: "not_found",
        message: "Parent folder not found",
      });
    case "conflict":
      throw new ApiError({
        code: "conflict",
        message: "A folder with this name already exists here",
      });
    case "not_found":
      throw new ApiError({ code: "not_found", message: "Folder not found" });
    case "move_into_self":
      throw new ApiError({
        code: "bad_request",
        message: "A folder cannot be moved into itself",
      });
    case "move_into_subfolder":
      throw new ApiError({
        code: "bad_request",
        message: "A folder cannot be moved into one of its subfolders",
      });
    case "too_many_similar":
      throw new ApiError({
        code: "conflict",
        message: "Too many folders with similar names here",
      });
    case "limit_exceeded":
      throw new ApiError({
        code: "exceeded_limit",
        message: "Folder limit reached. Upgrade to create more.",
      });
    case "reserve_failed":
    case "failed":
      throw new ApiError({
        code: "internal_server_error",
        message: "Folder operation failed",
      });
    default:
      throw new ApiError({
        code: "bad_request",
        message: "Folder operation failed",
      });
  }
}
function folderListWhere(
  actor: ApiActor,
  filters: Pick<ListFoldersFilters, "parentId" | "dataroomId">,
) {
  const roomId = filters.dataroomId ?? null;
  return andAll(
    eq(node.organizationId, actor.organizationId),
    eq(node.nodeType, "FOLDER"),
    eq(node.status, "active"),
    // visibility (roomVisibleToActor) and the room tree does not owner-filter.

    roomId
      ? andAll(eq(node.spaceType, "DATAROOM"), eq(node.dataRoomId, roomId))
      : andAll(eq(node.spaceType, "LIBRARY"), isNull(node.dataRoomId)),
    ...(filters.parentId === undefined
      ? []
      : [
          filters.parentId === null
            ? isNull(node.parentId)
            : eq(node.parentId, filters.parentId),
        ]),
  );
}

/** Exact count for `?includeTotal=true`; same guards and predicate as the list. */
export async function countFolders(
  actor: ApiActor,
  filters: Pick<ListFoldersFilters, "parentId" | "dataroomId">,
): Promise<number> {
  if (actor.dataroomIds && actor.dataroomIds.length === 0) {
    return 0;
  }
  assertListDataroomScope(
    actor,
    filters.dataroomId,
    "Link-scoped keys cannot list folders",
  );
  if (
    filters.dataroomId &&
    !(await roomVisibleToActor(filters.dataroomId, actor))
  ) {
    return 0;
  }
  return db.$count(node, folderListWhere(actor, filters));
}

export async function listFolders(
  actor: ApiActor,
  filters: ListFoldersFilters,
): Promise<Folder[]> {
  if (actor.dataroomIds && actor.dataroomIds.length === 0) {
    return [];
  }
  assertListDataroomScope(
    actor,
    filters.dataroomId,
    "Link-scoped keys cannot list folders",
  );
  if (
    filters.dataroomId &&
    !(await roomVisibleToActor(filters.dataroomId, actor))
  ) {
    return [];
  }
  const where = andAll(
    folderListWhere(actor, filters),
    ...((filters.after ?? filters.before)
      ? [
          keysetCondition(
            node.createdAt,
            node.id,
            (filters.after ?? filters.before) as CursorPosition,
            filters.order === "asc" ? "asc" : "desc",
          ),
        ]
      : []),
  );
  const rows = await db
    .select({
      id: node.id,
      name: node.name,
      parentId: node.parentId,
      dataRoomId: node.dataRoomId,
      spaceType: node.spaceType,
      createdAt: node.createdAt,
      updatedAt: node.updatedAt,
    })
    .from(node)
    .where(where)
    .orderBy(
      ...((filters.order ?? "desc") === "asc"
        ? [asc(node.createdAt), asc(node.id)]
        : [desc(node.createdAt), desc(node.id)]),
    )
    .limit(
      clampListPerPage(filters.take, { defaultPerPage: 25, maxPerPage: 101 }),
    );
  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    parentId: row.parentId,
    dataroomId: row.dataRoomId,
    space: row.spaceType,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  }));
}
export async function findFolder(
  actor: ApiActor,
  id: string,
): Promise<Folder | null> {
  if (actor.linkIds) return null;
  const row = await db.query.node.findFirst({
    columns: {
      id: true,
      name: true,
      parentId: true,
      dataRoomId: true,
      spaceType: true,
      ownerId: true,
      createdAt: true,
      updatedAt: true,
    },
    where: {
      id,
      organizationId: actor.organizationId,
      nodeType: "FOLDER",
      status: "active",
    },
  });
  if (!row) return null;
  if (row.spaceType === "PERSONAL" && row.ownerId !== actor.userId) {
    return null;
  }
  // below, matching the room tree (which does not owner-filter).
  if (actor.dataroomIds) {
    if (
      row.spaceType !== "DATAROOM" ||
      !dataroomAllowed(actor, row.dataRoomId)
    ) {
      return null;
    }
  }
  if (
    row.spaceType === "DATAROOM" &&
    row.dataRoomId &&
    !(await roomVisibleToActor(row.dataRoomId, actor))
  ) {
    return null;
  }
  return {
    id: row.id,
    name: row.name,
    parentId: row.parentId,
    dataroomId: row.dataRoomId,
    space: row.spaceType,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}
export async function createFolder(
  actor: ApiActor,
  input: CreateFolderInput,
): Promise<Folder> {
  assertNotLinkScoped(actor, "Link-scoped keys cannot create folders");
  const name = input.name.trim();
  if (!name) {
    throw new ApiError({ code: "bad_request", message: "Name is required" });
  }
  const parentId = input.parentId ?? null;
  if (input.dataroomId) {
    assertDataroomAllowed(actor, input.dataroomId);
    // Same rule as every room write: this org's room, not excluded (404,
    // no oracle), and not archived.
    const room = await dataroomAccessErrors(
      input.dataroomId,
      actor.organizationId,
      actor,
    );
    if (room.access) {
      throw new ApiError({ code: "not_found", message: "Not found" });
    }
    if (room.writable) {
      throw new ApiError({ code: "conflict", message: room.writable });
    }
    // Placement parity with the dashboard/REST room-folder paths: the
    // core supports ordering, so forward it instead of rejecting.
    const beforeNodeId = input.beforeNodeId?.trim() || undefined;
    const afterNodeId = input.afterNodeId?.trim() || undefined;
    const intoSectionId = input.intoSectionId?.trim() || undefined;
    const result = await createDataroomFolderCore({
      dataRoomId: input.dataroomId,
      organizationId: actor.organizationId,
      ownerId: actor.userId,
      name,
      parentId,
      dedupe: "reject",
      beforeNodeId,
      afterNodeId,
      intoSectionId,
      userId: actor.userId,
    });
    if (!result.ok) mapFolderError(result.error);
    const folder = result.data.folder;
    return {
      id: folder.id,
      name: folder.name,
      parentId: folder.parentId,
      dataroomId: folder.dataRoomId,
      space: "DATAROOM",
      createdAt: defined(folder.createdAt),
      updatedAt: defined(folder.updatedAt),
    };
  }
  if (actor.dataroomIds) {
    throw new ApiError({
      code: "bad_request",
      message: "Dataroom-scoped keys must pass dataroomId",
    });
  }
  const result = await createFolderCore({
    organizationId: actor.organizationId,
    ownerId: actor.userId,
    name,
    parentId,
    dedupe: "reject",
    beforeNodeId: input.beforeNodeId,
    afterNodeId: input.afterNodeId,
    intoSectionId: input.intoSectionId,
    userId: actor.userId,
  });
  if (!result.ok) mapFolderError(result.error);
  const folder = result.data.folder;
  return {
    id: folder.id,
    name: folder.name,
    parentId: folder.parentId,
    dataroomId: null,
    space: "LIBRARY",
    createdAt: folder.createdAt,
    updatedAt: folder.updatedAt,
  };
}
export type UpdateFolderInput = {
  name?: string | undefined;
  parentId?: string | null | undefined;
};
export async function updateFolder(
  actor: ApiActor,
  id: string,
  input: UpdateFolderInput,
  ifMatch?: number | null,
): Promise<Folder | null> {
  assertNotLinkScoped(actor, "Link-scoped keys cannot update folders");
  assertLibraryWriteScope(actor);
  if (input.name === undefined && input.parentId === undefined) {
    throw new ApiError({ code: "bad_request", message: "No fields to update" });
  }
  // Whitespace names must 400 here: moveFolderCore/renameNode would otherwise
  // throw a bare Error (500) on the empty trimmed name.
  if (input.name !== undefined && !input.name.trim()) {
    throw new ApiError({ code: "bad_request", message: "Name is required" });
  }
  const existing = await findFolder(actor, id);
  if (!existing) return null;
  if (existing.dataroomId) {
    throw new ApiError({
      code: "bad_request",
      message: "Use dataroom node APIs for dataroom folders",
    });
  }
  const result = await db.transaction(async (tx) => {
    // Canonical lock order (moveNode/trashNode): parent advisories BEFORE row
    // locks. claimRowVersion's FOR UPDATE must come after, or concurrent moves
    // holding the advisory deadlock against us.
    await lockNodeParents(
      tx,
      { spaceType: "LIBRARY", organizationId: actor.organizationId },
      [
        existing.parentId,
        input.parentId === undefined ? existing.parentId : input.parentId,
      ],
    );
    await claimRowVersion(
      tx,
      VERSIONED.folder,
      id,
      actor.organizationId,
      ifMatch,
    );
    const result = await moveFolderCore(tx, {
      organizationId: actor.organizationId,
      folderId: id,
      ...(input.parentId !== undefined ? { newParentId: input.parentId } : {}),
      ...(input.name !== undefined ? { newName: input.name } : {}),
      dedupe: "reject",
      userId: actor.userId,
    });
    if (!result.ok && result.error === "conflict") {
      mapFolderError(result.error);
    }
    if (result.ok && result.data.folderSubject) {
      await buildObjectDispatchBatch({
        tx,
        organizationId: actor.organizationId,
        object: "folder",
        action: "updated",
        subjects: [result.data.folderSubject],
        userId: actor.userId,
        updatedFields: result.data.updatedFields,
      });
    }
    return result;
  });
  if (!result.ok) mapFolderError(result.error);
  const folder = result.data.folder;
  return {
    id: folder.id,
    name: folder.name,
    parentId: folder.parentId,
    dataroomId: null,
    space: "LIBRARY",
    createdAt: folder.createdAt,
    updatedAt: folder.updatedAt,
  };
}
export async function trashFolder(
  actor: ApiActor,
  id: string,
  ifMatch?: number | null,
): Promise<{
  id: string;
  trashedFolderIds: string[];
} | null> {
  assertNotLinkScoped(actor, "Link-scoped keys cannot trash folders");
  assertLibraryWriteScope(actor);
  const row = await db.query.node.findFirst({
    columns: { id: true, name: true, parentId: true, ownerId: true },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.id, id),
          eq(t.organizationId, actor.organizationId),
          eq(t.spaceType, "LIBRARY"),
          eq(t.nodeType, "FOLDER"),
          eq(t.status, "active"),
        ),
    },
  });
  if (!row) return null;
  // Root-folder ownership doesn't cover collaborators' docs placed inside.
  let trashedFolderIds: string[] = [];
  try {
    await db.transaction(async (tx) => {
      // Parent advisory first, then the row lock (trashFolderTreeCore repeats
      // it; advisory locks are idempotent).
      await lockNodeParents(
        tx,
        { spaceType: "LIBRARY", organizationId: actor.organizationId },
        [row.parentId],
      );
      await claimRowVersion(
        tx,
        VERSIONED.folder,
        id,
        actor.organizationId,
        ifMatch,
      );
      trashedFolderIds = await trashFolderTreeCore(tx, {
        organizationId: actor.organizationId,
        folder: { ...row, actorId: actor.userId },
      });
      return buildNodeDispatch(tx, {
        organizationId: actor.organizationId,
        nodeId: row.id,
        action: "trashed",
        userId: actor.userId,
      });
    });
  } catch (error) {
    if (error instanceof AgreementTrashBlockedError) {
      throw new ApiError({ code: "conflict", message: error.message });
    }
    throw error;
  }
  return { id: row.id, trashedFolderIds };
}
export async function restoreFolder(
  actor: ApiActor,
  id: string,
): Promise<Folder | null> {
  assertNotLinkScoped(actor, "Link-scoped keys cannot restore folders");
  assertLibraryWriteScope(actor);
  if (!(await featureAllowed(actor.organizationId, "trashRecovery"))) {
    throw new ApiError({
      code: "exceeded_limit",
      message:
        "Restoring from trash requires Pro. Upgrade to restore items from trash.",
    });
  }
  const row = await db.query.node.findFirst({
    columns: {
      id: true,
      name: true,
      parentId: true,
      originalParentId: true,
      ownerId: true,
    },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.id, id),
          eq(t.organizationId, actor.organizationId),
          eq(t.spaceType, "LIBRARY"),
          eq(t.nodeType, "FOLDER"),
          eq(t.status, "trashed"),
        ),
    },
  });
  if (!row) return null;
  // Restoring re-exposes the whole subtree: every doc must be reachable too.
  const restoreParentId = row.originalParentId ?? row.parentId;
  if (restoreParentId) {
    const parentRow = await db.query.node.findFirst({
      columns: { id: true, status: true },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.id, restoreParentId),
            eq(t.organizationId, actor.organizationId),
            eq(t.spaceType, "LIBRARY"),
            eq(t.nodeType, "FOLDER"),
          ),
      },
    });
    if (!parentRow) {
      throw new ApiError({
        code: "conflict",
        message:
          "Cannot restore folder: its original location has been deleted. Please permanently delete it instead.",
      });
    }
    if (parentRow.status !== "active") {
      throw new ApiError({
        code: "conflict",
        message:
          "Cannot restore folder: its original location is in trash. Restore the parent folder first.",
      });
    }
  }
  let result: Awaited<ReturnType<typeof restoreFolderTreeCore>>;
  try {
    result = await db.transaction(async (tx) => {
      const restored = await restoreFolderTreeCore(tx, {
        organizationId: actor.organizationId,
        folderId: row.id,
        actorId: actor.userId,
      });
      if (restored.ok) {
        await buildNodeDispatch(tx, {
          organizationId: actor.organizationId,
          nodeId: row.id,
          action: "restored",
          userId: actor.userId,
        });
      }
      return restored;
    });
  } catch (error) {
    if (
      error instanceof RestoreParentMissingError ||
      error instanceof NodeRestoreMissingError
    ) {
      throw new ApiError({
        code: "conflict",
        message: error.message,
      });
    }
    throw error;
  }
  if (!result.ok) mapFolderError(result.error);
  const folder = result.data.folder;
  return {
    id: folder.id,
    name: folder.name,
    parentId: folder.parentId,
    dataroomId: null,
    space: "LIBRARY",
    createdAt: folder.createdAt,
    updatedAt: folder.updatedAt,
  };
}
