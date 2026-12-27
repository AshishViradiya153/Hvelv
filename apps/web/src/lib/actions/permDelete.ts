"use server";

import { db, eq, inArray, notExists, sql, type DbOrTx } from "@hvelv/db";
import { document, node as nodeTable } from "@hvelv/db/schema";

import {
  agreementDeleteError,
  agreementRetentionError,
  documentIdsWithViewAcceptances,
  withAgreementAcceptanceFlags,
} from "@/features/agreements/server/agreementGuard";
import {
  withActionAuthAndOrg,
  type ActionOutcome,
  type OrgActionContext,
} from "@/features/auth/server/flows/actionMiddleware";
import { lockNodeParents } from "@/features/content/server/nodes/ordering";
import { existsLibraryPlacement } from "@/features/content/server/nodes/service/helpers/libraryPlacement";
import { bumpDocumentLinkCounts } from "@/features/documents/server/service/documentCounters";
import { ApiError } from "@/lib/api/errors";
import { andAll } from "@/lib/db/sqlPredicates";
import type { Dispatch } from "@/lib/webhooks/buildDispatch";
import { enqueueWebhooks } from "@/lib/webhooks/enqueue";

import { deleteDocFiles } from "../storage/deleteDocFiles";
import { checkBulkLimit, dedupeIds } from "./_bulk";

/** Placements of the given docs, excluding the `doomedIds` (any space, any status). */
async function survivingDocIds(
  dbOrTx: DbOrTx,
  documentIds: string[],
  organizationId: string,
  doomedIds: Set<string>,
): Promise<Set<string>> {
  if (documentIds.length === 0) return new Set();
  const rows = await dbOrTx.query.node.findMany({
    columns: { id: true, documentId: true },
    where: {
      RAW: (t) =>
        andAll(
          inArray(t.documentId, documentIds),
          eq(t.organizationId, organizationId),
          eq(t.nodeType, "DOCUMENT"),
        ),
    },
  });
  const surviving = new Set<string>();
  for (const row of rows) {
    if (row.documentId && !doomedIds.has(row.id)) surviving.add(row.documentId);
  }
  return surviving;
}

interface PermDeleteDocsOptions {
  documentIds: string[];
  organizationId: string;
}

interface PermDeleteFoldersOptions {
  folderIds: string[];
  organizationId: string;
}

interface PermDeleteOutcome {
  success: boolean;
  error?: string | undefined;
  deletedFolderIds?: string[] | undefined;
}

const permDeleteDocs = withActionAuthAndOrg<PermDeleteDocsOptions, void>(
  async (
    context: OrgActionContext,
    params: PermDeleteDocsOptions,
  ): Promise<ActionOutcome<void>> => {
    const { documentIds, organizationId } = params;

    const documents = await db.query.document.findMany({
      columns: {
        id: true,
        name: true,
        ownerId: true,
        isAgreement: true,
        isArchived: true,
        storageType: true,
        originalFilePath: true,
        externalUri: true,
      },
      where: {
        RAW: (t) =>
          andAll(
            inArray(t.id, documentIds),
            eq(t.organizationId, organizationId),
            existsLibraryPlacement(t.id, "trashed", organizationId),
          ),
      },
      with: {
        DocumentVersions: {
          columns: {
            storageType: true,
            originalFilePath: true,
            externalUri: true,
            transcodedFilePath: true,
            convertedPdfPath: true,
            bucket: true,
            region: true,
            provider: true,
            endpoint: true,
            credentialId: true,
            keyPrefix: true,
            forcePathStyle: true,
          },
          with: {
            pages: {
              columns: { originalPath: true },
            },
          },
        },
      },
    });

    if (documents.length !== documentIds.length) {
      return {
        success: false,
        error: "Some documents were not found or are not in trash",
      };
    }

    const blocked = agreementDeleteError(
      await withAgreementAcceptanceFlags(db, documents),
    );
    if (blocked) {
      return {
        success: false,
        error: blocked,
      };
    }
    // Content docs whose views carry acceptances: cascade would destroy records.
    const retainedDocIds = await documentIdsWithViewAcceptances(
      db,
      documents.map((d) => d.id),
    );
    if (retainedDocIds.size > 0) {
      return {
        success: false,
        error: agreementRetentionError(
          documents.filter((d) => retainedDocIds.has(d.id)).map((d) => d.name),
        ),
      };
    }

    const doomedDocs = await db.query.node.findMany({
      columns: { id: true, parentId: true },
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
    });
    const doomedDocIds = new Set(doomedDocs.map((n) => n.id));
    let purgedDocIds = new Set<string>();

    const docDispatches: Dispatch[] = [];
    await db.transaction(async (tx) => {
      const { assertAllTrashed, lockNodesForUpdate, permanentDeleteNodesTx } =
        await import("@/features/content/server/nodes/service");
      // Lock + re-verify inside the tx: a concurrent restore must abort
      // the purge instead of being deleted from the pre-tx snapshot.
      // Canonical order: parent advisories before row locks.
      await lockNodeParents(
        tx,
        { spaceType: "LIBRARY", organizationId },
        doomedDocs.map((n) => n.parentId),
      );
      const locked = await lockNodesForUpdate(
        tx,
        doomedDocs.map((n) => n.id),
      );
      assertAllTrashed(
        locked,
        doomedDocs.map((n) => n.id),
      );
      // Hard-delete eligibility recomputed in-tx (survivor placements).
      const sharedTx = await survivingDocIds(
        tx,
        documentIds,
        organizationId,
        doomedDocIds,
      );
      const hardDeleteDocsTx = documents.filter((d) => !sharedTx.has(d.id));
      // Hard-delete only the trashed LIBRARY placements; keep anything with a placement elsewhere.
      docDispatches.push(
        ...(await permanentDeleteNodesTx(tx, {
          organizationId,
          nodeIds: doomedDocs.map((d) => d.id),
          scope: { spaceType: "LIBRARY", organizationId },
          userId: context.user.id,
        })),
      );

      if (hardDeleteDocsTx.length > 0) {
        await tx
          .select({ id: document.id })
          .from(document)
          .where(
            inArray(
              document.id,
              hardDeleteDocsTx.map((d) => d.id),
            ),
          )
          .orderBy(document.id)
          .for("update");
        const blockedTx = agreementDeleteError(
          await withAgreementAcceptanceFlags(tx, hardDeleteDocsTx),
        );
        if (blockedTx) {
          throw new ApiError({ code: "conflict", message: blockedTx });
        }
        const retainedTx = await documentIdsWithViewAcceptances(
          tx,
          hardDeleteDocsTx.map((d) => d.id),
        );
        if (retainedTx.size > 0) {
          throw new ApiError({
            code: "conflict",
            message: agreementRetentionError(
              hardDeleteDocsTx
                .filter((d) => retainedTx.has(d.id))
                .map((d) => d.name),
            ),
          });
        }
        // Links on doomed docs cascade-delete with them: decrement their
        // agreement docs' counters (active links only) in the same tx.
        const doomedIds = new Set(hardDeleteDocsTx.map((d) => d.id));
        const cascadeLinks = await tx.query.Link.findMany({
          columns: {
            documentId: true,
            agreementDocumentId: true,
            isArchived: true,
          },
          where: { documentId: { in: [...doomedIds] } },
        });
        const deletedRows = await tx
          .delete(document)
          .where(
            andAll(
              inArray(
                document.id,
                hardDeleteDocsTx.map((hardDeleteDoc) => hardDeleteDoc.id),
              ),
              eq(document.organizationId, organizationId),
              notExists(
                tx
                  .select({ one: sql`1` })
                  .from(nodeTable)
                  .where(
                    andAll(
                      eq(nodeTable.documentId, document.id),
                      eq(nodeTable.organizationId, organizationId),
                    ),
                  ),
              ),
            ),
          )
          .returning({ id: document.id });
        purgedDocIds = new Set(deletedRows.map((deletedRow) => deletedRow.id));
        // Only docs actually deleted cascaded their links: decrement the
        // surviving agreement docs' counters for exactly those links.
        const agreementDeltas = new Map<string, number>();
        for (const link of cascadeLinks) {
          if (link.isArchived || !link.agreementDocumentId) continue;
          if (!link.documentId || !purgedDocIds.has(link.documentId)) continue;
          if (purgedDocIds.has(link.agreementDocumentId)) continue;
          agreementDeltas.set(
            link.agreementDocumentId,
            (agreementDeltas.get(link.agreementDocumentId) ?? 0) - 1,
          );
        }
        await bumpDocumentLinkCounts(tx, agreementDeltas, organizationId);
      }
    });
    enqueueWebhooks(organizationId, docDispatches);

    // Blobs delete only after commit — a failed tx must not leave rows pointing at missing objects.
    if (purgedDocIds.size > 0) {
      const purged = documents.filter((hardDeleteDoc) =>
        purgedDocIds.has(hardDeleteDoc.id),
      );
      const storageError = await deleteDocFiles(
        organizationId,
        purged.map((doc) => ({
          ...doc,
          versions: doc.DocumentVersions,
        })),
      );
      if (storageError.error) {
        console.error(storageError.error, { organizationId, documentIds });
      }
    }

    return {
      success: true,
      data: undefined,
    };
  },
  { minRole: "admin" },
);

/** Permanently delete the folders and every descendant folder and document. */
const permDeleteFolders = withActionAuthAndOrg<
  PermDeleteFoldersOptions,
  { folderIds: string[] }
>(
  async (
    _context: OrgActionContext,
    params: PermDeleteFoldersOptions,
  ): Promise<ActionOutcome<{ folderIds: string[] }>> => {
    const { folderIds, organizationId } = params;

    const folders = await db.query.node.findMany({
      columns: { id: true, name: true, ownerId: true },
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

    if (folders.length !== folderIds.length) {
      return {
        success: false,
        error: "Some folders were not found or are not in trash",
      };
    }

    const { scopedDescendantIds } =
      await import("@/features/content/server/nodes/service/helpers/queries");
    const allFolderIds = await scopedDescendantIds(
      db,
      { space: "LIBRARY", organizationId },
      folderIds,
    );

    const activeInSubtree = await db.query.node.findFirst({
      columns: { id: true },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.organizationId, organizationId),
            eq(t.spaceType, "LIBRARY"),
            eq(t.nodeType, "DOCUMENT"),
            eq(t.status, "active"),
            inArray(t.parentId, allFolderIds),
          ),
      },
    });
    if (activeInSubtree) {
      return {
        success: false,
        error:
          "These folders contain active files. Trash them again and retry.",
      };
    }

    const trashedDocNodes = await db.query.node.findMany({
      columns: { id: true, documentId: true },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.organizationId, organizationId),
            eq(t.spaceType, "LIBRARY"),
            eq(t.nodeType, "DOCUMENT"),
            eq(t.status, "trashed"),
            inArray(t.parentId, allFolderIds),
          ),
      },
    });
    const trashedDocIds = [
      ...new Set(
        trashedDocNodes
          .map((n) => n.documentId)
          .filter((id): id is string => Boolean(id)),
      ),
    ];

    const documentsInFolders = await db.query.document.findMany({
      columns: {
        id: true,
        name: true,
        ownerId: true,
        storageType: true,
        originalFilePath: true,
        externalUri: true,
        isAgreement: true,
        isArchived: true,
      },
      where: {
        RAW: (t) =>
          andAll(
            inArray(t.id, trashedDocIds),
            eq(t.organizationId, organizationId),
            existsLibraryPlacement(t.id, "trashed", organizationId),
          ),
      },
      with: {
        DocumentVersions: {
          columns: {
            storageType: true,
            originalFilePath: true,
            externalUri: true,
            transcodedFilePath: true,
            convertedPdfPath: true,
            bucket: true,
            region: true,
            provider: true,
            endpoint: true,
            credentialId: true,
            keyPrefix: true,
            forcePathStyle: true,
          },
          with: {
            pages: {
              columns: { originalPath: true },
            },
          },
        },
      },
    });

    // Subtree documents gate: root-folder ownership doesn't cover
    // collaborators' docs placed in the folders (trashed: any-status).

    const folderBlocked = agreementDeleteError(
      await withAgreementAcceptanceFlags(db, documentsInFolders),
    );
    if (folderBlocked) {
      return { success: false, error: folderBlocked };
    }
    const folderRetainedIds = await documentIdsWithViewAcceptances(
      db,
      documentsInFolders.map((d) => d.id),
    );
    if (folderRetainedIds.size > 0) {
      return {
        success: false,
        error: agreementRetentionError(
          documentsInFolders
            .filter((d) => folderRetainedIds.has(d.id))
            .map((d) => d.name),
        ),
      };
    }

    const folderDispatches: Dispatch[] = [];
    let purgedFolderIds = new Set<string>();
    let purgedSubtreeIds: string[] = allFolderIds;
    await db.transaction(async (tx) => {
      const {
        assertAllTrashed,
        lockNodesForUpdate,
        lockSubtreeFolders,
        permanentDeleteNodesTx,
      } = await import("@/features/content/server/nodes/service");
      // Lock every root subtree, then recompute the doomed sets in-tx:
      // the pre-tx snapshot races concurrent restores/uploads.
      // Canonical order: parent advisories before subtree row locks.
      const rootParents = await tx.query.node.findMany({
        columns: { parentId: true },
        where: { RAW: (t) => inArray(t.id, folderIds) },
      });
      await lockNodeParents(tx, { spaceType: "LIBRARY", organizationId }, [
        ...rootParents.map((r) => r.parentId),
        ...allFolderIds,
      ]);
      for (const rootFolderId of [...folderIds].sort()) {
        await lockSubtreeFolders(tx, rootFolderId);
      }
      const { scopedDescendantIds: scopedTx } =
        await import("@/features/content/server/nodes/service/helpers/queries");
      const subtreeTx = await scopedTx(
        tx,
        { space: "LIBRARY", organizationId },
        folderIds,
      );
      const lockedTx = await lockNodesForUpdate(tx, subtreeTx);
      assertAllTrashed(lockedTx, subtreeTx);
      const activeTx = await tx.query.node.findFirst({
        columns: { id: true },
        where: {
          RAW: (t) =>
            andAll(
              eq(t.organizationId, organizationId),
              eq(t.spaceType, "LIBRARY"),
              eq(t.nodeType, "DOCUMENT"),
              eq(t.status, "active"),
              inArray(t.parentId, subtreeTx),
            ),
        },
      });
      if (activeTx) {
        throw new ApiError({
          code: "conflict",
          message:
            "These folders contain active files. Trash them again and retry.",
        });
      }
      const trashedDocNodesTx = await tx.query.node.findMany({
        columns: { id: true, documentId: true },
        where: {
          RAW: (t) =>
            andAll(
              eq(t.organizationId, organizationId),
              eq(t.spaceType, "LIBRARY"),
              eq(t.nodeType, "DOCUMENT"),
              eq(t.status, "trashed"),
              inArray(t.parentId, subtreeTx),
            ),
        },
      });
      const doomedTx = new Set(trashedDocNodesTx.map((n) => n.id));
      const sharedTx = await survivingDocIds(
        tx,
        documentsInFolders.map((d) => d.id),
        organizationId,
        doomedTx,
      );
      const hardDeleteTx = documentsInFolders.filter(
        (d) => !sharedTx.has(d.id),
      );
      purgedSubtreeIds = subtreeTx;
      if (documentsInFolders.length > 0) {
        folderDispatches.push(
          ...(await permanentDeleteNodesTx(tx, {
            organizationId,
            nodeIds: trashedDocNodesTx.map((n) => n.id),
            scope: { spaceType: "LIBRARY", organizationId },
          })),
        );

        if (hardDeleteTx.length > 0) {
          // Same in-tx lock + acceptance recheck as the docs path.
          await tx
            .select({ id: document.id })
            .from(document)
            .where(
              inArray(
                document.id,
                hardDeleteTx.map((d) => d.id),
              ),
            )
            .orderBy(document.id)
            .for("update");
          const blockedTx = agreementDeleteError(
            await withAgreementAcceptanceFlags(tx, hardDeleteTx),
          );
          if (blockedTx) {
            throw new ApiError({ code: "conflict", message: blockedTx });
          }
          const retainedTx = await documentIdsWithViewAcceptances(
            tx,
            hardDeleteTx.map((d) => d.id),
          );
          if (retainedTx.size > 0) {
            throw new ApiError({
              code: "conflict",
              message: agreementRetentionError(
                hardDeleteTx
                  .filter((d) => retainedTx.has(d.id))
                  .map((d) => d.name),
              ),
            });
          }
          const deletedRows = await tx
            .delete(document)
            .where(
              andAll(
                inArray(
                  document.id,
                  hardDeleteTx.map((d) => d.id),
                ),
                eq(document.organizationId, organizationId),
                notExists(
                  tx
                    .select({ one: sql`1` })
                    .from(nodeTable)
                    .where(
                      andAll(
                        eq(nodeTable.documentId, document.id),
                        eq(nodeTable.organizationId, organizationId),
                      ),
                    ),
                ),
              ),
            )
            .returning({ id: document.id });
          purgedFolderIds = new Set(
            deletedRows.map((deletedRow) => deletedRow.id),
          );
        }
      }

      folderDispatches.push(
        ...(await permanentDeleteNodesTx(tx, {
          organizationId,
          nodeIds: purgedSubtreeIds,
          scope: { spaceType: "LIBRARY", organizationId },
        })),
      );
    });
    enqueueWebhooks(organizationId, folderDispatches);

    // Post-commit blob purge - see the documents path above for the rationale.
    if (purgedFolderIds.size > 0) {
      const purged = documentsInFolders.filter((d) =>
        purgedFolderIds.has(d.id),
      );
      const folderStorageError = await deleteDocFiles(
        organizationId,
        purged.map((doc) => ({
          ...doc,
          versions: doc.DocumentVersions,
        })),
      );
      if (folderStorageError.error) {
        console.error(folderStorageError.error, { organizationId, folderIds });
      }
    }

    return {
      success: true,
      data: { folderIds: purgedSubtreeIds },
    };
  },
  { minRole: "admin" },
);

export async function permDeleteItems({
  documentIds = [],
  folderIds = [],
  organizationId,
}: {
  documentIds?: string[] | undefined;
  folderIds?: string[] | undefined;
  organizationId: string;
}): Promise<PermDeleteOutcome> {
  try {
    const uniqueDocumentIds = dedupeIds(documentIds);
    const uniqueFolderIds = dedupeIds(folderIds);
    {
      const limitError = checkBulkLimit(uniqueDocumentIds, uniqueFolderIds);
      if (limitError) return limitError;
    }

    const hasDocs = uniqueDocumentIds.length > 0;
    const hasFolders = uniqueFolderIds.length > 0;

    if (hasDocs) {
      const docResult = await permDeleteDocs({
        documentIds: uniqueDocumentIds,
        organizationId,
      });
      if (!docResult.success) {
        return {
          success: false,
          error: docResult.error || "Failed to permanently delete documents",
        };
      }
    }

    let deletedFolderIds: string[] = [];
    if (hasFolders) {
      const folderResult = await permDeleteFolders({
        folderIds: uniqueFolderIds,
        organizationId,
      });
      if (!folderResult.success) {
        return {
          success: false,
          error: folderResult.error || "Failed to permanently delete folders",
        };
      }
      deletedFolderIds = folderResult.data.folderIds;
    }

    return {
      success: true,
      deletedFolderIds,
    };
  } catch (error) {
    console.error("Error permanently deleting items:", error);
    return {
      success: false,
      error: "Failed to permanently delete items",
    };
  }
}
