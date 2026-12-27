import "server-only";

import { db, eq } from "@hvelv/db";
import { document, node } from "@hvelv/db/schema";

import { bumpViewerUploadCount } from "@/features/viewer/server";
import { ApiError } from "@/lib/api/errors";
import { andAll } from "@/lib/db/sqlPredicates";

import {
  lockPlacementParents,
  ownedDocWhere,
  samePlacements,
  withDeadlockRetry,
} from "./viewerSubmissionShared";

/** Soft-trash a viewer-owned collect submission in one transaction. */
export async function trashOwnedDoc(opts: {
  organizationId: string;
  linkId: string;
  viewerId: string;
  documentId: string;
}): Promise<boolean> {
  const { organizationId, viewerId, documentId } = opts;
  const now = new Date();
  const { trashNode } = await import("@/features/content/server");

  return withDeadlockRetry(() =>
    db.transaction(async (tx) => {
      // Canonical order: placement parent advisories before the document
      // row lock (snapshot unlocked, then re-read fresh below).
      const snapshot = await tx
        .select({
          parentId: node.parentId,
          spaceType: node.spaceType,
          dataRoomId: node.dataRoomId,
          ownerId: node.ownerId,
        })
        .from(node)
        .where(
          andAll(
            eq(node.documentId, documentId),
            eq(node.organizationId, organizationId),
            eq(node.nodeType, "DOCUMENT"),
            eq(node.status, "active"),
          ),
        );
      await lockPlacementParents(tx, organizationId, snapshot);

      const locked = await tx
        .select({ id: document.id })
        .from(document)
        .where(ownedDocWhere(opts))
        .for("update");
      if (locked.length === 0) return false;

      const placements = await tx
        .select({
          id: node.id,
          parentId: node.parentId,
          spaceType: node.spaceType,
          dataRoomId: node.dataRoomId,
          ownerId: node.ownerId,
        })
        .from(node)
        .where(
          andAll(
            eq(node.documentId, documentId),
            eq(node.organizationId, organizationId),
            eq(node.nodeType, "DOCUMENT"),
            eq(node.status, "active"),
          ),
        );
      if (!samePlacements(snapshot, placements)) {
        throw new ApiError({
          code: "conflict",
          message: "Document changed concurrently — please retry",
        });
      }

      for (const placement of placements) {
        await trashNode(tx, { nodeId: placement.id });
      }

      const updated = await tx
        .update(document)
        .set({
          status: "trashed",
          deletedAt: now,
          updatedAt: now,
        })
        .where(ownedDocWhere(opts))
        .returning({ id: document.id });

      if (updated.length > 0) {
        await bumpViewerUploadCount(tx, viewerId, -1);
      }
      return updated.length > 0;
    }),
  );
}
