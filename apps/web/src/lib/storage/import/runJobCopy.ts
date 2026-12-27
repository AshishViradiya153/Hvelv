import { reactivatePlacedDocs } from "@/features/datarooms/server/access/roomOnlyDocs";
import { type RoomActor } from "@/features/datarooms/server/rooms/orgAccess";
import { upsertDocsInFolderTx } from "@/features/datarooms/server/transfer/transferDocuments";
import { createDocument } from "@/features/documents/server/create/createDocument";
import { addDocumentVersionCore } from "@/features/documents/server/versions/addDocumentVersion";
import { validateVersionSameCategory } from "@/features/documents/shared/versions/versionUploadRules";
import { resolveFolderMapForUpload } from "@/features/folders/server/bulk/bulkFolderResolve";
import { syncNewContentLinkPerms } from "@/features/sharing/server/permissions/syncNewLinkPerms";
import { type AuditUser } from "@/lib/audit/auditActor";
import {
  auditDocsAdded,
  auditVersionUploaded,
} from "@/lib/audit/dataroomAdminAudit";
import { defined } from "@/lib/defined";

import "server-only";

import { nanoid } from "nanoid";

import { db, eq } from "@hvelv/db";
import { storageImportedObject } from "@hvelv/db/schema";
import { parseCustomerStorage } from "@hvelv/object-storage";

import { lockWritableRoomTx } from "@/features/datarooms/server";
import {
  getFileCategoryFromMime,
  getMimeFromExtension,
} from "@/lib/constants/fileTypes";
import { andAll } from "@/lib/db/sqlPredicates";
import { sourceMsgTranslator } from "@/lib/i18n/serverMsgTr.server";
import { probeObjectBytes } from "@/lib/security/uploadScan";
import { getOrgS3 } from "@/lib/storage/s3Client";
import { buildUploadKey } from "@/lib/storage/s3Key";
import type { JsonObject } from "@/lib/types/jsonValue";
import type { Dispatch } from "@/lib/webhooks/buildDispatch";

import { copyObjectIntoHvelvPrefix } from "./copyObject";
import { ensureLibraryPlacement } from "./ensureLibraryPlacement";
import { extensionOf } from "./paths";
import { type PlannedCopy } from "./plan";
import { ImportMappingConflict } from "./shared";

export async function copyOne(
  args: {
    jobId: string;
    auditUser: AuditUser;
    organizationId: string;
    orgS3: Awaited<ReturnType<typeof getOrgS3>>;
    customer: NonNullable<ReturnType<typeof parseCustomerStorage>>;
    orgMetadata: string | JsonObject | null;
    actorUserId: string;
    roomActor: NonNullable<RoomActor>;
    dataRoomId: string | null;
    libraryVisible: boolean;
    destinationFolderId: string | null;
    folderMap: Awaited<
      ReturnType<typeof resolveFolderMapForUpload>
    >["folderMap"];
    dispatches: Dispatch[];
  },
  item: PlannedCopy,
): Promise<
  | {
      kind: "copied" | "unchanged";
      key: string;
      documentId: string;
    }
  | {
      kind: "failed";
      key: string;
      error: string;
    }
> {
  let destKey: string | null = null;
  let versionWritten = false;
  try {
    const ext = extensionOf(item.name);
    const mime =
      getMimeFromExtension(ext) ??
      (item.contentType && item.contentType !== "application/octet-stream"
        ? item.contentType
        : "application/octet-stream");
    const type = getFileCategoryFromMime(mime) ?? undefined;
    // Content-probe the SOURCE before copying (renamed payloads must not
    // import under their extension type). Read-only: never delete source.
    const probe = await probeObjectBytes({
      client: args.orgS3.client,
      bucket: args.orgS3.config.bucket,
      key: item.key,
      declaredContentType: item.contentType,
      fileName: item.name,
    });
    if (!probe.ok) {
      return {
        kind: "failed",
        key: item.key,
        error: "Content validation failed",
      };
    }
    // Same-category rule as direct version uploads: an ETag change must not silently change the viewer
    // family (pdf→video orphans pages). Checked before the copy so nothing needs cleaning up.
    if (item.isUpdate && item.documentId) {
      const sourceDoc = await db.query.document.findFirst({
        columns: { contentType: true },
        where: {
          id: item.documentId,
          organizationId: args.organizationId,
        },
      });
      if (!sourceDoc) {
        return {
          kind: "failed",
          key: item.key,
          error: "Document not found",
        };
      }
      const categoryCheck = validateVersionSameCategory(
        { contentType: sourceDoc.contentType },
        mime,
        await sourceMsgTranslator(),
      );
      if (!categoryCheck.ok) {
        return {
          kind: "failed",
          key: item.key,
          error: categoryCheck.message,
        };
      }
    }
    const resolved = item.folderPath
      ? args.folderMap[item.folderPath]
      : undefined;
    const roomFolderId =
      resolved?.roomFolderId ?? args.destinationFolderId ?? null;
    const libraryFolderId =
      resolved?.libraryFolderId ??
      (args.dataRoomId ? null : args.destinationFolderId) ??
      null;
    const place = async (documentId: string) => {
      let placedAdded = false;
      await db.transaction(async (tx) => {
        if (args.dataRoomId) {
          await lockWritableRoomTx(tx, args.dataRoomId, args.organizationId);
          const placed = await upsertDocsInFolderTx(tx, {
            organizationId: args.organizationId,
            dataRoomId: args.dataRoomId,
            documentIds: [documentId],
            targetFolderId: roomFolderId,
            moveActive: true,
            allowTrashedDocument: true,
            restoreTrashedPlacements: false,
            uniqueNames: true,
          });
          if (!placed.ok) throw new Error(placed.error);
          if (placed.addedCount > 0) {
            placedAdded = true;
            await syncNewContentLinkPerms({
              client: tx,
              dataRoomId: args.dataRoomId,
              documents: [{ documentId, roomFolderId }],
            });
          }
        }
        if (args.libraryVisible) {
          const placed = await ensureLibraryPlacement(tx, {
            organizationId: args.organizationId,
            documentId,
            targetFolderId: libraryFolderId,
            actorUserId: args.actorUserId,
          });
          if (!placed.ok) throw new Error(placed.error);
        }
        await reactivatePlacedDocs(args.organizationId, [documentId], tx);
      });
      // Emit after commit: an in-tx emit would survive a later rollback.
      const readPlacedAdded = (): boolean => placedAdded;
      if (readPlacedAdded() && args.dataRoomId) {
        auditDocsAdded({
          organizationId: args.organizationId,
          dataRoomId: args.dataRoomId,
          user: args.auditUser,
          operationId: `storage-import:${args.jobId}:${documentId}`,
          documents: [{ id: documentId, name: item.name }],
        });
      }
    };
    let documentId: string;
    if (item.isUpdate) {
      documentId = defined(item.documentId);
      if (item.copyVersion) {
        destKey = buildUploadKey({
          organizationId: args.organizationId,
          organizationMetadata: args.orgMetadata,
          filename: item.name,
          nanoid,
        }).key;
        await copyObjectIntoHvelvPrefix({
          orgS3: args.orgS3,
          sourceKey: item.key,
          destKey,
          contentLength: item.size,
          contentType: mime,
        });
      }
      await place(documentId);
      if (item.copyVersion) {
        const versionResult = await addDocumentVersionCore({
          documentId,
          organizationId: args.organizationId,
          createdById: args.actorUserId,
          key: destKey,
          storageTarget: args.orgS3.target,
          type: type ?? null,
          contentType: mime,
          fileSize: item.size,
          originalFileName: item.name,
          systemActor: true,
        });
        if (args.dataRoomId) {
          auditVersionUploaded({
            organizationId: args.organizationId,
            dataRoomId: args.dataRoomId,
            user: args.auditUser,
            operationId: `storage-import:${args.jobId}:${versionResult.id}`,
            document: { id: documentId, name: item.name },
            versionNumber: versionResult.versionNumber,
          });
        }
        await db
          .update(storageImportedObject)
          .set({ etag: item.etag })
          .where(
            andAll(
              eq(storageImportedObject.organizationId, args.organizationId),
              eq(storageImportedObject.bucket, args.customer.bucket),
              eq(storageImportedObject.endpoint, args.customer.endpoint),
              eq(storageImportedObject.sourceKey, item.key),
            ),
          );
        versionWritten = true;
      }
      return {
        kind: item.copyVersion ? "copied" : "unchanged",
        key: item.key,
        documentId,
      };
    }
    destKey = buildUploadKey({
      organizationId: args.organizationId,
      organizationMetadata: args.orgMetadata,
      filename: item.name,
      nanoid,
    }).key;
    await copyObjectIntoHvelvPrefix({
      orgS3: args.orgS3,
      sourceKey: item.key,
      destKey,
      contentLength: item.size,
      contentType: mime,
    });
    try {
      const created = await createDocument({
        auditActor: args.auditUser,
        roomActor: args.roomActor,
        // Copy landed in the job-start snapshot bucket; stamp it so scan
        // HEADs and the version row target the same place after rotation.
        storageTarget: args.orgS3.target,
        documentInput: {
          name: item.name,
          key: destKey,
          storageType: "S3_PATH",
          contentType: mime,
          fileSize: item.size,
          type,
        },
        organizationId: args.organizationId,
        ownerId: args.actorUserId,
        actorUserId: args.actorUserId,
        destinationFolderId: args.destinationFolderId,
        relativePath: item.folderPath,
        dataRoomId: args.dataRoomId,
        libraryVisible: args.libraryVisible,
        resolvedFolderIds:
          resolved &&
          (args.dataRoomId ? resolved.roomFolderId : resolved.libraryFolderId)
            ? {
                folderId: resolved.libraryFolderId,
                roomFolderId: resolved.roomFolderId,
                roomFolderName: resolved.roomFolderName,
              }
            : undefined,
        onCreated: async (tx, created) => {
          // The mapping insert is part of the document transaction: a document
          // can never commit without its import source key.
          const [mapping] = await tx
            .insert(storageImportedObject)
            .values({
              organizationId: args.organizationId,
              bucket: args.customer.bucket,
              endpoint: args.customer.endpoint,
              sourceKey: item.key,
              etag: item.etag,
              documentId: created.id,
            })
            .onConflictDoNothing()
            .returning({ id: storageImportedObject.id });
          if (!mapping) throw new ImportMappingConflict();
        },
      });
      documentId = created.id;
      versionWritten = true;
      if (created.dispatch) args.dispatches.push(created.dispatch);
      return { kind: "copied", key: item.key, documentId };
    } catch (error) {
      if (!(error instanceof ImportMappingConflict)) throw error;
      // The transaction rolled back, so `destKey` has no owner. The existing
      // mapping's winner can safely use it.
      const winner = await db.query.storageImportedObject.findFirst({
        columns: { id: true, documentId: true },
        where: {
          organizationId: args.organizationId,
          bucket: args.customer.bucket,
          endpoint: args.customer.endpoint,
          sourceKey: item.key,
        },
      });
      if (!winner?.documentId) {
        throw new Error("Could not resolve the duplicate import", {
          cause: error,
        });
      }
      documentId = winner.documentId;
      await place(documentId);
      const winnerVersion = await addDocumentVersionCore({
        documentId,
        organizationId: args.organizationId,
        createdById: args.actorUserId,
        key: destKey,
        storageTarget: args.orgS3.target,
        type: type ?? null,
        contentType: mime,
        fileSize: item.size,
        originalFileName: item.name,
        systemActor: true,
      });
      if (args.dataRoomId) {
        auditVersionUploaded({
          organizationId: args.organizationId,
          dataRoomId: args.dataRoomId,
          user: args.auditUser,
          operationId: `storage-import:${args.jobId}:${winnerVersion.id}`,
          document: { id: documentId, name: item.name },
          versionNumber: winnerVersion.versionNumber,
        });
      }
      await db
        .update(storageImportedObject)
        .set({ etag: item.etag })
        .where(
          andAll(
            eq(storageImportedObject.organizationId, args.organizationId),
            eq(storageImportedObject.bucket, args.customer.bucket),
            eq(storageImportedObject.endpoint, args.customer.endpoint),
            eq(storageImportedObject.sourceKey, item.key),
          ),
        );
      versionWritten = true;
      return { kind: "copied", key: item.key, documentId };
    }
  } catch (error) {
    // Remove the copy only when no row references it yet.
    if (destKey && !versionWritten) {
      const { deleteOrphanUpload } =
        await import("@/lib/storage/deleteOrphanUpload");
      await deleteOrphanUpload({
        organizationId: args.organizationId,
        key: destKey,
        label: "storage import",
        target: args.orgS3.target,
      });
    }
    return {
      kind: "failed",
      key: item.key,
      error: error instanceof Error ? error.message : "Import failed",
    };
  }
}
