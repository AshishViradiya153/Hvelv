"use server";

import { db, eq, inArray } from "@hvelv/db";

import {
  withActionAuthAndOrg,
  type ActionOutcome,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import { assertDocumentUploadCap } from "@/features/billing/server/assertPlanLimit";
import {
  resolveRestoreNames,
  restoreNodes,
} from "@/features/content/server/nodes/service";
import { subtreeDocuments } from "@/features/content/server/nodes/service/helpers/subtreeDocuments";
import { lockWritableRoomTx } from "@/features/datarooms/server";
import { roomDocumentsById } from "@/features/datarooms/server/access/roomDocuments";
import { reactivatePlacedDocs } from "@/features/datarooms/server/access/roomOnlyDocs";
import {
  actionRoomActor,
  dataroomAccessErrors,
} from "@/features/datarooms/server/rooms/orgAccess";
import {
  auditDocsRestored,
  auditFoldersRestored,
} from "@/lib/audit/dataroomAdminAudit";
import { andAll } from "@/lib/db/sqlPredicates";
import type { Dispatch } from "@/lib/webhooks/buildDispatch";
import { buildNodeDispatchBatch } from "@/lib/webhooks/objectDispatch";

import { checkBulkLimit, dedupeIds } from "./_bulk";

interface RestoreItemsOptions {
  dataRoomId: string;
  organizationId: string;
  documentIds: string[];
  folderIds: string[];
}

const restoreRoomItems = withActionAuthAndOrg<RestoreItemsOptions, void>(
  async (
    context: OrgActionContext,
    params: RestoreItemsOptions,
  ): Promise<ActionOutcome<void>> => {
    const { dataRoomId, organizationId } = params;
    const documentIds = dedupeIds(params.documentIds);
    const folderIds = dedupeIds(params.folderIds);
    const { writable } = await dataroomAccessErrors(
      dataRoomId,
      organizationId,
      actionRoomActor(context),
    );
    if (writable) return { success: false, error: writable };

    const dispatches: Dispatch[] = [];
    let restoredDocIds: string[] = [];
    let restoredRootFolders: Array<{
      id: string;
      name: string;
      originalParentId: string | null;
      parentId: string | null;
    }> = [];
    const validationError = await db.transaction(async (tx) => {
      await lockWritableRoomTx(tx, dataRoomId, organizationId);
      const rootFolders =
        folderIds.length > 0
          ? await tx.query.node.findMany({
              columns: {
                id: true,
                name: true,
                originalParentId: true,
                parentId: true,
              },
              where: {
                RAW: (t) =>
                  andAll(
                    eq(t.dataRoomId, dataRoomId),
                    eq(t.spaceType, "DATAROOM"),
                    eq(t.nodeType, "FOLDER"),
                    eq(t.status, "trashed"),
                    inArray(t.id, folderIds),
                  ),
              },
            })
          : [];
      if (rootFolders.length !== folderIds.length) {
        return {
          success: false,
          error: "Some folders were not found or are not in trash",
        };
      }

      // Allow parents restored in the same batch.
      const restoringSet = new Set(folderIds);
      const rawParentIds = rootFolders.flatMap((f) => {
        const id = f.originalParentId ?? null;
        return id ? [id] : [];
      });
      const parentIds = Array.from(
        new Set(rawParentIds.filter((id) => !restoringSet.has(id))),
      );
      if (parentIds.length > 0) {
        const parents = await tx.query.node.findMany({
          columns: { id: true },
          where: {
            RAW: (t) =>
              andAll(
                eq(t.dataRoomId, dataRoomId),
                eq(t.spaceType, "DATAROOM"),
                eq(t.status, "active"),
                inArray(t.id, parentIds),
              ),
          },
        });
        const parentSet = new Set(parents.map((p) => p.id));
        const invalid = rootFolders
          .filter(
            (f) =>
              f.originalParentId &&
              !restoringSet.has(f.originalParentId) &&
              !parentSet.has(f.originalParentId),
          )
          .map((f) => f.name);
        if (invalid.length > 0) {
          return {
            success: false,
            error: `Cannot restore ${invalid.length === 1 ? "folder" : "folders"}: ${invalid.join(", ")}. The original location has been deleted. Please permanently delete ${invalid.length === 1 ? "it" : "them"} instead.`,
          };
        }
      }

      const docNodes =
        documentIds.length > 0
          ? await tx.query.node.findMany({
              columns: { id: true, documentId: true },
              where: {
                RAW: (t) =>
                  andAll(
                    eq(t.dataRoomId, dataRoomId),
                    eq(t.spaceType, "DATAROOM"),
                    eq(t.nodeType, "DOCUMENT"),
                    eq(t.status, "trashed"),
                    inArray(t.documentId, documentIds),
                  ),
              },
              with: {
                document: { columns: { id: true, name: true } },
              },
            })
          : [];
      const foundDocs = new Set(docNodes.map((n) => n.documentId));
      if (foundDocs.size !== documentIds.length) {
        return {
          success: false,
          error: "Some documents were not found or are not in trash",
        };
      }

      restoredRootFolders = rootFolders;
      // Restoring a placement puts it back in the room's document pool, so
      // the plan is charged before anything is re-activated.
      const subtree = await subtreeDocuments(tx, {
        space: { spaceType: "DATAROOM", organizationId, dataRoomId },
        rootFolderIds: folderIds,
      });
      const restoredPlacements = new Set<string>(docNodes.map((n) => n.id));
      for (const id of subtree.trashedPlacementIds) {
        restoredPlacements.add(id);
      }
      await assertDocumentUploadCap(
        tx,
        organizationId,
        { dataRoomId, libraryVisible: false },
        restoredPlacements.size,
      );
      await resolveRestoreNames(
        tx,
        { spaceType: "DATAROOM", dataRoomId, organizationId },
        [...folderIds, ...docNodes.map((n) => n.id)],
      );
      // Folders first (parents before children by original-parent chain
      // depth within the restoring set) so documents parked under a
      // restored folder find an active parent when re-activated.
      const folderById = new Map(rootFolders.map((f) => [f.id, f]));
      const restoringDepth = (folder: (typeof rootFolders)[number]): number => {
        let depth = 0;
        let cursor = folder;
        const seen = new Set<string>();
        for (;;) {
          const parentId = cursor.originalParentId;
          if (!parentId || seen.has(parentId)) break;
          const parent = folderById.get(parentId);
          if (!parent) break;
          seen.add(parentId);
          depth += 1;
          cursor = parent;
        }
        return depth;
      };
      const orderedRootFolders = [...rootFolders].sort(
        (a, b) => restoringDepth(a) - restoringDepth(b),
      );
      // One bulk restore: the subtree walk, parent locks and cap charge are
      // shared, and the batch cap above already paid for every re-activated
      // placement, so the per-root re-check is skipped (never double-charged).
      await restoreNodes(tx, {
        nodeIds: [
          ...orderedRootFolders.map((f) => f.id),
          ...docNodes.map((n) => n.id),
        ],
        skipUploadCapCheck: true,
      });
      dispatches.push(
        ...(await buildNodeDispatchBatch(tx, {
          organizationId,
          nodeIds: [...rootFolders, ...docNodes].map((node) => node.id),
          action: "restored",
          userId: context.user.id,
        })),
      );
      const subtreeDocIds = new Set<string>(subtree.documentIds);
      for (const n of docNodes) {
        if (n.documentId) subtreeDocIds.add(n.documentId);
      }
      restoredDocIds = [...subtreeDocIds];
      await reactivatePlacedDocs(organizationId, restoredDocIds, tx);
      return undefined;
    });
    if (validationError) {
      return { success: false, error: validationError.error };
    }

    if (restoredRootFolders.length > 0) {
      auditFoldersRestored({
        organizationId,
        dataRoomId,
        user: context.user,
        folders: restoredRootFolders.map((f) => ({ id: f.id, name: f.name })),
      });
    }
    const docRows =
      restoredDocIds.length > 0
        ? await roomDocumentsById({
            organizationId,
            documentIds: restoredDocIds,
          })
        : [];
    if (docRows.length > 0) {
      auditDocsRestored({
        organizationId,
        dataRoomId,
        user: context.user,
        documents: docRows.map((docRow) => ({
          id: docRow.id,
          name: docRow.name,
        })),
      });
    }
    return { success: true, data: undefined };
  },
  { minRole: "member" },
);

export async function restoreDrItems({
  dataRoomId,
  organizationId,
  documentIds = [],
  folderIds = [],
}: {
  dataRoomId: string;
  organizationId: string;
  documentIds?: string[] | undefined;
  folderIds?: string[] | undefined;
}): Promise<{
  success: boolean;
  error?: string | undefined;
}> {
  const limitError = checkBulkLimit(documentIds, folderIds);
  if (limitError) return limitError;

  const result = await restoreRoomItems({
    dataRoomId,
    organizationId,
    documentIds: dedupeIds(documentIds),
    folderIds: dedupeIds(folderIds),
  });
  if (!result.success) {
    return { success: false, error: result.error || "Failed to restore items" };
  }
  return { success: true };
}
