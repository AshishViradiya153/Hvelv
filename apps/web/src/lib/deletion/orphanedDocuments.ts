import "server-only";

import { eq, inArray, notExists, sql, type DbOrTx } from "@hvelv/db";
import { document, node } from "@hvelv/db/schema";

import { documentIdsWithViewAcceptances } from "@/features/agreements/server/agreementGuard";
import { chunkArray } from "@/lib/async/mapWithConcurrency";
import { andAll } from "@/lib/db/sqlPredicates";

type DocumentVersionSnapshot = {
  storageType: "S3_PATH" | "EXTERNAL";
  originalFilePath: string | null;
  externalUri: string | null;
  transcodedFilePath: string | null;
  convertedPdfPath: string | null;
  pages: Array<{ originalPath: string | null }>;
  bucket: string | null;
  region: string | null;
  provider: string | null;
  endpoint: string | null;
  credentialId: string | null;
  keyPrefix: string | null;
  forcePathStyle: boolean | null;
};

export type DocumentCandidate = {
  id: string;
  name: string;
  storageType: "S3_PATH" | "EXTERNAL";
  originalFilePath: string | null;
  externalUri: string | null;
  DocumentVersions: DocumentVersionSnapshot[];
};

export async function fetchDocumentCandidates(
  tx: DbOrTx,
  organizationId: string,
  documentIds: string[],
): Promise<DocumentCandidate[]> {
  return tx.query.document.findMany({
    columns: {
      id: true,
      name: true,
      storageType: true,
      originalFilePath: true,
      externalUri: true,
    },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.organizationId, organizationId),
          inArray(t.id, documentIds),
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
          pages: { columns: { originalPath: true } },
        },
      },
    },
  });
}

const ORPHAN_CHUNK = 500;

export async function deleteOrphanedDocuments(
  tx: DbOrTx,
  organizationId: string,
  candidates: DocumentCandidate[],
): Promise<DocumentCandidate[]> {
  if (candidates.length === 0) return [];

  const hasNode = new Set<string>();

  for (const chunk of chunkArray(candidates, ORPHAN_CHUNK)) {
    const rows = await tx.query.node.findMany({
      columns: { documentId: true },
      where: {
        RAW: (t) =>
          andAll(
            inArray(
              t.documentId,
              chunk.map((c) => c.id),
            ),
            eq(t.organizationId, organizationId),
          ),
      },
    });
    for (const row of rows) {
      if (row.documentId) hasNode.add(row.documentId);
    }
  }

  const orphaned = candidates.filter((candidate) => !hasNode.has(candidate.id));
  if (orphaned.length === 0) return [];

  // Retention beats orphan cleanup: deleting the row cascades its views and
  // agreement acceptances, which must be retained.
  const retainedIds = await documentIdsWithViewAcceptances(
    tx,
    orphaned.map((c) => c.id),
  );
  const deletable = orphaned.filter((c) => !retainedIds.has(c.id));
  if (deletable.length === 0) return [];

  // Single statement per chunk: re-check reference + org scope in the DELETE,
  // so a placement/restore racing with this sweep can never lose the document.
  const deleted: DocumentCandidate[] = [];
  for (const chunk of chunkArray(deletable, ORPHAN_CHUNK)) {
    const rows = await tx
      .delete(document)
      .where(
        andAll(
          inArray(
            document.id,
            chunk.map((c) => c.id),
          ),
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
      .returning({ id: document.id });
    const deletedIds = new Set(rows.map((r) => r.id));
    deleted.push(...chunk.filter((c) => deletedIds.has(c.id)));
  }

  return deleted;
}
