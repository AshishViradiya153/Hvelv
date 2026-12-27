import "server-only";

import { eq, inArray, type DbOrTx } from "@hvelv/db";
import { node } from "@hvelv/db/schema";

import { permanentDeleteNodesTx } from "@/features/content/server/nodes/service";
import { andAll } from "@/lib/db/sqlPredicates";
import {
  deleteOrphanedDocuments,
  fetchDocumentCandidates,
} from "@/lib/deletion/orphanedDocuments";

export type PurgedPersonalDocument = {
  storageType: "S3_PATH" | "EXTERNAL";
  originalFilePath: string | null;
  externalUri: string | null;
  versions: Array<{
    storageType: "S3_PATH" | "EXTERNAL";
    originalFilePath: string | null;
    externalUri: string | null;
    transcodedFilePath: string | null;
    convertedPdfPath: string | null;
    pages: Array<{ originalPath: string | null }>;
  }>;
};

/** Remove a member's private tree; never transfer it to the org owner. */
export async function purgePersonalSpace(
  tx: DbOrTx,
  organizationId: string,
  ownerId: string,
): Promise<PurgedPersonalDocument[]> {
  const personalFilter = (t: typeof node) =>
    andAll(
      eq(t.organizationId, organizationId),
      eq(t.spaceType, "PERSONAL"),
      eq(t.ownerId, ownerId),
    );

  const documentNodes = await tx.query.node.findMany({
    columns: { id: true, documentId: true },
    where: {
      RAW: (t) => andAll(personalFilter(t), eq(t.nodeType, "DOCUMENT")),
    },
  });
  const documentIds = [
    ...new Set(
      documentNodes
        .map((row) => row.documentId)
        .filter((id): id is string => Boolean(id)),
    ),
  ];

  // Agreements are legal records: retain them and their acceptance history (hard-deleting would abort
  // member removal via the acceptance FK); detach placements to the personal root to skip purges.
  const agreementDocIds = new Set(
    documentIds.length > 0
      ? (
          await tx.query.document.findMany({
            columns: { id: true },
            where: {
              RAW: (t) =>
                andAll(
                  eq(t.organizationId, organizationId),
                  eq(t.isAgreement, true),
                  inArray(t.id, documentIds),
                ),
            },
          })
        ).map((row) => row.id)
      : [],
  );
  const retainedNodeIds = new Set(
    documentNodes
      .filter((row) => row.documentId && agreementDocIds.has(row.documentId))
      .map((row) => row.id),
  );
  if (retainedNodeIds.size > 0) {
    await tx
      .update(node)
      .set({ parentId: null, originalParentId: null })
      .where(inArray(node.id, [...retainedNodeIds]));
  }

  // Roots and orphans seed the batch; one delete removes each whole subtree.
  const leftovers = await tx.query.node.findMany({
    columns: { id: true, parentId: true },
    where: { RAW: (t) => personalFilter(t) },
  });
  const leftoverIds = new Set(leftovers.map((row) => row.id));
  const doomedIds = new Set<string>();
  for (const row of leftovers) {
    if (retainedNodeIds.has(row.id)) continue;
    if (!row.parentId || !leftoverIds.has(row.parentId)) {
      doomedIds.add(row.id);
    }
  }
  await permanentDeleteNodesTx(tx, {
    organizationId,
    nodeIds: [...doomedIds],
    scope: { spaceType: "PERSONAL", organizationId, ownerId },
  });

  const candidates = await fetchDocumentCandidates(
    tx,
    organizationId,
    documentIds.filter((id) => !agreementDocIds.has(id)),
  );
  const deleted = await deleteOrphanedDocuments(tx, organizationId, candidates);

  return deleted.map((candidate) => ({
    storageType: candidate.storageType,
    originalFilePath: candidate.originalFilePath,
    externalUri: candidate.externalUri,
    versions: candidate.DocumentVersions,
  }));
}
