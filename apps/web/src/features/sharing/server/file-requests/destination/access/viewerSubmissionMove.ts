import "server-only";

import { db, eq } from "@hvelv/db";
import { document } from "@hvelv/db/schema";

import { effectiveViewerParentId } from "@/features/sharing/shared/file-requests/destination/folders/viewerFolderScope.ts";
import { ApiError } from "@/lib/api/errors";
import { andAll } from "@/lib/db/sqlPredicates";

import {
  lockPlacementParents,
  ownedDocWhere,
  samePlacements,
  withDeadlockRetry,
} from "./viewerSubmissionShared";

/** Move a viewer-owned doc under a validated target folder (same space). */
export async function moveOwnedDoc(opts: {
  organizationId: string;
  linkId: string;
  viewerId: string;
  documentId: string;
  /** null = dest root */
  targetParentId: string | null;
  dataRoomId: string | null;
  destinationFolderId: string | null;
}): Promise<
  | { ok: true; parentId: string | null }
  | { ok: false; code: string; message: string }
> {
  const { organizationId, documentId, dataRoomId, destinationFolderId } = opts;
  const spaceType = dataRoomId ? ("DATAROOM" as const) : ("LIBRARY" as const);
  const nextParent = effectiveViewerParentId(
    opts.targetParentId,
    destinationFolderId,
  );

  return withDeadlockRetry(() =>
    db.transaction(async (tx) => {
      // Canonical order: source+target parent advisories before the
      // document row lock (moveNode re-takes them in the same tx).
      const snapshot = await tx.query.node.findFirst({
        columns: {
          parentId: true,
          spaceType: true,
          dataRoomId: true,
          ownerId: true,
        },
        where: {
          RAW: (n) =>
            andAll(
              eq(n.documentId, documentId),
              eq(n.organizationId, organizationId),
              eq(n.spaceType, spaceType),
              eq(n.nodeType, "DOCUMENT"),
              eq(n.status, "active"),
              ...(dataRoomId ? [eq(n.dataRoomId, dataRoomId)] : []),
            ),
        },
        orderBy: { id: "asc" },
      });
      await lockPlacementParents(tx, organizationId, [
        ...(snapshot ? [snapshot] : []),
        {
          parentId: nextParent,
          spaceType,
          dataRoomId: dataRoomId ?? null,
          ownerId: snapshot?.ownerId ?? null,
        },
      ]);

      const locked = await tx
        .select({ id: document.id })
        .from(document)
        .where(ownedDocWhere(opts))
        .for("update");
      if (locked.length === 0) {
        return { ok: false, code: "not_found", message: "Document not found" };
      }

      const placement = await tx.query.node.findFirst({
        columns: {
          id: true,
          parentId: true,
          spaceType: true,
          dataRoomId: true,
          ownerId: true,
        },
        where: {
          RAW: (n) =>
            andAll(
              eq(n.documentId, documentId),
              eq(n.organizationId, organizationId),
              eq(n.spaceType, spaceType),
              eq(n.nodeType, "DOCUMENT"),
              eq(n.status, "active"),
              ...(dataRoomId ? [eq(n.dataRoomId, dataRoomId)] : []),
            ),
        },
        orderBy: { id: "asc" },
      });
      if (!placement) {
        return { ok: false, code: "not_found", message: "Document not found" };
      }
      if (!snapshot || !samePlacements([snapshot], [placement])) {
        return {
          ok: false,
          code: "conflict",
          message: "Document changed concurrently — please retry",
        };
      }

      if ((placement.parentId ?? null) === nextParent) {
        return {
          ok: true,
          parentId:
            destinationFolderId && nextParent === destinationFolderId
              ? null
              : nextParent,
        };
      }

      if (nextParent) {
        const { assertFolderInDestination } =
          await import("@/features/sharing/server/file-requests/destination/folders/viewerFolders");
        const folder = await tx.query.node.findFirst({
          columns: {
            id: true,
            name: true,
            spaceType: true,
            dataRoomId: true,
            uploadedByViewerId: true,
            parentId: true,
            nodeType: true,
          },
          where: {
            RAW: (n) =>
              andAll(
                eq(n.id, nextParent),
                eq(n.organizationId, organizationId),
                eq(n.nodeType, "FOLDER"),
                eq(n.status, "active"),
                eq(n.spaceType, spaceType),
                ...(dataRoomId ? [eq(n.dataRoomId, dataRoomId)] : []),
              ),
          },
        });
        if (!folder) {
          return {
            ok: false,
            code: "parent_not_found",
            message: "Target folder not found",
          };
        }
        try {
          await assertFolderInDestination({
            organizationId,
            folder: {
              id: folder.id,
              name: folder.name,
              parentId: folder.parentId ?? null,
              nodeType: folder.nodeType,
              spaceType: folder.spaceType,
              dataRoomId: folder.dataRoomId ?? null,
              uploadedByViewerId: folder.uploadedByViewerId ?? null,
            },
            destinationFolderId,
            dataRoomId,
            viewerId: opts.viewerId,
            client: tx,
          });
        } catch (e) {
          if (!(e instanceof ApiError)) throw e;
          return {
            ok: false,
            code: "parent_not_allowed",
            message: "Target folder is not in this destination",
          };
        }
      }

      const { moveNode } = await import("@/features/content/server");
      try {
        await moveNode(tx, {
          nodeId: placement.id,
          parentId: nextParent,
        });
      } catch (e) {
        // Only rule refusals reach the viewer; anything else is a 500.
        if (!(e instanceof ApiError)) throw e;
        return { ok: false, code: "move_failed", message: e.message };
      }

      await tx
        .update(document)
        .set({ updatedAt: new Date() })
        .where(ownedDocWhere(opts));

      return {
        ok: true,
        parentId:
          destinationFolderId && nextParent === destinationFolderId
            ? null
            : nextParent,
      };
    }),
  );
}
