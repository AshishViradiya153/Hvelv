import "server-only";

import { db, eq, sql } from "@hvelv/db";
import { document, DocumentVersion, node, nodeTag } from "@hvelv/db/schema";

import {
  AGREEMENT_FILE_TYPE_ERROR_MESSAGE,
  isSupportedAgreementFile,
} from "@/features/agreements/shared";
import { isFileAllowedByExtensions, planExtensions } from "@/features/billing";
import {
  assertDocumentUploadCap,
  assertUploadSizeAllowed,
  getOrgPlanKey,
} from "@/features/billing/server";
import { nameKeyOf } from "@/features/content/server";
import {
  findDataroomUploadPolicy,
  foldersWithParents,
} from "@/features/datarooms/server";
import { resolveDocumentFolders } from "@/features/documents/server/placement/resolveDocumentFolders";
import { assertDocumentStorage } from "@/features/documents/server/service/documentStorage";
import { resolveLibraryVisible } from "@/features/documents/shared/resolveLibraryVisible";
import { assertTagsInOrgTx } from "@/features/tags/server";
import {
  bumpViewerUploadCount,
  isViewerUpload,
} from "@/features/viewer/server";
import { ApiError, DuplicateNameError } from "@/lib/api/errors";
import { getOrgMetadata } from "@/lib/api/organizationLookup";
import {
  auditDocsAdded,
  auditFoldersCreated,
} from "@/lib/audit/dataroomAdminAudit";
import { isExternalDocumentType } from "@/lib/constants/fileTypes";
import { isUniqueViolation } from "@/lib/db/pgDriverError";
import { andAll } from "@/lib/db/sqlPredicates";
import { serverMsgTranslator } from "@/lib/i18n/serverMsgTr.server";
import { scanObjectForMalware } from "@/lib/security/uploadScan";
import { getOrgS3 } from "@/lib/storage/s3Client";
import { targetForPath } from "@/lib/storage/storageTarget";
import { resolveStoredSize } from "@/lib/storage/storedSize";
import { toError } from "@/lib/utils/async/toError";
import { resolveUploadContentType } from "@/lib/utils/file/sanitizeContentType";
import type { Dispatch } from "@/lib/webhooks/buildDispatch";
import { buildObjectDispatch } from "@/lib/webhooks/objectDispatch";

import {
  allocateUniqueName,
  assertAgreementsAllowed,
  assertPersonalUpload,
  assertSectionTarget,
  assertSourceLinkOwned,
  assertUploadKeyOwned,
  claimUploadKey,
  dispatchVersionProcessing,
  documentRowValues,
  isDisplayNameTaken,
  MAX_NAME_INSERT_RETRIES,
  normalizeUploadTagIds,
  ownedSourceView,
  resolveDocumentFacts,
  syncRoomContent,
  versionRowValues,
  type NameScope,
  type NewDocumentOptions,
} from "./createDocumentShared";

export async function createDocument({
  documentInput,
  roomActor,
  storageTarget,
  sheetNames = [],
  organizationId,
  ownerId,
  actorUserId,
  destinationFolderId = null,
  relativePath = null,
  dataRoomId = null,
  personalOwnerId = null,
  roomTargetFolderId,
  isRoomRootUpload = false,
  libraryVisible: libraryVisibleOverride,
  isAgreement = false,
  uploadedByViewerId = null,
  sourceLinkId = null,
  sourceViewId: requestedViewId = null,
  finalizeToRoom = false,
  tagIds: rawTagIds,
  metadata,
  auditActor,
  roomAudit,
  resolvedFolderIds,
  intoSectionId = null,
  deferProcessingDispatch = false,
  onCreated,
}: NewDocumentOptions) {
  const tagIds = normalizeUploadTagIds(rawTagIds);
  if (isAgreement) {
    await assertAgreementsAllowed(organizationId);
  }
  if (personalOwnerId) {
    await assertPersonalUpload({
      personalOwnerId,
      dataRoomId,
      actorUserId,
      organizationId,
    });
  }
  const {
    name,
    key,
    externalUri,
    storageType,
    contentType,
    fileSize,
    numPages,
  } = documentInput;
  assertDocumentStorage({
    type: documentInput.type,
    key,
    externalUri,
    storageType,
  });
  assertUploadKeyOwned(organizationId, key, storageType);
  assertSectionTarget(dataRoomId, intoSectionId);
  const uploadRoom = await findDataroomUploadPolicy(
    dataRoomId,
    organizationId,
    roomActor,
  );
  if (dataRoomId && !uploadRoom) {
    throw new ApiError({ code: "not_found", message: "Data room not found" });
  }
  // Derive authoritative storage target from org config when caller omitted it.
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
      ? await getOrgS3(organizationId, key, { target: effectiveStorageTarget })
      : undefined;
  const storedSize = await resolveStoredSize({
    organizationId,
    storageType,
    key,
    claimedSize: fileSize ?? null,
    s3: uploadS3,
    expectedCreatedBy: actorUserId,
  });
  await assertUploadSizeAllowed(organizationId, storedSize);
  // Scan before any row exists: bytes in S3 are untrusted until proven otherwise.
  if (key) {
    await scanObjectForMalware({
      organizationId,
      key,
      fileName: name,
      declaredContentType: contentType,
      s3: uploadS3,
    });
  }
  // Never persist a browser-declared scriptable/image MIME verbatim.
  const safeContentType =
    storageType === "EXTERNAL"
      ? contentType
      : resolveUploadContentType({
          declaredType: contentType,
          fileName: name,
        });
  // Personal uploads never mirror into the shared library.
  const libraryVisible =
    !personalOwnerId &&
    resolveLibraryVisible(libraryVisibleOverride, uploadRoom?.roomOnlyUploads);
  if (!personalOwnerId && !dataRoomId && !libraryVisible) {
    throw new ApiError({
      code: "bad_request",
      message:
        "Documents hidden from All Documents must be personal or in a dataroom",
    });
  }
  await assertSourceLinkOwned(sourceLinkId, organizationId);
  const sourceViewId = await ownedSourceView(
    requestedViewId,
    sourceLinkId,
    organizationId,
  );
  const { type, isDownloadOnly, finalSheetNames, originalFileName } =
    resolveDocumentFacts({
      documentInput: { ...documentInput, contentType: safeContentType },
      sheetNames,
      storedSize,
    });
  if (
    isAgreement &&
    !isSupportedAgreementFile({
      type,
      contentType: safeContentType,
      fileName: originalFileName ?? name,
    })
  ) {
    throw new ApiError({
      code: "bad_request",
      message: (await serverMsgTranslator())(AGREEMENT_FILE_TYPE_ERROR_MESSAGE),
    });
  }
  if (!isExternalDocumentType(type)) {
    const allowedExts = planExtensions(await getOrgPlanKey(organizationId));
    if (
      !isFileAllowedByExtensions(
        { name: originalFileName ?? name, type: safeContentType },
        allowedExts,
      )
    ) {
      throw new ApiError({
        code: "exceeded_limit",
        message: "This file type is not available on your plan.",
      });
    }
  }
  type NewDocument = typeof document.$inferSelect & {
    versions: Array<typeof DocumentVersion.$inferSelect>;
    dispatch: Dispatch | null;
    reused: boolean;
    folderId: string | null;
    roomFolderId: string | null;
    roomFolderName: string | null;
    roomFoldersCreated: Array<{
      roomFolderId: string;
      parentRoomFolderId: string | null;
      name: string;
    }>;
  };
  const createdDocument = await db.transaction(
    async (tx): Promise<NewDocument> => {
      // Claim first, then charge only fresh keys: a retry after the cap was
      // reached must replay the existing document instead of 429-ing, and
      // must not create empty destination folders it will never use.
      const alreadyFinalized = await claimUploadKey(
        tx,
        organizationId,
        key,
        dataRoomId
          ? { kind: "dataroom", dataRoomId }
          : personalOwnerId
            ? { kind: "personal", ownerId: personalOwnerId }
            : { kind: "library" },
      );
      if (alreadyFinalized) {
        // Report the document's actual placements, not the retry's
        // requested destination (which this attempt never created).
        const placements = await tx
          .select({
            parentId: node.parentId,
            spaceType: node.spaceType,
            dataRoomId: node.dataRoomId,
          })
          .from(node)
          .where(
            andAll(
              eq(node.documentId, alreadyFinalized.id),
              eq(node.organizationId, organizationId),
              eq(node.status, "active"),
            ),
          );
        const roomPlacement = dataRoomId
          ? placements.find(
              (p) => p.spaceType === "DATAROOM" && p.dataRoomId === dataRoomId,
            )
          : undefined;
        const libraryPlacement = placements.find(
          (p) => p.spaceType === "LIBRARY",
        );
        const personalPlacement = placements.find(
          (p) => p.spaceType === "PERSONAL",
        );
        const roomFolderId = roomPlacement?.parentId ?? null;
        const roomFolderName = roomFolderId
          ? ((
              await tx.query.node.findFirst({
                columns: { name: true },
                where: { id: roomFolderId },
              })
            )?.name ?? null)
          : null;
        const created = {
          ...alreadyFinalized,
          versions: [],
          dispatch: null,
          reused: true,
          folderId:
            libraryPlacement?.parentId ?? personalPlacement?.parentId ?? null,
          roomFolderId,
          roomFolderName,
          roomFoldersCreated: [],
        };
        await onCreated?.(tx, created);
        return created;
      }
      const { folderId, roomFolderId, roomFolderName, roomFoldersCreated } =
        await resolveDocumentFolders({
          tx,
          organizationId,
          actorUserId,
          dataRoomId,
          roomTargetFolderId,
          relativePath,
          uploadedByViewerId,
          tagIds,
          destinationFolderId,
          resolvedFolderIds,
          personalOwnerId,
          libraryVisible,
          isRoomRootUpload,
        });
      const nameScope: NameScope = {
        organizationId,
        folderId,
        dataRoomId,
        roomFolderId,
        personalOwnerId,
      };
      await assertDocumentUploadCap(tx, organizationId, {
        dataRoomId,
        libraryVisible: personalOwnerId ? true : libraryVisible,
      });
      const usedLowerNames = new Set<string>();
      let lastUniqueError: unknown;
      const { createNode } = await import("@/features/content/server");
      for (
        let insertAttempt = 0;
        insertAttempt < MAX_NAME_INSERT_RETRIES;
        insertAttempt++
      ) {
        const finalDocumentName = await allocateUniqueName(
          tx,
          name,
          nameScope,
          usedLowerNames,
        );
        // Reserve the name so a retry can't reclaim a rejected one.
        let attemptedName = finalDocumentName;
        // SAVEPOINT so a nameKey race can retry without aborting the tx.
        await tx.execute(sql`SAVEPOINT create_document_attempt`);
        let released = false;
        try {
          const inserted = await tx
            .insert(document)
            .values(
              documentRowValues({
                name: finalDocumentName,
                type,
                contentType: safeContentType,
                storageType,
                key,
                originalFileName,
                externalUri,
                storedSize,
                isDownloadOnly,
                numPages,
                organizationId,
                ownerId,
                metadata,
                uploadedByViewerId,
                sourceLinkId,
                sourceViewId,
                isAgreement: isAgreement || false,
              }),
            )
            .returning();
          if (!inserted[0]) {
            throw new Error("Failed to create document");
          }
          let newDocument = inserted[0];
          // DB unique is case-sensitive; product uniqueness is case-insensitive.
          const ciTaken = await isDisplayNameTaken(tx, {
            ...nameScope,
            name: newDocument.name,
            excludeDocumentId: newDocument.id,
          });
          if (ciTaken) {
            for (let renameAttempt = 0; renameAttempt < 5; renameAttempt++) {
              const renamed = await allocateUniqueName(
                tx,
                name,
                { ...nameScope, excludeDocumentId: newDocument.id },
                usedLowerNames,
              );
              if (renamed === newDocument.name) break;
              try {
                await tx
                  .update(document)
                  .set({ name: renamed, updatedAt: new Date() })
                  .where(eq(document.id, newDocument.id));
                newDocument = { ...newDocument, name: renamed };
                attemptedName = renamed;
                break;
              } catch (error) {
                if (!isUniqueViolation(error)) throw error;
                // Reserve the name, then rethrow so the SAVEPOINT rolls back.
                usedLowerNames.add(nameKeyOf(renamed));
                throw error;
              }
            }
            if (
              await isDisplayNameTaken(tx, {
                ...nameScope,
                name: newDocument.name,
                excludeDocumentId: newDocument.id,
              })
            ) {
              throw new DuplicateNameError(
                "Too many documents with similar names",
              );
            }
          }
          const [version] = await tx
            .insert(DocumentVersion)
            .values(
              versionRowValues({
                documentId: newDocument.id,
                type,
                contentType: safeContentType,
                storageType,
                key,
                originalFileName,
                externalUri,
                storedSize,
                numPages,
                sheetNames: finalSheetNames,
                actorUserId,
                storageTarget: effectiveStorageTarget,
              }),
            )
            .returning();
          let roomPlacementId: string | null = null;
          if (dataRoomId) {
            // Use organizationId already on the tx - never nest global `db`.
            roomPlacementId = await createNode(tx, {
              scope: {
                spaceType: "DATAROOM",
                dataRoomId,
                organizationId,
              },
              nodeType: "DOCUMENT",
              documentId: newDocument.id,
              parentId: roomFolderId,
              name: newDocument.name,
              actorId: actorUserId,
              intoSectionId: relativePath ? null : intoSectionId,
            });
          }
          if (tagIds && tagIds.length > 0) {
            // Re-verify + lock inside the tx: the pre-flight check ran
            // outside it, so a tag deleted meanwhile would FK-fail here.
            await assertTagsInOrgTx(tx, organizationId, tagIds);
            // Room placements carry tags too, or the tag-filtered room view
            // never matches a just-uploaded document.
            if (roomPlacementId) {
              const roomNodeId = roomPlacementId;
              await tx.insert(nodeTag).values(
                tagIds.map((tagId) => ({
                  nodeId: roomNodeId,
                  tagId,
                })),
              );
            }
          }
          if (personalOwnerId) {
            const placementId = await createNode(tx, {
              scope: {
                spaceType: "PERSONAL",
                organizationId,
                ownerId: personalOwnerId,
              },
              nodeType: "DOCUMENT",
              documentId: newDocument.id,
              parentId: folderId ?? null,
              name: newDocument.name,
              actorId: actorUserId,
              intoSectionId: relativePath ? null : intoSectionId,
            });
            if (tagIds && tagIds.length > 0) {
              await tx
                .insert(nodeTag)
                .values(
                  tagIds.map((tagId) => ({ nodeId: placementId, tagId })),
                );
            }
          } else if (libraryVisible) {
            const placementId = await createNode(tx, {
              scope: { spaceType: "LIBRARY", organizationId },
              nodeType: "DOCUMENT",
              documentId: newDocument.id,
              parentId: folderId ?? null,
              name: newDocument.name,
              actorId: actorUserId,
              intoSectionId: relativePath || dataRoomId ? null : intoSectionId,
            });
            if (tagIds && tagIds.length > 0) {
              await tx
                .insert(nodeTag)
                .values(
                  tagIds.map((tagId) => ({ nodeId: placementId, tagId })),
                );
            }
          }
          if (isViewerUpload({ uploadedByViewerId, isAgreement })) {
            await bumpViewerUploadCount(tx, uploadedByViewerId, 1);
          }
          await tx.execute(sql`RELEASE SAVEPOINT create_document_attempt`);
          released = true;
          // Personal documents are private: never emit an org webhook.
          const dispatch = personalOwnerId
            ? null
            : await buildObjectDispatch({
                tx,
                organizationId,
                object: "document",
                action: "created",
                subject: {
                  kind: "document",
                  id: newDocument.id,
                  name: newDocument.name,
                },
                userId: actorUserId,
              });
          const created = {
            ...newDocument,
            versions: version ? [version] : [],
            dispatch,
            reused: false,
            folderId,
            roomFolderId,
            roomFolderName,
            roomFoldersCreated,
          };
          if (dataRoomId) {
            await syncRoomContent(tx, {
              dataRoomId,
              folders: roomFoldersCreated,
              documents: [{ documentId: newDocument.id, roomFolderId }],
              hideFromAllLinks: Boolean(uploadedByViewerId || finalizeToRoom),
            });
          }
          await onCreated?.(tx, created);
          return created;
        } catch (error) {
          // NodeNameConflictError exposes 23505. After the release there is no
          // savepoint to retry from, so surface the real error.
          if (released || !isUniqueViolation(error)) {
            throw error;
          }
          await tx.execute(sql`ROLLBACK TO SAVEPOINT create_document_attempt`);
          usedLowerNames.add(nameKeyOf(attemptedName));
          lastUniqueError = error;
        }
      }
      throw toError(lastUniqueError ?? "Too many documents with similar names");
    },
  );
  const documentWithVersions = createdDocument;
  const {
    folderId: createdFolderId,
    roomFolderId: createdRoomFolderId,
    roomFolderName: createdRoomFolderName,
    roomFoldersCreated: createdRoomFoldersCreated,
  } = createdDocument;
  if (
    documentWithVersions.versions.length > 0 &&
    !isDownloadOnly &&
    !deferProcessingDispatch
  ) {
    const primaryVersion =
      documentWithVersions.versions.find((v) => v.isPrimary) ||
      documentWithVersions.versions[0];
    if (primaryVersion) {
      await dispatchVersionProcessing(
        [
          {
            versionId: primaryVersion.id,
            type,
            contentType: safeContentType || null,
            fileSize: storedSize,
          },
        ],
        organizationId,
      );
    }
  }
  if (
    dataRoomId &&
    auditActor &&
    !uploadedByViewerId &&
    !finalizeToRoom &&
    !createdDocument.reused
  ) {
    if (createdRoomFoldersCreated.length > 0) {
      auditFoldersCreated({
        organizationId,
        dataRoomId,
        user: auditActor,
        folders: await foldersWithParents(
          dataRoomId,
          organizationId,
          createdRoomFoldersCreated.map((folder) => ({
            id: folder.roomFolderId,
            name: folder.name,
            parentId: folder.parentRoomFolderId,
          })),
        ),
      });
    }
    const documentFolderName =
      createdRoomFolderName ??
      createdRoomFoldersCreated.find(
        (folder) => folder.roomFolderId === createdRoomFolderId,
      )?.name ??
      (createdRoomFolderId
        ? // Post-commit audit prep must never throw into the caller.
          ((
            await db.query.node
              .findFirst({
                columns: { name: true },
                where: {
                  RAW: (t) =>
                    andAll(
                      eq(t.id, createdRoomFolderId),
                      eq(t.dataRoomId, dataRoomId),
                      eq(t.spaceType, "DATAROOM"),
                      eq(t.nodeType, "FOLDER"),
                    ),
                },
              })
              .catch(() => null)
          )?.name ?? null)
        : null);
    auditDocsAdded({
      organizationId,
      dataRoomId,
      user: auditActor,
      documents: [
        {
          id: createdDocument.id,
          name: createdDocument.name,
          folderName: documentFolderName,
        },
      ],
    });
  }
  if (
    roomAudit &&
    dataRoomId &&
    (uploadedByViewerId || finalizeToRoom) &&
    !createdDocument.reused
  ) {
    let folderName = createdRoomFolderName;
    if (!folderName && createdRoomFolderId) {
      folderName =
        createdRoomFoldersCreated.find(
          (folder) => folder.roomFolderId === createdRoomFolderId,
        )?.name ?? null;
    }
    if (!folderName && createdRoomFoldersCreated.length > 0) {
      folderName = createdRoomFoldersCreated.at(-1)?.name ?? null;
    }
    if (!folderName && createdRoomFolderId) {
      folderName =
        (
          await db.query.node.findFirst({
            columns: { name: true },
            where: {
              RAW: (t) =>
                andAll(
                  eq(t.id, createdRoomFolderId),
                  eq(t.dataRoomId, dataRoomId),
                  eq(t.spaceType, "DATAROOM"),
                  eq(t.nodeType, "FOLDER"),
                ),
            },
          })
        )?.name ?? null;
    }
    roomAudit.folderName = folderName;
    roomAudit.foldersCreated = createdRoomFoldersCreated.map((folder) => ({
      roomFolderId: folder.roomFolderId,
      parentRoomFolderId: folder.parentRoomFolderId,
      name: folder.name,
    }));
  }
  return {
    ...createdDocument,
    parentId: personalOwnerId || libraryVisible ? createdFolderId : null,
  };
}
