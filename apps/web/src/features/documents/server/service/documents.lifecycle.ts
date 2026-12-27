import "server-only";

import { and, db, eq, ilike, inArray, isNull, ne } from "@hvelv/db";
import { document, node, nodeTag } from "@hvelv/db/schema";
import { MAX_TAGS_PER_ENTITY } from "@hvelv/shared/api/schemas/v1-writes";
import { escapeLikePattern } from "@hvelv/shared/lib/escapeLike";

import { agreementTrashError } from "@/features/agreements/server";
import { assertNotLinkScoped, type ApiActor } from "@/features/auth/server";
import { assertDocumentUploadCap } from "@/features/billing/server";
import {
  existsLibraryPlacement,
  getDocument,
  hasLibraryPlacement,
} from "@/features/content/server";
import { revalidateOrgLinkData } from "@/features/links/server";
import { assertTagsInOrgTx } from "@/features/tags/server";
import { ApiError } from "@/lib/api/errors";
import { claimRowVersion, VERSIONED } from "@/lib/api/rowVersion";
import { resolveAuditUser, userActor } from "@/lib/audit/auditActor";
import { auditDocRenamedBulk } from "@/lib/audit/dataroomAdminAudit";
import { emitAudit } from "@/lib/audit/emitAudit";
import { isEffectiveDownloadOnly } from "@/lib/constants/fileTypes";
import { isUniqueViolation } from "@/lib/db/pgDriverError";
import { andAll } from "@/lib/db/sqlPredicates";
import { roomColumnInOrg } from "@/lib/db/tenancy";
import { defined } from "@/lib/defined";
import { withPreservedExt } from "@/lib/utils/file/fileNameParts";
import { type Dispatch } from "@/lib/webhooks/buildDispatch";
import { enqueueWebhooks } from "@/lib/webhooks/enqueue";
import {
  buildNodeDispatch,
  buildObjectDispatch,
} from "@/lib/webhooks/objectDispatch";

import {
  findDocument,
  type Document,
  type UpdateDocumentInput,
} from "./documents.service";

export type LifecycleActor = {
  organizationId: string;
  userId: string;
};

/** Library lifecycle has no room scope: one org-scoped audit row per mutation. */
async function emitLibraryLifecycleAudit(
  actor: LifecycleActor,
  action: "DATAROOM_DOCUMENT_TRASHED" | "DATAROOM_DOCUMENT_RESTORED",
  doc: { id: string; name: string },
): Promise<void> {
  const user = await resolveAuditUser(actor.userId);
  await emitAudit(
    {
      organizationId: actor.organizationId,
      dataroomId: "",
      action,
      actor: userActor(user),
      targets: [{ type: "document", id: doc.id, metadata: { name: doc.name } }],
    },
    "Library document lifecycle",
  );
}

/** Soft-trash a library document: trash LIBRARY placement nodes, close orphan room placements. */
export async function trashLibraryDocument(
  actor: LifecycleActor,
  documentId: string,
  ifMatch?: number | null,
): Promise<Dispatch[]> {
  const docRow = await db.query.document.findFirst({
    columns: { id: true, name: true, isAgreement: true },
    where: { id: documentId, organizationId: actor.organizationId },
  });
  if (!docRow) {
    throw new ApiError({ code: "not_found", message: "Document not found" });
  }
  const inLibrary = await hasLibraryPlacement(db, documentId, {
    organizationId: actor.organizationId,
  });
  if (!inLibrary) {
    throw new ApiError({ code: "not_found", message: "Document not found" });
  }
  const blocked = agreementTrashError([docRow]);
  if (blocked) {
    throw new ApiError({ code: "conflict", message: blocked });
  }
  // Advisories are taken before the document row lock everywhere else
  // (destroy/move); mirror that order so trash cannot invert it.
  const placementParents = await db.query.node.findMany({
    columns: { parentId: true },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.documentId, documentId),
          eq(t.organizationId, actor.organizationId),
          eq(t.spaceType, "LIBRARY"),
          eq(t.nodeType, "DOCUMENT"),
          eq(t.status, "active"),
        ),
    },
  });

  const dispatches: Dispatch[] = [];
  await db.transaction(async (tx) => {
    const { lockNodeParents, trashNode } =
      await import("@/features/content/server");
    await lockNodeParents(
      tx,
      { spaceType: "LIBRARY", organizationId: actor.organizationId },
      placementParents.map((n) => n.parentId ?? null),
    );
    await claimRowVersion(
      tx,
      VERSIONED.document,
      documentId,
      actor.organizationId,
      ifMatch,
    );
    // claimRowVersion no-ops without If-Match, so lock + recheck the
    // agreement guard under the lock (concurrent "make agreement" races).
    const [locked] = await tx
      .select({ isAgreement: document.isAgreement })
      .from(document)
      .where(
        and(
          eq(document.id, documentId),
          eq(document.organizationId, actor.organizationId),
        ),
      )
      .for("update");
    const lockedBlocked = agreementTrashError([
      { name: docRow.name, isAgreement: locked?.isAgreement ?? false },
    ]);
    if (lockedBlocked) {
      throw new ApiError({ code: "conflict", message: lockedBlocked });
    }
    const nodes = await tx.query.node.findMany({
      columns: { id: true },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.documentId, documentId),
            eq(t.organizationId, actor.organizationId),
            eq(t.spaceType, "LIBRARY"),
            eq(t.nodeType, "DOCUMENT"),
            eq(t.status, "active"),
          ),
      },
    });
    for (const n of nodes) {
      await trashNode(tx, { nodeId: n.id });
    }
    for (const n of nodes) {
      const dispatch = await buildNodeDispatch(tx, {
        organizationId: actor.organizationId,
        nodeId: n.id,
        action: "trashed",
        userId: actor.userId,
      });
      if (dispatch) dispatches.push(dispatch);
    }

    const { trashOrphanRoomDocs } = await import("@/features/datarooms/server");
    await trashOrphanRoomDocs(actor.organizationId, [documentId], tx);
  });
  await emitLibraryLifecycleAudit(actor, "DATAROOM_DOCUMENT_TRASHED", docRow);
  // Cached link payloads embed document status: stale copies must not
  // keep a trashed document's links looking live.
  revalidateOrgLinkData(actor.organizationId);
  return dispatches;
}

export type RestoredDocument = Awaited<ReturnType<typeof getDocument>>;

export async function restoreLibraryDocument(
  actor: LifecycleActor,
  documentId: string,
  ifMatch?: number | null,
): Promise<{
  dispatch: Dispatch | null;
  restored: NonNullable<RestoredDocument>;
}> {
  let restoreDispatch: Dispatch | null = null;
  const dispatch = await db.transaction(async (tx) => {
    const row = await tx.query.document.findFirst({
      columns: { id: true, name: true },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.id, documentId),
            eq(t.organizationId, actor.organizationId),
            existsLibraryPlacement(t.id, "trashed", actor.organizationId),
          ),
      },
    });

    if (!row) {
      throw new ApiError({
        code: "not_found",
        message: "Document not found or not in trash",
      });
    }

    const restorePlacements = await tx.query.node.findMany({
      columns: { id: true, parentId: true, originalParentId: true },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.documentId, row.id),
            eq(t.organizationId, actor.organizationId),
            eq(t.spaceType, "LIBRARY"),
            eq(t.nodeType, "DOCUMENT"),
            eq(t.status, "trashed"),
          ),
      },
    });

    // One restore per document (bulk-path parity): several trashed LIBRARY
    // placements would violate the active-placement unique index if all
    // were restored and must not be charged multiple cap slots.
    const restorePlacementsToRestore = restorePlacements.slice(0, 1);
    const placementParentIds = [
      ...new Set(
        restorePlacementsToRestore.map(
          (restorePlacement) =>
            restorePlacement.originalParentId ??
            restorePlacement.parentId ??
            null,
        ),
      ),
    ];
    const nonNullParents = placementParentIds.filter(
      (parent): parent is string => parent !== null,
    );
    if (nonNullParents.length > 0) {
      const activeParents = await tx.query.node.findMany({
        columns: { id: true },
        where: {
          RAW: (t) =>
            andAll(
              inArray(t.id, nonNullParents),
              eq(t.organizationId, actor.organizationId),
              eq(t.spaceType, "LIBRARY"),
              eq(t.nodeType, "FOLDER"),
              eq(t.status, "active"),
            ),
        },
      });
      if (activeParents.length !== nonNullParents.length) {
        throw new ApiError({
          code: "conflict",
          message:
            "Cannot restore document: its original folder has been deleted. Please permanently delete it instead.",
        });
      }
    }

    // Name collisions auto-resolve below via resolveRestoreNames (dashboard parity).
    await claimRowVersion(
      tx,
      VERSIONED.document,
      documentId,
      actor.organizationId,
      ifMatch,
    );
    if (restorePlacementsToRestore.length > 0) {
      // The library pool is charged on restore, like the dashboard path —
      // a v1 restore must not bypass the plan's metered library cap.
      await assertDocumentUploadCap(
        tx,
        actor.organizationId,
        { dataRoomId: null, libraryVisible: true },
        restorePlacementsToRestore.length,
      );
      const { resolveRestoreNames, restoreNode } =
        await import("@/features/content/server");
      const placementIds = restorePlacementsToRestore.map(
        (restorePlacement) => restorePlacement.id,
      );
      await resolveRestoreNames(
        tx,
        { spaceType: "LIBRARY", organizationId: actor.organizationId },
        placementIds,
      );
      for (const id of placementIds) {
        await restoreNode(tx, { nodeId: id });
      }
      restoreDispatch = await buildNodeDispatch(tx, {
        organizationId: actor.organizationId,
        nodeId: defined(placementIds[0]),
        action: "restored",
        userId: actor.userId,
      });
    }
    const { reactivatePlacedDocs } =
      await import("@/features/datarooms/server");
    await reactivatePlacedDocs(actor.organizationId, [row.id], tx);
    return restoreDispatch;
  });

  const restored = await getDocument({
    documentId,
    organizationId: actor.organizationId,
    // Internal post-restore read for the audit name only; no room chips used.
    userId: actor.userId,
  });

  if (!restored) {
    throw new ApiError({
      code: "internal_server_error",
      message: "Failed to restore document",
    });
  }

  await emitLibraryLifecycleAudit(actor, "DATAROOM_DOCUMENT_RESTORED", {
    id: documentId,
    name: restored.name,
  });
  revalidateOrgLinkData(actor.organizationId);

  return { dispatch, restored };
}

export async function updateDocument(
  actor: ApiActor,
  id: string,
  input: UpdateDocumentInput,
  auditUser?: {
    id: string;
    name: string | null;
    email: string;
  },
  ifMatch?: number | null,
): Promise<Document | null> {
  assertNotLinkScoped(actor, "Link-scoped keys cannot update documents");
  const existing = await findDocument(actor, id);
  if (!existing) return null;
  if (
    input.name === undefined &&
    input.downloadOnly === undefined &&
    input.folderId === undefined &&
    input.tagIds === undefined
  ) {
    throw new ApiError({ code: "bad_request", message: "No fields to update" });
  }
  // Library placement wins; personal is the fallback. Both probed
  // concurrently (independent reads), preference applied after.
  const [libraryPlacement, personalPlacement] = await Promise.all([
    db.query.node.findFirst({
      columns: { id: true, parentId: true, spaceType: true },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.documentId, id),
            eq(t.organizationId, actor.organizationId),
            eq(t.spaceType, "LIBRARY"),
            eq(t.nodeType, "DOCUMENT"),
            eq(t.status, "active"),
          ),
      },
    }),
    db.query.node.findFirst({
      columns: { id: true, parentId: true, spaceType: true },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.documentId, id),
            eq(t.organizationId, actor.organizationId),
            eq(t.spaceType, "PERSONAL"),
            eq(t.ownerId, actor.userId),
            eq(t.nodeType, "DOCUMENT"),
            eq(t.status, "active"),
          ),
      },
    }),
  ]);
  const placement = libraryPlacement ?? personalPlacement;
  const placementParentId = placement?.parentId ?? null;
  const isPersonalPlacement = placement?.spaceType === "PERSONAL";
  const patch: {
    name?: string | undefined;
    downloadOnly?: boolean | undefined;
    downloadOnlyIntent?: boolean | undefined;
    updatedAt: Date;
  } = {
    updatedAt: new Date(),
  };
  const renamedEvents: {
    dataRoomId: string;
    previousName: string;
  }[] = [];
  const finalName =
    input.name !== undefined
      ? withPreservedExt(existing.name, input.name.trim())
      : null;
  const nameChanged = finalName !== null && existing.name.trim() !== finalName;
  // Independent pre-tx reads run concurrently; throw order below keeps the
  // historical precedence (sibling conflict 409 before folder 404).
  const [sibling, dataroomMemberships, targetFolder] = await Promise.all([
    finalName !== null && placement
      ? db.query.node.findFirst({
          columns: { id: true },
          where: {
            RAW: (t) =>
              andAll(
                eq(t.organizationId, actor.organizationId),
                eq(t.spaceType, isPersonalPlacement ? "PERSONAL" : "LIBRARY"),
                ...(isPersonalPlacement ? [eq(t.ownerId, actor.userId)] : []),
                eq(t.nodeType, "DOCUMENT"),
                eq(t.status, "active"),
                placementParentId
                  ? eq(t.parentId, placementParentId)
                  : isNull(t.parentId),
                ilike(t.name, escapeLikePattern(finalName)),
                ne(t.documentId, id),
              ),
          },
        })
      : Promise.resolve(null),
    nameChanged
      ? db.query.node.findMany({
          columns: { dataRoomId: true },
          where: {
            RAW: (t) =>
              andAll(
                eq(t.documentId, id),
                eq(t.spaceType, "DATAROOM"),
                eq(t.nodeType, "DOCUMENT"),
                eq(t.status, "active"),
                roomColumnInOrg(t.dataRoomId, actor.organizationId),
              ),
          },
        })
      : Promise.resolve([]),
    input.folderId && placement
      ? db.query.node.findFirst({
          columns: { id: true },
          where: {
            RAW: (t) =>
              andAll(
                eq(t.id, defined(input.folderId)),
                eq(t.organizationId, actor.organizationId),
                eq(t.spaceType, isPersonalPlacement ? "PERSONAL" : "LIBRARY"),
                // (mirrors assertParentOwnedForOwnOnly on folder paths).
                ...(isPersonalPlacement ? [eq(t.ownerId, actor.userId)] : []),
                eq(t.nodeType, "FOLDER"),
                eq(t.status, "active"),
              ),
          },
        })
      : Promise.resolve(null),
  ]);
  if (sibling) {
    throw new ApiError({
      code: "conflict",
      message: "A document with this name already exists in this location",
    });
  }
  if (finalName !== null) {
    patch.name = finalName;
    const originalName = existing.name.trim();
    if (nameChanged) {
      for (const membership of dataroomMemberships) {
        if (!membership.dataRoomId) continue;
        renamedEvents.push({
          dataRoomId: membership.dataRoomId,
          previousName: originalName,
        });
      }
    }
  }
  if (input.downloadOnly !== undefined) {
    // Owner toggle writes intent; the effective flag additionally follows
    // the current primary version's file profile, so it is recomputed from
    // the locked row inside the transaction.
    patch.downloadOnlyIntent = input.downloadOnly;
  }
  let move: { placementId: string; folderId: string | null } | undefined;
  if (input.folderId !== undefined) {
    if (!placement) {
      throw new ApiError({
        code: "bad_request",
        message: "Document has no library or personal placement to move",
      });
    }
    if (input.folderId !== null && !targetFolder) {
      throw new ApiError({ code: "not_found", message: "Folder not found" });
    }
    move = { placementId: placement.id, folderId: input.folderId };
  }
  // Tag validation after name/folder checks: sibling 409 and folder 404
  // keep their historical precedence over tag bad_request errors.
  if (input.tagIds !== undefined && !placement) {
    throw new ApiError({
      code: "bad_request",
      message: "Document has no library or personal placement to tag",
    });
  }
  if (input.tagIds !== undefined && input.tagIds.length > MAX_TAGS_PER_ENTITY) {
    throw new ApiError({
      code: "bad_request",
      message: "Too many tags",
    });
  }
  // One write tx (tags + patch + sync + move); audit emits after commit.
  const updatedFields: string[] = [];
  if (input.name !== undefined) updatedFields.push("name");
  if (input.downloadOnly !== undefined) updatedFields.push("downloadOnly");
  if (input.folderId !== undefined) updatedFields.push("folderId");
  if (input.tagIds !== undefined) updatedFields.push("tags");
  const dispatch = await db
    .transaction(async (tx) => {
      if (move) {
        // Parent advisory before the document row lock (canonical order).
        const { lockNodeParents } = await import("@/features/content/server");
        await lockNodeParents(
          tx,
          { spaceType: "LIBRARY", organizationId: actor.organizationId },
          [move.folderId ?? null],
        );
      }
      await claimRowVersion(
        tx,
        VERSIONED.document,
        id,
        actor.organizationId,
        ifMatch,
      );
      if (input.downloadOnly !== undefined) {
        // Re-read under the row lock: the effective flag derives from the
        // primary version's CURRENT file profile, and the pre-tx snapshot may
        // be stale (mirrors docManage's locked re-read).
        const [locked] = await tx
          .select({
            type: document.type,
            contentType: document.contentType,
            fileSize: document.fileSize,
          })
          .from(document)
          .where(
            andAll(
              eq(document.id, id),
              eq(document.organizationId, actor.organizationId),
            ),
          )
          .for("update")
          .limit(1);
        if (!locked) {
          throw new ApiError({
            code: "not_found",
            message: "Document not found",
          });
        }
        patch.downloadOnly = isEffectiveDownloadOnly({
          downloadOnly: input.downloadOnly,
          type: locked.type,
          contentType: locked.contentType,
          fileSize: locked.fileSize,
        });
      }
      if (input.tagIds !== undefined && placement) {
        const [lockedPlacement] = await tx
          .select({ status: node.status })
          .from(node)
          .where(eq(node.id, placement.id))
          .for("update");
        if (!lockedPlacement || lockedPlacement.status !== "active") {
          throw new ApiError({
            code: "not_found",
            message: "Document placement not found",
          });
        }
        const uniqueTagIds = [...new Set(input.tagIds)];
        await assertTagsInOrgTx(tx, actor.organizationId, uniqueTagIds);
        await tx.delete(nodeTag).where(eq(nodeTag.nodeId, placement.id));
        if (uniqueTagIds.length > 0) {
          await tx
            .insert(nodeTag)
            .values(
              uniqueTagIds.map((tagId) => ({ nodeId: placement.id, tagId })),
            );
        }
      }
      await tx
        .update(document)
        .set(patch)
        .where(
          andAll(
            eq(document.id, id),
            eq(document.organizationId, actor.organizationId),
          ),
        );
      if (patch.name !== undefined) {
        const { syncPlacementNames } =
          await import("@/features/content/server");
        await syncPlacementNames(tx, {
          documentId: id,
          organizationId: actor.organizationId,
          name: patch.name,
        });
      }
      if (move) {
        const { moveNode } = await import("@/features/content/server");
        await moveNode(tx, {
          nodeId: move.placementId,
          parentId: move.folderId,
        });
      }
      // Personal-only documents stay private; no org webhook.
      const sharedPlacement = await tx.query.node.findFirst({
        columns: { id: true },
        where: {
          RAW: (t) =>
            andAll(
              eq(t.documentId, id),
              eq(t.organizationId, actor.organizationId),
              eq(t.status, "active"),
              ne(t.spaceType, "PERSONAL"),
            ),
        },
      });
      if (!sharedPlacement) return null;
      return buildObjectDispatch({
        tx,
        organizationId: actor.organizationId,
        object: "document",
        action: "updated",
        subject: {
          kind: "document",
          id,
          name: patch.name ?? existing.name,
        },
        userId: actor.userId,
        updatedFields: updatedFields.length > 0 ? updatedFields : undefined,
      });
    })
    .catch((error: unknown) => {
      // Two concurrent renames can both pass the pre-tx sibling check; the
      // placement unique index is the backstop — surface it as the same 409.
      if (finalName !== null && isUniqueViolation(error)) {
        throw new ApiError({
          code: "conflict",
          message: "A document with this name already exists in this location",
        });
      }
      throw error;
    });
  enqueueWebhooks(actor.organizationId, dispatch);
  // Viewer payloads embed name/downloadOnly; invalidate after commit.
  if (
    (patch.name !== undefined && patch.name !== existing.name) ||
    (patch.downloadOnly !== undefined &&
      patch.downloadOnly !== existing.downloadOnly)
  ) {
    revalidateOrgLinkData(actor.organizationId);
  }
  if (renamedEvents.length > 0 && patch.name !== undefined) {
    const renamedBy = auditUser ?? {
      id: actor.userId,
      name: null,
      email: "",
    };
    const roomsByPreviousName = new Map<string, string[]>();
    for (const event of renamedEvents) {
      const rooms = roomsByPreviousName.get(event.previousName) ?? [];
      rooms.push(event.dataRoomId);
      roomsByPreviousName.set(event.previousName, rooms);
    }
    for (const [previousName, dataRoomIds] of roomsByPreviousName) {
      auditDocRenamedBulk({
        organizationId: actor.organizationId,
        dataRoomId: defined(dataRoomIds[0]),
        user: renamedBy,
        document: { id, name: patch.name },
        previousName,
        dataRoomIds,
      });
    }
  }
  return {
    ...existing,
    name: patch.name ?? existing.name,
    downloadOnly: patch.downloadOnly ?? existing.downloadOnly,
    updatedAt: patch.updatedAt,
  };
}
