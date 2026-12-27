import "server-only";

import { and, db, eq, type DbOrTx, type DocumentStorageType } from "@hvelv/db";
import { document, DocumentVersion, node } from "@hvelv/db/schema";
import type { StorageTarget } from "@hvelv/object-storage";

import {
  AGREEMENT_FILE_TYPE_ERROR_MESSAGE,
  isSupportedAgreementFile,
} from "@/features/agreements/shared";
import { isFileAllowedByExtensions, planExtensions } from "@/features/billing";
import {
  assertFeatureAllowed,
  assertPersonalSpace,
  assertUploadSizeAllowed,
  assertVersionCapTx,
  getOrgPlanKey,
} from "@/features/billing/server";
import { assertUploadKeyOwned } from "@/features/documents/server/create/createDocumentShared";
import { assertDocumentStorage } from "@/features/documents/server/service/documentStorage";
import { assertKeyUnclaimed } from "@/features/documents/server/uploads/assertKeyUnclaimed";
import { ApiError } from "@/lib/api/errors";
import { getOrgMetadata } from "@/lib/api/organizationLookup";
import {
  getFileCategoryFromMime,
  isEffectiveDownloadOnly,
  isExternalDocumentType,
} from "@/lib/constants/fileTypes";
import { advisoryXactLock } from "@/lib/db/advisoryLock";
import { documentKeyLockKey } from "@/lib/db/lockKeys";
import { serverMsgTranslator } from "@/lib/i18n/serverMsgTr.server";
import { scanObjectForMalware } from "@/lib/security/uploadScan";
import { defaultSheetNames, sanitizeSheetNames } from "@/lib/sheet/sheetNames";
import { getOrgS3 } from "@/lib/storage/s3Client";
import { targetForPath, toFields } from "@/lib/storage/storageTarget";
import { resolveStoredSize } from "@/lib/storage/storedSize";
import { resolveUploadContentType } from "@/lib/utils/file/sanitizeContentType";
import { emitWebhook } from "@/lib/webhooks/emit";

type AddDocumentVersionInput = {
  documentId: string;
  organizationId: string;
  createdById: string | null;
  key?: string | null | undefined;
  externalUri?: string | null | undefined;
  type?: string | null | undefined;
  contentType?: string | null | undefined;
  fileSize?: number | null | undefined;
  numPages?: number | undefined;
  sheetNames?: Array<string | null> | undefined;
  versionName?: string | null | undefined;
  originalFileName?: string | null | undefined;
  makePrimary?: boolean | undefined;
  storageTarget?: StorageTarget | undefined;
  /** Actor role for the agreement gate; system flows pass systemActor. */
  actorRole?: "owner" | "admin" | "member" | undefined;
  /** Explicit system path (viewer collect replace, storage import): skip actor gate. */
  systemActor?: boolean | undefined;
  tx?: DbOrTx | undefined;
  onCreated?: ((tx: DbOrTx) => Promise<void>) | undefined;
  onReused?: ((tx: DbOrTx) => Promise<void>) | undefined;
};

type NewVersion = {
  id: string;
  versionNumber: number;
  type: string | null;
  contentType: string | null;
  fileSize: number;
  isAgreement: boolean;
  downloadOnly: boolean;
  /** An idempotent retry returned the row it already wrote. */
  reused: boolean;
};

async function queueVersionProcessing(
  opts: {
    versionId: string;
    type: string | null;
    contentType: string | null;
    fileSize: number | null;
    downloadOnly?: boolean | undefined;
  },
  organizationId: string,
): Promise<void> {
  if (isEffectiveDownloadOnly(opts)) return;

  // Deferred: version creation must not wait on a Trigger.dev round trip.
  const { queueAfterResponse } =
    await import("@/features/documents/server/versions/queueVersionProcessing");
  await queueAfterResponse([opts], { organizationId });
}

/** Shared version insert (dashboard + collect replace). */
export async function addDocumentVersionCore(
  input: AddDocumentVersionInput,
): Promise<NewVersion> {
  const {
    documentId,
    organizationId,
    createdById,
    key,
    externalUri,
    contentType,
    fileSize,
    numPages,
    versionName,
    originalFileName,
    makePrimary = true,
    storageTarget,
    onCreated,
    onReused,
  } = input;

  const providedType = input.type ?? undefined;
  const storageType: DocumentStorageType = isExternalDocumentType(providedType)
    ? "EXTERNAL"
    : "S3_PATH";
  // External (Notion/Link) versions legitimately carry no upload key.
  assertUploadKeyOwned(organizationId, key, storageType);
  assertDocumentStorage({ type: providedType, key, externalUri, storageType });

  // Stamp where the bytes live (see createDocument): derive the authoritative
  // target when the caller uploaded without handing theirs over.
  const effectiveStorageTarget =
    storageTarget ??
    (key
      ? targetForPath({
          organizationId,
          organizationMetadata:
            (await getOrgMetadata(organizationId))?.metadata ?? null,
          filePath: key,
        })
      : undefined);
  const uploadS3 =
    key && effectiveStorageTarget
      ? await getOrgS3(organizationId, key, {
          target: effectiveStorageTarget,
        })
      : undefined;
  const storedSize = await resolveStoredSize({
    organizationId,
    storageType,
    key,
    claimedSize: fileSize ?? null,
    s3: uploadS3,
    // Bind the upload to its creator like single-create (system flows skip).
    ...(input.systemActor
      ? {}
      : { expectedCreatedBy: createdById ?? undefined }),
  });
  // Scan before any row exists: bytes in S3 are untrusted until proven otherwise.
  if (key) {
    await scanObjectForMalware({
      organizationId,
      key,
      fileName: originalFileName ?? null,
      declaredContentType: contentType,
      s3: uploadS3,
    });
  }
  const safeContentType =
    storageType === "EXTERNAL"
      ? contentType
      : resolveUploadContentType({
          declaredType: contentType,
          fileName: originalFileName ?? null,
        });
  const type =
    providedType || getFileCategoryFromMime(safeContentType || "") || null;

  // Plan-extension gate (create/start-upload already had it; add-version
  // lacked it). System flows pass systemActor and skip, mirroring create.
  if (!input.systemActor && storageType !== "EXTERNAL") {
    const allowedExts = planExtensions(await getOrgPlanKey(organizationId));
    if (
      !isFileAllowedByExtensions(
        { name: originalFileName ?? "", type: safeContentType },
        allowedExts,
      )
    ) {
      throw new ApiError({
        code: "exceeded_limit",
        message: "This file type is not available on your plan.",
      });
    }
  }

  // Sanitize + generate defaults: malformed/empty sheet names must never block
  // version creation or reach the DB.
  const finalSheetNames = (() => {
    if (type !== "sheet") return [];
    const names = sanitizeSheetNames(input.sheetNames);
    return names.length > 0 ? names : defaultSheetNames(1);
  })();

  const persist = async (tx: DbOrTx) => {
    const locked = await tx
      .select({
        id: document.id,
        isAgreement: document.isAgreement,
        isArchived: document.isArchived,
        downloadOnly: document.downloadOnly,
        downloadOnlyIntent: document.downloadOnlyIntent,
      })
      .from(document)
      .where(
        and(
          eq(document.id, documentId),
          eq(document.organizationId, organizationId),
          eq(document.status, "active"),
        ),
      )
      .for("update");

    const documentRow = locked[0];
    if (!documentRow) {
      throw new ApiError({ code: "not_found", message: "Document not found" });
    }

    const isAgreement = Boolean(documentRow.isAgreement);
    const preservedDownloadOnly = Boolean(documentRow.downloadOnlyIntent);

    if (isAgreement) {
      if (documentRow.isArchived) {
        throw new ApiError({
          code: "bad_request",
          message: "Cannot add versions to an archived agreement",
        });
      }
      // Create and mark-as-agreement both gate the plan feature; uploading a
      // new agreement version must not bypass it. System flows skip actor
      // gates, like the permission check below.
      if (!input.systemActor) {
        await assertFeatureAllowed(
          organizationId,
          "oneClickNda",
          "Agreements require the Business plan. Upgrade to manage agreements.",
        );
      }
      if (
        !input.systemActor &&
        input.actorRole !== "owner" &&
        input.actorRole !== "admin"
      ) {
        throw new ApiError({
          code: "forbidden",
          message: "Adding versions to an agreement requires the Admin role",
        });
      }
    }

    if (key) {
      await advisoryXactLock(tx, documentKeyLockKey(organizationId, key));
      const existingVersion = await tx.query.DocumentVersion.findFirst({
        where: { documentId, originalFilePath: key },
        orderBy: { versionNumber: "desc" },
      });
      if (existingVersion) {
        if (makePrimary && !existingVersion.isPrimary) {
          await tx
            .update(DocumentVersion)
            .set({ isPrimary: false })
            .where(
              and(
                eq(DocumentVersion.documentId, documentId),
                eq(DocumentVersion.isPrimary, true),
              ),
            );
          await tx
            .update(DocumentVersion)
            .set({ isPrimary: true })
            .where(eq(DocumentVersion.id, existingVersion.id));
          const mirrored = await tx
            .update(document)
            .set({
              originalFilePath: existingVersion.originalFilePath,
              originalFileName: existingVersion.originalFileName,
              externalUri: existingVersion.externalUri,
              contentType: existingVersion.contentType,
              type: existingVersion.type,
              fileSize: existingVersion.fileSize,
              pageCount: existingVersion.pageCount,
              storageType: existingVersion.storageType,
              downloadOnly:
                preservedDownloadOnly ||
                isEffectiveDownloadOnly({
                  downloadOnly: false,
                  type: existingVersion.type,
                  contentType: existingVersion.contentType,
                  fileSize: existingVersion.fileSize,
                }),
              updatedAt: new Date(),
            })
            .where(
              and(
                eq(document.id, documentId),
                eq(document.organizationId, organizationId),
                eq(document.status, "active"),
              ),
            )
            .returning({ id: document.id });
          if (mirrored.length === 0) {
            throw new ApiError({
              code: "not_found",
              message: "Document not found",
            });
          }
        }
        await onReused?.(tx);
        return {
          ...existingVersion,
          isPrimary: makePrimary ? true : existingVersion.isPrimary,
          isAgreement: Boolean(documentRow.isAgreement),
          downloadOnly:
            preservedDownloadOnly ||
            isEffectiveDownloadOnly({
              downloadOnly: false,
              type: existingVersion.type,
              contentType: existingVersion.contentType,
              fileSize: existingVersion.fileSize,
            }),
          reused: true,
        };
      }
      await assertKeyUnclaimed(organizationId, key);
    }

    if (
      isAgreement &&
      !isSupportedAgreementFile({
        type,
        contentType: safeContentType,
        fileName: originalFileName ?? (key ? key.split("/").pop() : null),
      })
    ) {
      throw new ApiError({
        code: "bad_request",
        message: (await serverMsgTranslator())(
          AGREEMENT_FILE_TYPE_ERROR_MESSAGE,
        ),
      });
    }

    await assertUploadSizeAllowed(organizationId, storedSize);
    await assertVersionCapTx(tx, organizationId, documentId);
    const hasPersonalPlacement = await tx.$count(
      node,
      and(
        eq(node.organizationId, organizationId),
        eq(node.documentId, documentId),
        eq(node.spaceType, "PERSONAL"),
        eq(node.status, "active"),
      ),
    );
    if (hasPersonalPlacement) {
      await assertPersonalSpace(organizationId);
    }

    const maxVersion = await tx.query.DocumentVersion.findFirst({
      columns: { versionNumber: true },
      where: { documentId },
      orderBy: { versionNumber: "desc" },
    });
    const nextVersionNumber = (maxVersion?.versionNumber || 0) + 1;

    if (makePrimary) {
      await tx
        .update(DocumentVersion)
        .set({ isPrimary: false })
        .where(
          and(
            eq(DocumentVersion.documentId, documentId),
            eq(DocumentVersion.isPrimary, true),
          ),
        );
    }

    const [newVersion] = await tx
      .insert(DocumentVersion)
      .values({
        ...(effectiveStorageTarget ? toFields(effectiveStorageTarget) : {}),
        documentId,
        versionNumber: nextVersionNumber,
        versionName: versionName || null,
        type,
        contentType: safeContentType || null,
        storageType,
        originalFilePath: key || null,
        originalFileName:
          originalFileName || (key ? key.split("/").pop() : null) || null,
        externalUri: externalUri || null,
        fileSize: storedSize,
        pageCount: numPages || 1,
        sheetsName: finalSheetNames,
        isPrimary: makePrimary,
        createdById,
      })
      .returning();

    if (!newVersion) {
      throw new Error("Failed to create document version");
    }

    if (makePrimary) {
      const baseUpdate = {
        originalFilePath: key || null,
        originalFileName:
          originalFileName || (key ? key.split("/").pop() : null) || null,
        externalUri: externalUri || null,
        contentType: safeContentType || null,
        type,
        fileSize: storedSize,
        pageCount: numPages || 1,
        storageType,
        downloadOnly:
          preservedDownloadOnly ||
          isEffectiveDownloadOnly({
            downloadOnly: false,
            type,
            contentType: safeContentType || null,
            fileSize: storedSize,
          }),
        updatedAt: new Date(),
      };

      const updated = await tx
        .update(document)
        .set(baseUpdate)
        .where(
          and(
            eq(document.id, documentId),
            eq(document.organizationId, organizationId),
            eq(document.status, "active"),
          ),
        )
        .returning({ id: document.id });

      if (updated.length === 0) {
        throw new ApiError({
          code: "not_found",
          message: "Document not found",
        });
      }
    }

    // Personal-only documents are private: never emit an org webhook.
    const placements = await tx
      .select({ spaceType: node.spaceType })
      .from(node)
      .where(
        and(
          eq(node.documentId, documentId),
          eq(node.organizationId, organizationId),
          eq(node.status, "active"),
        ),
      );
    if (placements.some((placement) => placement.spaceType !== "PERSONAL")) {
      await emitWebhook({
        tx,
        organizationId,
        operation: { object: "document", action: "version_added" },
        record: {
          organization_id: organizationId,
          document: {
            id: documentId,
            name: originalFileName ?? null,
            versionId: newVersion.id,
            versionNumber: newVersion.versionNumber,
          },
        },
        userId: createdById,
      });
    }

    await onCreated?.(tx);

    return {
      ...newVersion,
      isAgreement,
      downloadOnly:
        preservedDownloadOnly ||
        isEffectiveDownloadOnly({
          downloadOnly: false,
          type,
          contentType: safeContentType || null,
          fileSize: storedSize,
        }),
      reused: false,
    };
  };
  const result = input.tx
    ? await persist(input.tx)
    : await db.transaction(persist);

  // Reused-key promotion of a FAILED/PENDING version (no-input.tx only):
  // re-queue so a promoted primary is never stuck unprocessed.
  const reuseNeedsProcessing =
    result.reused &&
    Boolean(input.makePrimary) &&
    (result.processingStatus === "FAILED" ||
      result.processingStatus === "PENDING");
  if ((!result.reused || reuseNeedsProcessing) && !input.tx) {
    await queueVersionProcessing(
      {
        versionId: result.id,
        type,
        contentType: safeContentType ?? null,
        fileSize: storedSize,
        downloadOnly: result.downloadOnly,
      },
      organizationId,
    );
  }

  return {
    id: result.id,
    versionNumber: result.versionNumber,
    type: result.type,
    contentType: result.contentType,
    fileSize: result.fileSize,
    isAgreement: result.isAgreement,
    downloadOnly: result.downloadOnly,
    reused: result.reused,
  };
}
