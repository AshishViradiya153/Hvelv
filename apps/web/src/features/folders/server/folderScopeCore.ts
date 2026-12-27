import "server-only";

import { db, eq, isNull, ne, type TxClient } from "@hvelv/db";
import { node, nodeTag } from "@hvelv/db/schema";
import { MAX_TAGS_PER_ENTITY } from "@hvelv/shared/api/schemas/v1-writes";

import { lockTagsTx } from "@/features/tags/server";
import type { FolderDbStatus } from "@/lib/constants";
import { andAll } from "@/lib/db/sqlPredicates";
import type { Dispatch } from "@/lib/webhooks/buildDispatch";
import {
  buildObjectDispatch,
  type ObjectDispatchSubject,
} from "@/lib/webhooks/objectDispatch";

export type FolderScope =
  | { spaceType: "LIBRARY"; organizationId: string }
  | {
      spaceType: "DATAROOM";
      organizationId: string;
      dataRoomId: string;
    };

export type FolderDedupeMode = "reject" | "auto-rename";

export type FolderError =
  | "not_found"
  | "parent_not_found"
  | "conflict"
  | "too_many_similar"
  | "reserve_failed"
  | "move_into_self"
  | "move_into_subfolder"
  | "invalid_placement"
  | "limit_exceeded"
  | "failed";

export type FolderOutcome<T> =
  { ok: true; data: T } | { ok: false; error: FolderError };

export interface FolderNodeRecord {
  id: string;
  name: string;
  parentId: string | null;
  organizationId: string;
  dataRoomId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const FOLDER_RECORD_COLUMNS = {
  id: true,
  name: true,
  parentId: true,
  organizationId: true,
  dataRoomId: true,
  createdAt: true,
  updatedAt: true,
} as const;

function scopeConds(scope: FolderScope, t: typeof node) {
  return [
    eq(t.organizationId, scope.organizationId),
    eq(t.spaceType, scope.spaceType),
    ...(scope.spaceType === "DATAROOM"
      ? [eq(t.dataRoomId, scope.dataRoomId)]
      : []),
  ];
}

export interface FolderCreateParams {
  ownerId: string;
  name: string;
  parentId: string | null;
  status?: FolderDbStatus | undefined;
  tags?: string[] | undefined;
  dedupe: FolderDedupeMode;
  beforeNodeId?: string | null | undefined;
  afterNodeId?: string | null | undefined;
  intoSectionId?: string | null | undefined;
  userId?: string | null | undefined;
}

export interface FolderCreateHooks {
  /** Placement gate evaluated before the parent check (library rejects sections). */
  assertPlacement?: (
    intoSectionId: string | null | undefined,
  ) => FolderError | null;
  /** Runs first inside the tx; returning an error aborts with that outcome. */
  beforeTx: (tx: TxClient) => Promise<FolderError | null>;
  /** Runs after insert, same tx (dataroom new-content seeding). */
  afterCreate?: (
    tx: TxClient,
    createdId: string,
    parentId: string | null,
  ) => Promise<void>;
}

export async function createFolderInScope(
  scope: FolderScope,
  params: FolderCreateParams,
  hooks: FolderCreateHooks,
): Promise<
  FolderOutcome<{ folder: FolderNodeRecord; dispatch: Dispatch | null }>
> {
  const { organizationId } = scope;
  const { ownerId, name, parentId, tags: rawTags, dedupe } = params;
  const tags = rawTags ? [...new Set(rawTags)] : rawTags;
  if (tags && tags.length > MAX_TAGS_PER_ENTITY) {
    return { ok: false, error: "failed" };
  }
  const status = params.status ?? "active";

  const placementError = hooks.assertPlacement?.(params.intoSectionId);
  if (placementError) {
    return { ok: false, error: placementError };
  }

  if (parentId) {
    const parent = await db.query.node.findFirst({
      columns: { id: true },
      where: {
        RAW: (t) =>
          andAll(
            ...scopeConds(scope, t),
            eq(t.id, parentId),
            eq(t.nodeType, "FOLDER"),
            eq(t.status, status),
          ),
      },
    });
    if (!parent) {
      return { ok: false, error: "parent_not_found" };
    }
  }

  // reject: rely on createNode's nameKey claim (NodeNameConflictError).
  // auto-rename: uniqueness is type-agnostic, so count cross-type siblings.
  const finalName = name.trim();
  if (!finalName) {
    return { ok: false, error: "failed" };
  }

  try {
    const createdFolder = await db.transaction(async (tx) => {
      const beforeTxError = await hooks.beforeTx(tx);
      if (beforeTxError) {
        return { ok: false as const, error: beforeTxError };
      }
      if (tags && tags.length > 0) {
        const foundTags = new Set(await lockTagsTx(tx, organizationId, tags));
        if (tags.some((tagId) => !foundTags.has(tagId))) {
          return { ok: false as const, error: "failed" as const };
        }
      }
      const { createNode } = await import("@/features/content/server");
      const { lockNodeParents } = await import("@/features/content/server");
      if (dedupe === "auto-rename") {
        await lockNodeParents(tx, scope, [parentId]);
      }
      const createdId = await createNode(tx, {
        scope,
        nodeType: "FOLDER",
        parentId,
        name: finalName,
        status,
        actorId: ownerId,
        beforeNodeId: params.beforeNodeId,
        afterNodeId: params.afterNodeId,
        intoSectionId: params.intoSectionId,
        nameMode: dedupe === "auto-rename" ? "auto" : "reject",
      });
      if (tags && tags.length > 0) {
        await tx
          .insert(nodeTag)
          .values(tags.map((tagId) => ({ nodeId: createdId, tagId })));
      }
      await hooks.afterCreate?.(tx, createdId, parentId);
      const [created] = await tx.query.node.findMany({
        columns: FOLDER_RECORD_COLUMNS,
        where: { RAW: (t) => eq(t.id, createdId) },
        limit: 1,
      });
      if (!created) {
        throw new Error("Failed to create folder");
      }
      const dispatch = await buildObjectDispatch({
        tx,
        organizationId,
        object: "folder",
        action: "created",
        subject: { kind: "folder", id: created.id, name: created.name },
        userId: params.userId,
      });
      return {
        ok: true as const,
        data: { folder: created, dispatch },
      };
    });
    return createdFolder;
  } catch (e) {
    const { mapNodeWriteError } = await import("@/features/content/server");
    const mapped = mapNodeWriteError(e);
    if (mapped) return { ok: false, error: mapped };
    throw e;
  }
}

export async function moveFolderInScope(
  tx: TxClient,
  scope: FolderScope,
  params: {
    folderId: string;
    newParentId?: string | null | undefined;
    newName?: string | undefined;
    dedupe: FolderDedupeMode;
    userId?: string | null | undefined;
  },
): Promise<
  FolderOutcome<{
    folder: FolderNodeRecord;
    folderSubject: ObjectDispatchSubject | null;
    updatedFields: string[];
  }>
> {
  const { folderId, newName, dedupe } = params;

  const folder = await tx.query.node.findFirst({
    columns: FOLDER_RECORD_COLUMNS,
    where: {
      RAW: (t) =>
        andAll(
          ...scopeConds(scope, t),
          eq(t.id, folderId),
          eq(t.nodeType, "FOLDER"),
          eq(t.status, "active"),
        ),
    },
  });

  if (!folder) {
    return { ok: false, error: "not_found" };
  }

  const newParentId =
    params.newParentId === undefined ? folder.parentId : params.newParentId;

  if (newParentId) {
    if (newParentId === folder.id) {
      return { ok: false, error: "move_into_self" };
    }
    const parent = await tx.query.node.findFirst({
      columns: { id: true },
      where: {
        RAW: (t) =>
          andAll(
            ...scopeConds(scope, t),
            eq(t.id, newParentId),
            eq(t.nodeType, "FOLDER"),
            eq(t.status, "active"),
          ),
      },
    });
    if (!parent) {
      return { ok: false, error: "parent_not_found" };
    }
  }

  const { dedupeSiblingName } = await import("@/features/content/server");
  const { lockNodeParents } = await import("@/features/content/server");
  const { moveNode } = await import("@/features/content/server");
  const { renameNode } = await import("@/features/content/server");
  const { NodeCycleError } = await import("@/features/content/server");
  const { NodeNameConflictError } = await import("@/features/content/server");

  const baseName = newName !== undefined ? newName.trim() : folder.name;
  // Lock source+target parents BEFORE the sibling snapshot: auto-rename
  // picks from this list, and a concurrent create at the target between
  // snapshot and rename would surface as a spurious conflict.
  await lockNodeParents(tx, scope, [folder.parentId, newParentId]);
  const siblingsAtTarget = await tx.query.node.findMany({
    columns: { name: true },
    where: {
      RAW: (t) =>
        andAll(
          ...scopeConds(scope, t),
          eq(t.status, "active"),
          newParentId ? eq(t.parentId, newParentId) : isNull(t.parentId),
          ne(t.id, folderId),
        ),
    },
  });
  const deduped = dedupeSiblingName(
    siblingsAtTarget.map((s) => s.name),
    baseName,
    dedupe,
  );
  if (!deduped.ok) {
    return deduped;
  }
  const finalName = deduped.name;

  try {
    if (newParentId !== folder.parentId) {
      await moveNode(tx, { nodeId: folderId, parentId: newParentId });
    }

    if (newName !== undefined && finalName !== folder.name) {
      await renameNode(tx, {
        nodeId: folderId,
        name: finalName,
        overridden: true,
      });
    }
  } catch (e) {
    if (e instanceof NodeNameConflictError) {
      return { ok: false, error: "conflict" };
    }
    if (e instanceof NodeCycleError) {
      // Self-moves are rejected before this try-block; any cycle error here
      // is a move-into-descendant.
      return { ok: false, error: "move_into_subfolder" };
    }
    throw e;
  }

  const [updated] = await tx.query.node.findMany({
    columns: FOLDER_RECORD_COLUMNS,
    where: { RAW: (t) => eq(t.id, folderId) },
    limit: 1,
  });

  if (!updated) {
    return { ok: false, error: "not_found" };
  }

  const updatedFields: string[] = [];
  if (folder.name !== updated.name) updatedFields.push("name");
  if ((folder.parentId ?? null) !== (updated.parentId ?? null)) {
    updatedFields.push("parentId");
  }
  // Subject only (no dispatch): callers batch-build dispatches per operation.
  const folderSubject: ObjectDispatchSubject | null =
    updatedFields.length === 0
      ? null
      : { kind: "folder", id: updated.id, name: updated.name };

  return { ok: true, data: { folder: updated, folderSubject, updatedFields } };
}
