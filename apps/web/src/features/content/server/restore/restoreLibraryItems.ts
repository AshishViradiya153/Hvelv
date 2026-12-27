import "server-only";

import { asc, db, eq, inArray, type DbOrTx } from "@hvelv/db";

import { assertDocumentUploadCap } from "@/features/billing/server";
import { existsLibraryPlacement } from "@/features/content/server/nodes/service/helpers/libraryPlacement";
import { subtreeDocuments } from "@/features/content/server/nodes/service/helpers/subtreeDocuments";
import { restoreFolderTreeCore } from "@/features/folders/server";
import { andAll } from "@/lib/db/sqlPredicates";
import type { Dispatch } from "@/lib/webhooks/buildDispatch";
import { buildNodeDispatchBatch } from "@/lib/webhooks/objectDispatch";

export type Restore =
  | { ok: true }
  | { ok: false; error: string; code: "not_found" | "invalid_state" };

type TrashRow = {
  id: string;
  name: string;
  parentId: string | null;
  originalParentId: string | null;
};

/** A trashed row returns to its original location, not the one it was parked under. */
function originalParentOf(row: {
  parentId: string | null;
  originalParentId: string | null;
}): string | null {
  return row.originalParentId ?? row.parentId;
}

function trashedFolders(
  tx: DbOrTx,
  organizationId: string,
  folderIds: string[],
): Promise<TrashRow[]> {
  return tx.query.node.findMany({
    columns: { id: true, name: true, parentId: true, originalParentId: true },
    where: {
      RAW: (t) =>
        andAll(
          inArray(t.id, folderIds),
          eq(t.organizationId, organizationId),
          eq(t.spaceType, "LIBRARY"),
          eq(t.nodeType, "FOLDER"),
          eq(t.status, "trashed"),
        ),
    },
  });
}

async function activeFolderIds(
  tx: DbOrTx,
  organizationId: string,
  ids: string[],
): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const rows = await tx.query.node.findMany({
    columns: { id: true },
    where: {
      RAW: (t) =>
        andAll(
          inArray(t.id, ids),
          eq(t.organizationId, organizationId),
          eq(t.spaceType, "LIBRARY"),
          eq(t.nodeType, "FOLDER"),
          eq(t.status, "active"),
        ),
    },
  });
  return new Set(rows.map((r) => r.id));
}

function trashedDocs(
  tx: DbOrTx,
  organizationId: string,
  documentIds: string[],
): Promise<{ id: string; name: string }[]> {
  return tx.query.document.findMany({
    columns: { id: true, name: true },
    where: {
      RAW: (t) =>
        andAll(
          inArray(t.id, documentIds),
          eq(t.organizationId, organizationId),
          existsLibraryPlacement(t.id, "trashed", organizationId),
        ),
    },
  });
}

function docPlacements(
  tx: DbOrTx,
  organizationId: string,
  documentIds: string[],
): Promise<
  {
    documentId: string | null;
    parentId: string | null;
    originalParentId: string | null;
  }[]
> {
  return tx.query.node.findMany({
    columns: {
      id: true,
      documentId: true,
      parentId: true,
      originalParentId: true,
    },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.organizationId, organizationId),
          eq(t.spaceType, "LIBRARY"),
          eq(t.nodeType, "DOCUMENT"),
          eq(t.status, "trashed"),
          inArray(t.documentId, documentIds),
        ),
    },
    // Deterministic placement choice (see parentByDocId below).
    orderBy: (t) => [asc(t.id)],
  });
}

/** Restores trashed LIBRARY items in one tx; a parent resolves if active or restored by this call. */
export async function restoreLibraryItems(params: {
  organizationId: string;
  documentIds: string[];
  folderIds: string[];
  userId?: string | null | undefined;
  dispatches: Dispatch[];
}): Promise<Restore> {
  const { organizationId, userId, dispatches } = params;
  const documentIds = [...new Set(params.documentIds)];
  const folderIds = [...new Set(params.folderIds)];
  if (documentIds.length === 0 && folderIds.length === 0) return { ok: true };

  return db.transaction(async (tx) => {
    const folders =
      folderIds.length > 0
        ? await trashedFolders(tx, organizationId, folderIds)
        : [];
    if (folders.length !== folderIds.length) {
      return {
        ok: false,
        code: "not_found",
        error: "Some folders were not found or are not in trash",
      };
    }

    const documents =
      documentIds.length > 0
        ? await trashedDocs(tx, organizationId, documentIds)
        : [];
    if (documents.length !== documentIds.length) {
      return {
        ok: false,
        code: "not_found",
        error: "Some documents were not found or are not in trash",
      };
    }

    const parentByDocId = new Map<string, string | null>();
    if (documentIds.length > 0) {
      // First-wins over the id-ordered placements: the same placement the
      // restore selection below picks, so the blocked-parent check and the
      // actual restore can never disagree on duplicate trashed placements.
      for (const placement of await docPlacements(
        tx,
        organizationId,
        documentIds,
      )) {
        if (placement.documentId && !parentByDocId.has(placement.documentId)) {
          parentByDocId.set(placement.documentId, originalParentOf(placement));
        }
      }
    }

    const wantedParents = new Set<string>();
    for (const folder of folders) {
      const parentId = originalParentOf(folder);
      if (parentId) wantedParents.add(parentId);
    }
    for (const parentId of parentByDocId.values()) {
      if (parentId) wantedParents.add(parentId);
    }

    const liveParents = await activeFolderIds(tx, organizationId, [
      ...wantedParents,
    ]);
    const restoringFolders = new Set(folderIds);
    const resolves = (parentId: string | null | undefined): boolean =>
      !parentId || liveParents.has(parentId) || restoringFolders.has(parentId);

    const blockedFolders = folders
      .filter((folder) => !resolves(originalParentOf(folder)))
      .map((folder) => folder.name);
    if (blockedFolders.length > 0) {
      const one = blockedFolders.length === 1;
      return {
        ok: false,
        code: "invalid_state",
        error: `Cannot restore ${one ? "folder" : "folders"}: ${blockedFolders.join(", ")}. The original location has been deleted. Please permanently delete ${one ? "it" : "them"} instead.`,
      };
    }

    const blockedDocs = documents
      .filter((doc) => !resolves(parentByDocId.get(doc.id)))
      .map((doc) => doc.name);
    if (blockedDocs.length > 0) {
      const one = blockedDocs.length === 1;
      return {
        ok: false,
        code: "invalid_state",
        error: `Cannot restore ${one ? "document" : "documents"}: ${blockedDocs.join(", ")}. The original folder has been deleted. Please permanently delete ${one ? "it" : "them"} instead.`,
      };
    }

    // A doc may hold an active library placement beside the trashed one; restoring the trashed row
    // would violate the one-active-placement index and abort the batch opaquely.
    if (documentIds.length > 0) {
      const activePlacements = await tx.query.node.findMany({
        columns: { documentId: true },
        where: {
          RAW: (t) =>
            andAll(
              eq(t.organizationId, organizationId),
              eq(t.spaceType, "LIBRARY"),
              eq(t.nodeType, "DOCUMENT"),
              eq(t.status, "active"),
              inArray(t.documentId, documentIds),
            ),
        },
      });
      const activeDocIds = new Set(
        activePlacements
          .map((p) => p.documentId)
          .filter((id): id is string => Boolean(id)),
      );
      const alreadyActive = documents
        .filter((doc) => activeDocIds.has(doc.id))
        .map((doc) => doc.name);
      if (alreadyActive.length > 0) {
        const one = alreadyActive.length === 1;
        return {
          ok: false,
          code: "invalid_state",
          error: `Cannot restore ${one ? "document" : "documents"}: ${alreadyActive.join(", ")}. ${one ? "It already has" : "They already have"} an active library copy. Permanently delete the trashed ${one ? "copy" : "copies"} instead.`,
        };
      }
    }

    // Restoring a library placement puts it back in the metered library pool,
    // so the plan is charged before anything is re-activated.
    const trashedPlacements =
      documentIds.length > 0
        ? await tx.query.node.findMany({
            columns: { id: true, documentId: true },
            where: {
              RAW: (t) =>
                andAll(
                  eq(t.organizationId, organizationId),
                  eq(t.spaceType, "LIBRARY"),
                  eq(t.nodeType, "DOCUMENT"),
                  eq(t.status, "trashed"),
                  inArray(t.documentId, documentIds),
                ),
            },
          })
        : [];
    const subtree = await subtreeDocuments(tx, {
      space: { spaceType: "LIBRARY", organizationId },
      rootFolderIds: folderIds,
    });
    // Cap counts documents, not placements: duplicate trashed placements
    // of one document restore as a single active library document.
    await assertDocumentUploadCap(
      tx,
      organizationId,
      { dataRoomId: null, libraryVisible: true },
      new Set([
        ...trashedPlacements.flatMap((row) =>
          row.documentId ? [row.documentId] : [],
        ),
        ...subtree.trashedDocumentIds,
      ]).size,
    );

    // Parents first: restoring a child before its trashed parent fails the
    // locked-parent check and rolls back the whole batch. Depth is the
    // chain length inside the restoring set (original parents).
    const folderById = new Map(folders.map((f) => [f.id, f]));
    const depthById = new Map<string, number>();
    const restoringDepth = (folder: TrashRow): number => {
      const cached = depthById.get(folder.id);
      if (cached !== undefined) return cached;
      const chain: TrashRow[] = [];
      const seen = new Set<string>();
      let cursor: TrashRow | undefined = folder;
      let baseDepth = 0;
      while (cursor && !seen.has(cursor.id)) {
        const known = depthById.get(cursor.id);
        if (known !== undefined) {
          baseDepth = known + 1;
          break;
        }
        seen.add(cursor.id);
        chain.push(cursor);
        const parentId = originalParentOf(cursor);
        cursor = parentId ? folderById.get(parentId) : undefined;
      }
      let current = baseDepth;
      for (const row of chain.toReversed()) {
        depthById.set(row.id, current);
        current += 1;
      }
      return depthById.get(folder.id) ?? baseDepth;
    };
    const orderedFolders = [...folders].sort(
      (a, b) => restoringDepth(a) - restoringDepth(b),
    );

    for (const folder of orderedFolders) {
      await restoreFolderTreeCore(tx, {
        organizationId,
        folderId: folder.id,
        actorId: userId ?? undefined,
      });
    }
    dispatches.push(
      ...(await buildNodeDispatchBatch(tx, {
        organizationId,
        nodeIds: orderedFolders.map((folder) => folder.id),
        action: "restored",
        userId,
      })),
    );

    if (documentIds.length === 0) return { ok: true };

    const nodes = await tx.query.node.findMany({
      columns: { id: true, documentId: true },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.organizationId, organizationId),
            eq(t.spaceType, "LIBRARY"),
            eq(t.nodeType, "DOCUMENT"),
            eq(t.status, "trashed"),
            inArray(t.documentId, documentIds),
          ),
      },
      // Same id order as docPlacements: first-wins picks the placement the
      // blocked-parent check approved.
      orderBy: (t) => [asc(t.id)],
    });
    // One restore per document: a document can have several trashed LIBRARY
    // placements, and the subtree restore activates them all at once, which
    // would then violate the active-placement unique index for the rest.
    const restoreIdByDocument = new Map<string, string>();
    for (const row of nodes) {
      if (row.documentId && !restoreIdByDocument.has(row.documentId)) {
        restoreIdByDocument.set(row.documentId, row.id);
      }
    }
    const restoreIds = [...restoreIdByDocument.values()];
    const { resolveRestoreNames, restoreNodes } =
      await import("@/features/content/server/nodes/service");
    await resolveRestoreNames(
      tx,
      { spaceType: "LIBRARY", organizationId },
      restoreIds,
    );
    // One shared subtree walk, parent lock set and cap charge for all roots;
    // the batch charge above already covered the document cap.
    await restoreNodes(tx, { nodeIds: restoreIds, skipUploadCapCheck: true });
    dispatches.push(
      ...(await buildNodeDispatchBatch(tx, {
        organizationId,
        nodeIds: restoreIds,
        action: "restored",
        userId,
      })),
    );
    const { reactivatePlacedDocs } =
      await import("@/features/datarooms/server");
    await reactivatePlacedDocs(organizationId, documentIds, tx);
    return { ok: true };
  });
}
