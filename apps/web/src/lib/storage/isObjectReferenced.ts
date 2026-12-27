import "server-only";

import { and, db, eq, inArray, or, type DbOrTx } from "@hvelv/db";
import {
  BulkDownloadArchive,
  document,
  DocumentVersion,
  page,
} from "@hvelv/db/schema";

/** Org-scoped document/version/page keys only; node and import-ledger rows are not counted. */
export async function isObjectReferenced(
  organizationId: string,
  key: string,
  client: DbOrTx = db,
): Promise<boolean> {
  return (await isObjectReferencedMany(organizationId, [key], client)).size > 0;
}

export async function isObjectReferencedMany(
  organizationId: string,
  keys: readonly string[],
  client: DbOrTx = db,
): Promise<Set<string>> {
  const wanted = [...new Set(keys.filter(Boolean))];
  const referenced = new Set<string>();
  if (wanted.length === 0) return referenced;

  const [docRows, versionRows, archiveRows, pageRows] = await Promise.all([
    client
      .select({
        originalFilePath: document.originalFilePath,
        externalUri: document.externalUri,
      })
      .from(document)
      .where(
        and(
          eq(document.organizationId, organizationId),
          or(
            inArray(document.originalFilePath, wanted),
            inArray(document.externalUri, wanted),
          ),
        ),
      ),
    client
      .select({
        originalFilePath: DocumentVersion.originalFilePath,
        transcodedFilePath: DocumentVersion.transcodedFilePath,
        convertedPdfPath: DocumentVersion.convertedPdfPath,
      })
      .from(DocumentVersion)
      .innerJoin(document, eq(DocumentVersion.documentId, document.id))
      .where(
        and(
          eq(document.organizationId, organizationId),
          or(
            inArray(DocumentVersion.transcodedFilePath, wanted),
            inArray(DocumentVersion.originalFilePath, wanted),
            inArray(DocumentVersion.convertedPdfPath, wanted),
          ),
        ),
      ),
    client
      .select({ zipKey: BulkDownloadArchive.zipKey })
      .from(BulkDownloadArchive)
      .where(
        and(
          eq(BulkDownloadArchive.organizationId, organizationId),
          inArray(BulkDownloadArchive.zipKey, wanted),
        ),
      ),
    client
      .select({ originalPath: page.originalPath })
      .from(page)
      .innerJoin(
        DocumentVersion,
        eq(page.documentVersionId, DocumentVersion.id),
      )
      .innerJoin(document, eq(DocumentVersion.documentId, document.id))
      .where(
        and(
          eq(document.organizationId, organizationId),
          inArray(page.originalPath, wanted),
        ),
      ),
  ]);

  for (const row of docRows) {
    if (row.originalFilePath) referenced.add(row.originalFilePath);
    if (row.externalUri) referenced.add(row.externalUri);
  }
  for (const row of versionRows) {
    if (row.originalFilePath) referenced.add(row.originalFilePath);
    if (row.transcodedFilePath) referenced.add(row.transcodedFilePath);
    if (row.convertedPdfPath) referenced.add(row.convertedPdfPath);
  }
  for (const row of pageRows) {
    if (row.originalPath) referenced.add(row.originalPath);
  }
  for (const row of archiveRows) {
    if (row.zipKey) referenced.add(row.zipKey);
  }
  return referenced;
}
