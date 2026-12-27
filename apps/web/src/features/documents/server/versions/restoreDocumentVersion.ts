import "server-only";

import { and, db, eq, isNull } from "@hvelv/db";
import {
  AgreementResponse,
  dataRoomBoardItemSubmission,
  document,
  DocumentVersion,
  DocumentVersionOperation,
  Link,
} from "@hvelv/db/schema";

import { resolveProcessingTaskId } from "@/features/documents/server/versions/queueVersionProcessing";
import { ApiError } from "@/lib/api/errors";
import {
  isEffectiveDownloadOnly,
  isPageConvertibleType,
} from "@/lib/constants/fileTypes";
import { advisoryXactLock } from "@/lib/db/advisoryLock";
import { documentVersionLockKey } from "@/lib/db/lockKeys";
import { isUniqueViolation } from "@/lib/db/pgDriverError";
import { emitWebhook } from "@/lib/webhooks/emit";

export type RestoreVersionInput = {
  organizationId: string;
  documentId: string;
  versionId: string;
  actorId: string | null;
  actorKind?: string | undefined;
  reasonCode?: string | null | undefined;
  source?: string | undefined;
  idempotencyKeyHash?: string | null | undefined;
  expectedRowVersion?: number | null | undefined;
};

export type RestoreVersionResult = {
  operationId: string | null;
  previousVersionId: string;
  previousVersionNumber: number;
  targetVersionId: string;
  targetVersionNumber: number;
  noOp: boolean;
  replayed: boolean;
  document: { id: string; name: string };
};

function conflict(message: string): ApiError {
  return new ApiError({ code: "conflict", message });
}

export async function restoreDocumentVersion(
  input: RestoreVersionInput,
): Promise<RestoreVersionResult> {
  const now = new Date();
  const actorKind = input.actorKind ?? "USER";
  const source = input.source ?? "dashboard";

  try {
    return await db.transaction(async (tx) => {
      await advisoryXactLock(
        tx,
        documentVersionLockKey(input.organizationId, input.documentId),
      );

      if (input.idempotencyKeyHash) {
        const [prior] = await tx
          .select({
            id: DocumentVersionOperation.id,
            documentId: DocumentVersionOperation.documentId,
            operationType: DocumentVersionOperation.operationType,
            status: DocumentVersionOperation.status,
            previousVersionId: DocumentVersionOperation.previousVersionId,
            previousVersionNumber:
              DocumentVersionOperation.previousVersionNumber,
            targetVersionId: DocumentVersionOperation.targetVersionId,
            targetVersionNumber: DocumentVersionOperation.targetVersionNumber,
          })
          .from(DocumentVersionOperation)
          .where(
            and(
              eq(DocumentVersionOperation.organizationId, input.organizationId),
              eq(
                DocumentVersionOperation.idempotencyKeyHash,
                input.idempotencyKeyHash,
              ),
            ),
          )
          .limit(1);
        if (prior) {
          if (
            prior.documentId !== input.documentId ||
            prior.targetVersionId !== input.versionId ||
            prior.operationType !== "RESTORE" ||
            prior.status !== "COMPLETED"
          ) {
            throw conflict(
              "Idempotency key was already used with different input.",
            );
          }
          const [replayDoc] = await tx
            .select({ name: document.name })
            .from(document)
            .where(
              and(
                eq(document.id, input.documentId),
                eq(document.organizationId, input.organizationId),
              ),
            )
            .limit(1);
          const prevId = prior.previousVersionId ?? input.versionId;
          const prevNum = prior.previousVersionNumber ?? 0;
          return {
            operationId: prior.id,
            previousVersionId: prevId,
            previousVersionNumber: prevNum,
            targetVersionId: prior.targetVersionId,
            targetVersionNumber: prior.targetVersionNumber,
            noOp: true,
            replayed: true,
            document: { id: input.documentId, name: replayDoc?.name ?? "" },
          };
        }
      }

      const [doc] = await tx
        .select({
          name: document.name,
          isAgreement: document.isAgreement,
          downloadOnly: document.downloadOnly,
          downloadOnlyIntent: document.downloadOnlyIntent,
          sourceLinkId: document.sourceLinkId,
          sourceViewId: document.sourceViewId,
          uploadedByViewerId: document.uploadedByViewerId,
          rowVersion: document.rowVersion,
        })
        .from(document)
        .where(
          and(
            eq(document.id, input.documentId),
            eq(document.organizationId, input.organizationId),
            eq(document.status, "active"),
            isNull(document.deletedAt),
          ),
        )
        .for("update");
      if (!doc)
        throw new ApiError({
          code: "not_found",
          message: "Document not found",
        });

      if (
        input.expectedRowVersion != null &&
        doc.rowVersion !== input.expectedRowVersion
      ) {
        throw new ApiError({
          code: "precondition_failed",
          message: "Document changed while restoring. Refresh and try again.",
        });
      }

      const [target] = await tx
        .select({
          id: DocumentVersion.id,
          versionNumber: DocumentVersion.versionNumber,
          type: DocumentVersion.type,
          contentType: DocumentVersion.contentType,
          storageType: DocumentVersion.storageType,
          externalUri: DocumentVersion.externalUri,
          originalFilePath: DocumentVersion.originalFilePath,
          originalFileName: DocumentVersion.originalFileName,
          fileSize: DocumentVersion.fileSize,
          pageCount: DocumentVersion.pageCount,
          processingStatus: DocumentVersion.processingStatus,
          hasPages: DocumentVersion.hasPages,
          updatedAt: DocumentVersion.updatedAt,
        })
        .from(DocumentVersion)
        .where(
          and(
            eq(DocumentVersion.id, input.versionId),
            eq(DocumentVersion.documentId, input.documentId),
          ),
        )
        .limit(1);
      if (!target)
        throw new ApiError({ code: "not_found", message: "Version not found" });

      // Non-task types (image/sheet/csv/download-only/external) never reach
      // COMPLETED — they stay PENDING by design and are always restorable.
      const processingTaskId = await resolveProcessingTaskId({
        versionId: target.id,
        type: target.type,
        contentType: target.contentType,
        fileSize: target.fileSize,
      });
      if (
        processingTaskId !== null &&
        target.processingStatus !== "COMPLETED"
      ) {
        throw conflict("Only a fully processed version can be restored.");
      }
      if (
        !target.hasPages &&
        isPageConvertibleType(target.type ?? target.contentType ?? "")
      ) {
        throw conflict(
          "This version has no rendered pages and cannot be restored.",
        );
      }
      if (doc.isAgreement) {
        throw conflict("Agreement documents cannot be restored.");
      }

      const [agreementLink] = await tx
        .select({ id: Link.id })
        .from(Link)
        .where(
          and(
            eq(Link.organizationId, input.organizationId),
            eq(Link.agreementDocumentId, input.documentId),
          ),
        )
        .limit(1);
      if (agreementLink) {
        throw conflict(
          "This document is attached to an agreement and cannot be restored.",
        );
      }
      const [agreementResponse] = await tx
        .select({ id: AgreementResponse.id })
        .from(AgreementResponse)
        .where(eq(AgreementResponse.documentId, input.documentId))
        .limit(1);
      if (agreementResponse) {
        throw conflict(
          "This document has accepted agreements and cannot be restored.",
        );
      }

      if (doc.uploadedByViewerId || doc.sourceViewId) {
        throw conflict("Viewer-submitted documents cannot be restored.");
      }
      const [submission] = await tx
        .select({ status: dataRoomBoardItemSubmission.status })
        .from(dataRoomBoardItemSubmission)
        .where(eq(dataRoomBoardItemSubmission.documentId, input.documentId))
        .limit(1);
      if (
        submission?.status === "PENDING_REVIEW" ||
        submission?.status === "APPROVED"
      ) {
        throw conflict("This document is under review and cannot be restored.");
      }
      if (doc.sourceLinkId) {
        const [sourceLink] = await tx
          .select({ linkType: Link.linkType })
          .from(Link)
          .where(
            and(
              eq(Link.id, doc.sourceLinkId),
              eq(Link.organizationId, input.organizationId),
            ),
          )
          .limit(1);
        if (sourceLink?.linkType === "FILE_REQUEST_LINK") {
          throw conflict("Viewer-submitted documents cannot be restored.");
        }
      }

      const [previous] = await tx
        .select({
          id: DocumentVersion.id,
          versionNumber: DocumentVersion.versionNumber,
          updatedAt: DocumentVersion.updatedAt,
        })
        .from(DocumentVersion)
        .where(
          and(
            eq(DocumentVersion.documentId, input.documentId),
            eq(DocumentVersion.isPrimary, true),
          ),
        )
        .limit(1);
      if (!previous)
        throw conflict("Document has no primary version to restore from.");

      const recordOperation = () =>
        tx
          .insert(DocumentVersionOperation)
          .values({
            organizationId: input.organizationId,
            documentId: input.documentId,
            operationType: "RESTORE",
            previousVersionId: previous.id,
            previousVersionNumber: previous.versionNumber,
            targetVersionId: target.id,
            targetVersionNumber: target.versionNumber,
            actorId: input.actorId,
            reason: input.reasonCode ?? null,
            idempotencyKeyHash: input.idempotencyKeyHash ?? null,
            status: "COMPLETED",
          })
          .returning({ id: DocumentVersionOperation.id });

      if (previous.id === target.id) {
        let operationId: string | null = null;
        if (input.idempotencyKeyHash) {
          const [op] = await recordOperation();
          operationId = op?.id ?? null;
        }
        return {
          operationId,
          previousVersionId: previous.id,
          previousVersionNumber: previous.versionNumber,
          targetVersionId: target.id,
          targetVersionNumber: target.versionNumber,
          noOp: true,
          replayed: false,
          document: { id: input.documentId, name: doc.name },
        };
      }

      // Preserve historical timestamps; only document.updatedAt advances.
      await tx
        .update(DocumentVersion)
        .set({ isPrimary: false, updatedAt: previous.updatedAt })
        .where(
          and(
            eq(DocumentVersion.documentId, input.documentId),
            eq(DocumentVersion.isPrimary, true),
          ),
        );
      await tx
        .update(DocumentVersion)
        .set({ isPrimary: true, updatedAt: target.updatedAt })
        .where(eq(DocumentVersion.id, target.id));

      const [operation] = await recordOperation();

      // Personal-only documents are private: never emit an org webhook.
      const placements = await tx.query.node.findMany({
        columns: { spaceType: true },
        where: {
          documentId: input.documentId,
          organizationId: input.organizationId,
          status: "active",
        },
      });
      const hasSharedPlacement = placements.some(
        (placement) => placement.spaceType !== "PERSONAL",
      );
      if (hasSharedPlacement) {
        await emitWebhook({
          tx,
          organizationId: input.organizationId,
          operation: { object: "document", action: "version_restored" },
          record: {
            document: {
              id: input.documentId,
              name: doc.name,
              versionId: target.id,
              fromVersionNumber: previous.versionNumber,
              toVersionNumber: target.versionNumber,
              operationId: operation?.id ?? null,
            },
            actorKind,
            source,
          },
          userId: input.actorId,
        });
      }

      const updated = await tx
        .update(document)
        .set({
          originalFilePath: target.originalFilePath,
          originalFileName: target.originalFileName,
          externalUri: target.externalUri,
          contentType: target.contentType,
          type: target.type,
          fileSize: target.fileSize,
          pageCount: target.pageCount,
          storageType: target.storageType,
          downloadOnly: isEffectiveDownloadOnly({
            downloadOnly: doc.downloadOnlyIntent,
            type: target.type,
            contentType: target.contentType,
            fileSize: target.fileSize,
          }),
          updatedAt: now,
          rowVersion: doc.rowVersion + 1,
        })
        .where(
          and(
            eq(document.id, input.documentId),
            eq(document.organizationId, input.organizationId),
            eq(document.status, "active"),
            isNull(document.deletedAt),
          ),
        )
        .returning({ id: document.id });
      if (updated.length === 0) {
        throw new ApiError({
          code: "not_found",
          message: "Document not found",
        });
      }

      return {
        operationId: operation?.id ?? null,
        previousVersionId: previous.id,
        previousVersionNumber: previous.versionNumber,
        targetVersionId: target.id,
        targetVersionNumber: target.versionNumber,
        noOp: false,
        replayed: false,
        document: { id: input.documentId, name: doc.name },
      };
    });
  } catch (error) {
    // Concurrent cross-document restore reusing this key: the per-document
    // lock cannot serialize it and the unique index aborts this tx. Replay
    // the winner's outcome (or conflict) instead of a raw 23505-as-500.
    if (!input.idempotencyKeyHash || !isUniqueViolation(error)) throw error;
    const [prior] = await db
      .select({
        id: DocumentVersionOperation.id,
        documentId: DocumentVersionOperation.documentId,
        operationType: DocumentVersionOperation.operationType,
        status: DocumentVersionOperation.status,
        previousVersionId: DocumentVersionOperation.previousVersionId,
        previousVersionNumber: DocumentVersionOperation.previousVersionNumber,
        targetVersionId: DocumentVersionOperation.targetVersionId,
        targetVersionNumber: DocumentVersionOperation.targetVersionNumber,
      })
      .from(DocumentVersionOperation)
      .where(
        and(
          eq(DocumentVersionOperation.organizationId, input.organizationId),
          eq(
            DocumentVersionOperation.idempotencyKeyHash,
            input.idempotencyKeyHash,
          ),
        ),
      )
      .limit(1);
    if (!prior) throw error;
    if (
      prior.documentId !== input.documentId ||
      prior.targetVersionId !== input.versionId ||
      prior.operationType !== "RESTORE" ||
      prior.status !== "COMPLETED"
    ) {
      throw conflict("Idempotency key was already used with different input.");
    }
    const [replayDoc] = await db
      .select({ name: document.name })
      .from(document)
      .where(
        and(
          eq(document.id, input.documentId),
          eq(document.organizationId, input.organizationId),
        ),
      )
      .limit(1);
    return {
      operationId: prior.id,
      previousVersionId: prior.previousVersionId ?? input.versionId,
      previousVersionNumber: prior.previousVersionNumber ?? 0,
      targetVersionId: prior.targetVersionId,
      targetVersionNumber: prior.targetVersionNumber,
      noOp: true,
      replayed: true,
      document: { id: input.documentId, name: replayDoc?.name ?? "" },
    };
  }
}
