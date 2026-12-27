import "server-only";

import { and, db, eq } from "@hvelv/db";
import { document, DocumentVersion } from "@hvelv/db/schema";

import { assertNotLinkScoped, type ApiActor } from "@/features/auth/server";
import { dataroomIdsForDocument } from "@/features/documents/server/placement/roomPlacements";
import { findDocument } from "@/features/documents/server/service/documents.service";
import { ApiError } from "@/lib/api/errors";
import { auditVersionRenamed } from "@/lib/audit/dataroomAdminAudit";
import { withPreservedExt } from "@/lib/utils/file/fileNameParts";

/** Rename one version's filename (extension preserved). */
export async function renameDocumentVersion(
  actor: ApiActor,
  documentId: string,
  versionId: string,
  name: string,
  auditUser?: {
    id: string;
    name: string | null;
    email: string;
  },
): Promise<{ previousName: string | null } | null> {
  assertNotLinkScoped(actor, "Link-scoped keys cannot rename versions");
  const doc = await findDocument(actor, documentId);
  if (!doc) return null;
  const version = await db.query.DocumentVersion.findFirst({
    where: { id: versionId, documentId },
    columns: {
      id: true,
      originalFileName: true,
      versionNumber: true,
      isPrimary: true,
    },
  });
  if (!version) {
    throw new ApiError({ code: "not_found", message: "Version not found" });
  }
  const finalName = withPreservedExt(version.originalFileName ?? "", name);
  const now = new Date();
  await db.transaction(async (tx) => {
    // Lock document -> version (same order as restore/processing) and re-read
    // isPrimary under the lock: a concurrent restore may have swapped the
    // primary since the pre-tx read, and the document row mirrors it.
    const [lockedDoc] = await tx
      .select({ id: document.id })
      .from(document)
      .where(eq(document.id, documentId))
      .for("update");
    if (!lockedDoc) {
      throw new ApiError({ code: "not_found", message: "Document not found" });
    }
    const [lockedVersion] = await tx
      .select({ id: DocumentVersion.id, isPrimary: DocumentVersion.isPrimary })
      .from(DocumentVersion)
      .where(
        and(
          eq(DocumentVersion.id, versionId),
          eq(DocumentVersion.documentId, documentId),
        ),
      )
      .for("update");
    if (!lockedVersion) {
      throw new ApiError({ code: "not_found", message: "Version not found" });
    }
    await tx
      .update(DocumentVersion)
      .set({ originalFileName: finalName, updatedAt: now })
      .where(eq(DocumentVersion.id, versionId));
    // The document row mirrors the primary version's file name.
    if (lockedVersion.isPrimary) {
      await tx
        .update(document)
        .set({ originalFileName: finalName, updatedAt: now })
        .where(eq(document.id, documentId));
    }
  });

  const user = auditUser ?? { id: actor.userId, name: null, email: "" };
  const auditCtx = {
    organizationId: actor.organizationId,
    user,
    document: { id: doc.id, name: doc.name },
    versionId,
    versionNumber: version.versionNumber,
    previousName: version.originalFileName ?? undefined,
  };
  const roomIds = await dataroomIdsForDocument(
    documentId,
    actor.organizationId,
  );
  if (roomIds.length === 0) {
    auditVersionRenamed({ ...auditCtx, dataRoomId: "" });
  } else {
    for (const dataRoomId of roomIds) {
      auditVersionRenamed({ ...auditCtx, dataRoomId });
    }
  }
  return { previousName: version.originalFileName };
}
