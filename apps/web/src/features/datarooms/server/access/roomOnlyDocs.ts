import "server-only";

import { db, eq, inArray, ne, notExists, sql, type DbOrTx } from "@hvelv/db";
import { document, node } from "@hvelv/db/schema";

import { documentIdsWithViewAcceptances } from "@/features/agreements/server";
import {
  bumpViewerUploadCounts,
  isViewerUpload,
} from "@/features/viewer/server";
import { andAll, orAll } from "@/lib/db/sqlPredicates";
import { deleteDocFiles } from "@/lib/storage/deleteDocFiles";

/** Trash the entity when no active placement remains; `document.status` covers only this orphan lifecycle. */
export async function trashOrphanRoomDocs(
  organizationId: string,
  documentIds: string[],
  dbOrTx: DbOrTx = db,
): Promise<void> {
  const uniqueIds = [...new Set(documentIds.filter(Boolean))];
  if (uniqueIds.length === 0) return;

  const candidates = await dbOrTx.query.document.findMany({
    columns: { id: true, uploadedByViewerId: true, isAgreement: true },
    where: {
      id: { in: uniqueIds },
      organizationId,
      status: "active",
    },
  });
  if (candidates.length === 0) return;

  const candidateIds = candidates.map((candidate) => candidate.id);
  const stillActive = await dbOrTx.query.node.findMany({
    columns: { documentId: true },
    where: {
      documentId: { in: candidateIds },
      status: "active",
    },
  });
  const stillActiveSet = new Set(stillActive.map((r) => r.documentId));
  let orphanIds = candidateIds.filter((id) => !stillActiveSet.has(id));
  if (orphanIds.length === 0) return;

  // Lock candidate rows and re-check placements under lock (mirrors the
  // purge path): a placement added to another room after the unlocked
  // read above must not be trashed underneath its new home.
  await dbOrTx
    .select({ id: document.id })
    .from(document)
    .where(
      andAll(
        inArray(document.id, orphanIds),
        eq(document.organizationId, organizationId),
      ),
    )
    .orderBy(document.id)
    .for("update");
  const stillActiveLocked = await dbOrTx.query.node.findMany({
    columns: { documentId: true },
    where: {
      documentId: { in: orphanIds },
      status: "active",
    },
  });
  const lockedActiveSet = new Set(stillActiveLocked.map((r) => r.documentId));
  orphanIds = orphanIds.filter((id) => !lockedActiveSet.has(id));
  if (orphanIds.length === 0) return;

  const now = new Date();
  const transitioned = await dbOrTx
    .update(document)
    .set({ status: "trashed", deletedAt: now, updatedAt: now })
    .where(
      andAll(
        inArray(document.id, orphanIds),
        eq(document.organizationId, organizationId),
        eq(document.status, "active"),
      ),
    )
    .returning({ id: document.id });

  const orphanSet = new Set(transitioned.map((row) => row.id));
  await bumpViewerUploadCounts(
    dbOrTx,
    candidates
      .filter((row) => orphanSet.has(row.id) && isViewerUpload(row))
      .map((row) => row.uploadedByViewerId),
    -1,
  );
}

/** Reactivate a soft-trashed doc with ≥1 active placement after restoreNode, so library restores clear the orphan. */
export async function reactivatePlacedDocs(
  organizationId: string,
  documentIds: string[],
  dbOrTx: DbOrTx = db,
): Promise<void> {
  const uniqueIds = [...new Set(documentIds.filter(Boolean))];
  if (uniqueIds.length === 0) return;

  const candidates = await dbOrTx.query.document.findMany({
    columns: { id: true, uploadedByViewerId: true, isAgreement: true },
    where: {
      id: { in: uniqueIds },
      organizationId,
      status: "trashed",
    },
  });
  if (candidates.length === 0) return;

  const candidateIds = candidates.map((candidate) => candidate.id);
  const active = await dbOrTx.query.node.findMany({
    columns: { documentId: true },
    where: {
      documentId: { in: candidateIds },
      status: "active",
    },
  });
  const activeSet = new Set(
    active.map((r) => r.documentId).filter((id): id is string => Boolean(id)),
  );
  const reactivateIds = candidateIds.filter((id) => activeSet.has(id));
  if (reactivateIds.length === 0) return;

  const transitioned = await dbOrTx
    .update(document)
    .set({ status: "active", deletedAt: null, updatedAt: new Date() })
    .where(
      andAll(
        inArray(document.id, reactivateIds),
        eq(document.organizationId, organizationId),
        eq(document.status, "trashed"),
      ),
    )
    .returning({ id: document.id });

  const reactivated = new Set(transitioned.map((row) => row.id));
  await bumpViewerUploadCounts(
    dbOrTx,
    candidates
      .filter((row) => reactivated.has(row.id) && isViewerUpload(row))
      .map((row) => row.uploadedByViewerId),
    1,
  );
}

async function loadPurgeCandidates(
  client: DbOrTx,
  organizationId: string,
  dataRoomId: string,
  uniqueIds: string[],
) {
  // Any placement (any space/status) keeps the document alive.
  const remaining = await client.query.node.findMany({
    columns: { documentId: true },
    where: {
      RAW: (t) =>
        andAll(
          inArray(t.documentId, uniqueIds),
          orAll(
            eq(t.spaceType, "LIBRARY"),
            eq(t.spaceType, "PERSONAL"),
            andAll(eq(t.spaceType, "DATAROOM"), ne(t.dataRoomId, dataRoomId)),
          ),
        ),
    },
  });
  const stillLinked = new Set(remaining.map((r) => r.documentId));
  const orphanIds = uniqueIds.filter((id) => !stillLinked.has(id));
  if (orphanIds.length === 0) return [];

  const roomOnlyDocs = await client.query.document.findMany({
    columns: {
      id: true,
      storageType: true,
      originalFilePath: true,
      externalUri: true,
      isAgreement: true,
      status: true,
      uploadedByViewerId: true,
    },
    where: { id: { in: orphanIds }, organizationId },
    with: {
      DocumentVersions: {
        columns: {
          storageType: true,
          originalFilePath: true,
          externalUri: true,
          transcodedFilePath: true,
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
  return roomOnlyDocs.filter((doc) => !doc.isAgreement);
}

/** Hard-delete room-only docs with no placements left outside this room. */
export async function purgeOrphanRoomDocs(params: {
  organizationId: string;
  dataRoomId: string;
  documentIds: string[];
}): Promise<{ error?: string | undefined; purgedIds: string[] }> {
  const { organizationId, dataRoomId, documentIds } = params;
  const uniqueIds = [...new Set(documentIds)];
  if (uniqueIds.length === 0) return { purgedIds: [] };

  // Read phase inside the transaction: a placement created by a caller
  // in its own just-committed tx must not be invisible to the stillLinked
  // check (was a separate read tx -> stale orphans could be deleted).
  let purgableDocs: Awaited<ReturnType<typeof loadPurgeCandidates>> = [];
  const deletedIds = await db.transaction(async (tx) => {
    purgableDocs = await loadPurgeCandidates(
      tx,
      organizationId,
      dataRoomId,
      uniqueIds,
    );
    if (purgableDocs.length === 0) return new Set<string>();
    const purgableIds = purgableDocs.map((purgableDoc) => purgableDoc.id);
    const locked = await tx
      .select({
        id: document.id,
        status: document.status,
        uploadedByViewerId: document.uploadedByViewerId,
      })
      .from(document)
      .where(
        andAll(
          inArray(document.id, purgableIds),
          eq(document.organizationId, organizationId),
        ),
      )
      .orderBy(document.id)
      .for("update");
    const freshById = new Map(locked.map((row) => [row.id, row]));

    // Retention: deleting the row cascades its views and any agreement
    // acceptances on them. Retained docs stay as placement-less rows.
    const retainedIds = await documentIdsWithViewAcceptances(tx, purgableIds);
    const deletableIds = purgableIds.filter((id) => !retainedIds.has(id));

    const deleted =
      deletableIds.length > 0
        ? await tx
            .delete(document)
            .where(
              andAll(
                inArray(document.id, deletableIds),
                eq(document.organizationId, organizationId),
                notExists(
                  tx
                    .select({ one: sql`1` })
                    .from(node)
                    .where(
                      andAll(
                        eq(node.documentId, document.id),
                        eq(node.organizationId, organizationId),
                      ),
                    ),
                ),
              ),
            )
            .returning({ id: document.id })
        : [];
    const justDeleted = new Set(deleted.map((row) => row.id));

    await bumpViewerUploadCounts(
      tx,
      purgableDocs
        .filter((doc) => {
          const fresh = freshById.get(doc.id);
          return (
            justDeleted.has(doc.id) &&
            fresh?.status === "active" &&
            isViewerUpload(doc)
          );
        })
        .map((doc) => doc.uploadedByViewerId),
      -1,
    );
    return justDeleted;
  });
  if (deletedIds.size === 0) return { purgedIds: [] };

  const toDelete = purgableDocs.filter((doc) => deletedIds.has(doc.id));
  const storageError = await deleteDocFiles(
    organizationId,
    toDelete.map((d) => ({
      id: d.id,
      storageType: d.storageType,
      originalFilePath: d.originalFilePath,
      externalUri: d.externalUri,
      versions: d.DocumentVersions,
    })),
  );
  if (storageError.error) {
    // Rows are gone; log for the sweep if the blob purge fails.
    console.error(storageError.error, {
      organizationId,
      orphanedDocumentIds: [...deletedIds],
    });
  }

  return { purgedIds: [...deletedIds] };
}
