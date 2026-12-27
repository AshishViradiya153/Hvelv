import "server-only";

import { and, db, eq, inArray, sql } from "@hvelv/db";
import { document, DocumentVersion, node, page } from "@hvelv/db/schema";

import { documentIdsWithViewAcceptances } from "@/features/agreements/server/agreementGuard";
import { emitAudit } from "@/lib/audit/emitAudit";
import { targetForVersionRow } from "@/lib/storage/versionKey";
import type { RecordAuditLogOptions } from "@/lib/tinybird/recordAuditLog";

import { readUnzipState } from "./jobState";
import { deleteOrgObject } from "./storage";

/** Delete objects before rows, then the zip doc; keys stay retry-safe. */
export async function rollbackUnzipJob(opts: {
  organizationId: string;
  zipDocumentId: string;
  organizationMetadata?: unknown;
}): Promise<void> {
  const { organizationId, zipDocumentId } = opts;
  const deleteStoredObject = (
    key: string,
    label: string,
    target?: ReturnType<typeof targetForVersionRow>,
  ) =>
    deleteOrgObject({
      organizationId,
      key,
      organizationMetadata: opts.organizationMetadata,
      label,
      target,
    });
  const zipRow = await db.query.document.findFirst({
    columns: { id: true, name: true, originalFilePath: true, metadata: true },
    where: { id: zipDocumentId, organizationId },
  });

  // Trashed extracted docs are job-owned too; leaving their blobs behind
  // would leak storage the rollback exists to reclaim.
  const extracted = await db
    .select({
      id: document.id,
      name: document.name,
      originalFilePath: document.originalFilePath,
    })
    .from(document)
    .where(
      and(
        eq(document.organizationId, organizationId),
        sql`${document.metadata}->>'unzipSourceDocumentId' = ${zipDocumentId}`,
      ),
    );
  const extractedIds = extracted.map((doc) => doc.id);

  // Acceptance history is immutable: retain such docs (and their bytes)
  // instead of cascading views and compliance records away.
  const retainedIds = await documentIdsWithViewAcceptances(db, [
    zipDocumentId,
    ...extractedIds,
  ]);
  const deleteZip = !retainedIds.has(zipDocumentId);
  const deletableExtracted = extracted.filter(
    (doc) => !retainedIds.has(doc.id),
  );
  const deletableExtractedIds = deletableExtracted.map((doc) => doc.id);
  if (retainedIds.size > 0) {
    console.warn("[unzip-rollback] retaining documents with acceptances", {
      organizationId,
      zipDocumentId,
      retainedDocumentIds: [...retainedIds],
    });
  }

  // Capture placements before deletes cascade them away, for per-room
  // DOCUMENT_DELETED rows (org row when library-only).
  const rollbackDocIds = [
    ...(deleteZip ? [zipDocumentId] : []),
    ...deletableExtractedIds,
  ];
  const rollbackPlacements =
    rollbackDocIds.length > 0
      ? await db
          .select({ documentId: node.documentId, dataRoomId: node.dataRoomId })
          .from(node)
          .where(
            and(
              inArray(node.documentId, rollbackDocIds),
              eq(node.spaceType, "DATAROOM"),
              eq(node.status, "active"),
            ),
          )
      : [];
  const roomsByDocument = new Map<string, Set<string>>();
  for (const placement of rollbackPlacements) {
    if (!placement.documentId || !placement.dataRoomId) continue;
    const rooms =
      roomsByDocument.get(placement.documentId) ?? new Set<string>();
    rooms.add(placement.dataRoomId);
    roomsByDocument.set(placement.documentId, rooms);
  }

  // Collect derived blob keys before the cascade drops their rows.
  // Stamp columns ride along so every delete targets the bucket the
  // bytes actually live in, even after a BYO rotation since extraction.
  const versionStampColumns = {
    bucket: DocumentVersion.bucket,
    region: DocumentVersion.region,
    provider: DocumentVersion.provider,
    endpoint: DocumentVersion.endpoint,
    credentialId: DocumentVersion.credentialId,
    keyPrefix: DocumentVersion.keyPrefix,
    forcePathStyle: DocumentVersion.forcePathStyle,
  } as const;
  const versions =
    deletableExtractedIds.length > 0
      ? await db
          .select({
            id: DocumentVersion.id,
            documentId: DocumentVersion.documentId,
            originalFilePath: DocumentVersion.originalFilePath,
            transcodedFilePath: DocumentVersion.transcodedFilePath,
            convertedPdfPath: DocumentVersion.convertedPdfPath,
            ...versionStampColumns,
          })
          .from(DocumentVersion)
          .where(inArray(DocumentVersion.documentId, deletableExtractedIds))
      : [];
  const versionIds = versions.map((version) => version.id);
  const pages =
    versionIds.length > 0
      ? await db
          .select({
            originalPath: page.originalPath,
            documentVersionId: page.documentVersionId,
          })
          .from(page)
          .where(inArray(page.documentVersionId, versionIds))
      : [];

  const targetByVersionId = new Map(
    versions.map((version) => [version.id, targetForVersionRow(version)]),
  );
  const deletions: Array<{
    key: string;
    target: ReturnType<typeof targetForVersionRow>;
  }> = [];
  const seenKeys = new Set<string>();
  const queueDeletion = (
    key: string | null | undefined,
    target: ReturnType<typeof targetForVersionRow>,
  ) => {
    if (!key?.trim() || seenKeys.has(key)) return;
    seenKeys.add(key);
    deletions.push({ key, target });
  };
  for (const version of versions) {
    const target = targetForVersionRow(version);
    queueDeletion(version.originalFilePath, target);
    queueDeletion(version.transcodedFilePath, target);
    queueDeletion(version.convertedPdfPath, target);
  }
  for (const p of pages) {
    queueDeletion(p.originalPath, targetByVersionId.get(p.documentVersionId));
  }
  // Doc-level originalFilePath duplicates the primary version's key; only
  // queue it (metadata-routed) when no version row covered it.
  for (const doc of deletableExtracted) {
    queueDeletion(doc.originalFilePath, undefined);
  }

  await Promise.all(
    deletions.map(({ key, target }) =>
      deleteStoredObject(key, `extracted blob`, target),
    ),
  );

  if (deletableExtractedIds.length > 0) {
    await db
      .delete(document)
      .where(
        and(
          eq(document.organizationId, organizationId),
          inArray(document.id, deletableExtractedIds),
          sql`${document.metadata}->>'unzipSourceDocumentId' = ${zipDocumentId}`,
        ),
      );
  }

  await deleteEmptyFolders(
    organizationId,
    readUnzipState(zipRow?.metadata)?.createdFolderIds ?? [],
  );

  if (deleteZip && zipRow?.originalFilePath) {
    const [zipPrimary] = await db
      .select(versionStampColumns)
      .from(DocumentVersion)
      .where(
        and(
          eq(DocumentVersion.documentId, zipDocumentId),
          eq(DocumentVersion.isPrimary, true),
        ),
      )
      .limit(1);
    await deleteStoredObject(
      zipRow.originalFilePath,
      `zip doc ${zipDocumentId}`,
      zipPrimary ? targetForVersionRow(zipPrimary) : undefined,
    );
  }
  if (deleteZip) {
    await db.delete(document).where(eq(document.id, zipDocumentId));
  }

  const auditRows: RecordAuditLogOptions[] = [];
  const cleanedDocs = [
    ...deletableExtracted.map((doc) => ({ id: doc.id, name: doc.name })),
    ...(deleteZip && zipRow ? [{ id: zipRow.id, name: zipRow.name }] : []),
  ];
  for (const doc of cleanedDocs) {
    const rooms = [...(roomsByDocument.get(doc.id) ?? [])];
    for (const dataroomId of rooms.length > 0 ? rooms : [""]) {
      auditRows.push({
        organizationId,
        dataroomId,
        action: "DATAROOM_DOCUMENT_PERMANENTLY_DELETED",
        actor: { id: "system", type: "SYSTEM" },
        targets: [
          { type: "document", id: doc.id, metadata: { name: doc.name } },
        ],
        metadata: { reason: "unzip-rollback", zipDocumentId },
      });
    }
  }
  if (auditRows.length > 0) {
    await emitAudit(auditRows, "Unzip rollback");
  }
}

/** Delete folders leaf-first, keeping any that gained (active) content — that content is the user's. */
async function deleteEmptyFolders(
  organizationId: string,
  folderIds: readonly string[],
): Promise<void> {
  const remainingFolders = new Set(folderIds);
  while (remainingFolders.size > 0) {
    const children = await db
      .select({ parentId: node.parentId })
      .from(node)
      .where(
        and(
          eq(node.organizationId, organizationId),
          eq(node.status, "active"),
          inArray(node.parentId, [...remainingFolders]),
        ),
      );
    const parentsWithChildren = new Set(
      children
        .map((child) => child.parentId)
        .filter((id): id is string => !!id),
    );
    const leafIds = [...remainingFolders].filter(
      (id) => !parentsWithChildren.has(id),
    );
    if (leafIds.length === 0) break;
    await db
      .delete(node)
      .where(
        and(
          eq(node.organizationId, organizationId),
          eq(node.nodeType, "FOLDER"),
          inArray(node.id, leafIds),
        ),
      );
    for (const id of leafIds) remainingFolders.delete(id);
  }
}

/** Remove job-created folders left empty; kept folders still hold extracted or user content. */
export async function pruneEmptyCreatedFolders(opts: {
  organizationId: string;
  zipDocumentId: string;
}): Promise<void> {
  const zipRow = await db.query.document.findFirst({
    columns: { metadata: true },
    where: { id: opts.zipDocumentId, organizationId: opts.organizationId },
  });
  const folderIds = readUnzipState(zipRow?.metadata)?.createdFolderIds ?? [];
  if (folderIds.length > 0) {
    await deleteEmptyFolders(opts.organizationId, folderIds);
  }
}
