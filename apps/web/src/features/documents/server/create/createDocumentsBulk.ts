import "server-only";

import { db, eq, inArray, isNull } from "@hvelv/db";
import { document, DocumentVersion, node, nodeTag } from "@hvelv/db/schema";
import type { StorageTarget } from "@hvelv/object-storage";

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
import {
  lockNodeParents,
  nameKeyOf,
  type NodeScope,
} from "@/features/content/server";
import {
  findDataroomUploadPolicy,
  type RoomActor,
} from "@/features/datarooms/server";
import { claimUploadKeys } from "@/features/documents/server/uploads/claimUploadKeys";
import { assertTagsInOrgTx } from "@/features/tags/server";
import {
  bumpViewerUploadCount,
  isViewerUpload,
} from "@/features/viewer/server";
import { ApiError } from "@/lib/api/errors";
import { getOrgMetadata } from "@/lib/api/organizationLookup";
import { chunkArray, mapWithConcurrency } from "@/lib/async/mapWithConcurrency";
import type { AuditUser } from "@/lib/audit/auditActor";
import { auditDocsAdded } from "@/lib/audit/dataroomAdminAudit";
import { isExternalDocumentType } from "@/lib/constants/fileTypes";
import { andAll, orAll } from "@/lib/db/sqlPredicates";
import { defined } from "@/lib/defined";
import { serverMsgTranslator } from "@/lib/i18n/serverMsgTr.server";
import { scanIngestItem } from "@/lib/security/uploadScan";
import { resolveStoredSize } from "@/lib/storage/storedSize";
import type { Dispatch } from "@/lib/webhooks/buildDispatch";
import { buildDocumentDispatch } from "@/lib/webhooks/objectDispatch";

import {
  allocateFreeName,
  assertAgreementsAllowed,
  assertPersonalUpload,
  assertSectionTarget,
  assertSourceLinkOwned,
  assertUploadKeyOwned,
  dispatchVersionProcessing,
  documentRowValues,
  normalizeUploadTagIds,
  placementKey,
  resolveDocumentFacts,
  SIZE_LOOKUP_CONCURRENCY,
  syncRoomContent,
  versionRowValues,
  type DocumentInput,
} from "./createDocumentShared";

type BulkPersistPlacement = {
  folderId: string | null;
  roomFolderId: string | null;
  roomFolderName?: string | null | undefined;
  intoSectionId?: string | null | undefined;
};

type BulkPersistDocument = {
  key: string;
  documentInput: DocumentInput;
  sheetNames?: Array<string | null> | undefined;
  /** Upload's authoritative target, stamped onto the version row. */
  storageTarget?: StorageTarget | undefined;
  sizeVerified?: boolean | undefined;
  /** Overrides the batch-level placement for this document. */
  placement?: BulkPersistPlacement | undefined;
};

export type BulkPersistDocumentCreated = {
  key: string;
  id: string;
  name: string;
  parentId: string | null;
  versions: Array<typeof DocumentVersion.$inferSelect>;
  type: string | null;
  contentType: string | null;
  fileSize: number;
  downloadOnly: boolean;
};

export type BulkPersistDocumentFailed = {
  key: string;
  name: string;
  error: string;
};
/** No `metadata`: that column is server-owned unzip state and this path is client-driven. */
export type BulkPersistOptions = {
  items: BulkPersistDocument[];
  /** The member placing into `dataRoomId`, or `null` for a link-authorized viewer upload. */
  roomActor: RoomActor;
  organizationId: string;
  ownerId: string | null;
  actorUserId: string;
  folderId?: string | null | undefined;
  roomFolderId?: string | null | undefined;
  roomFolderName?: string | null | undefined;
  dataRoomId?: string | null | undefined;
  personalOwnerId?: string | null | undefined;
  libraryVisible: boolean;
  tagIds?: string[] | undefined;
  uploadedByViewerId?: string | null | undefined;
  sourceLinkId?: string | null | undefined;
  finalizeToRoom?: boolean | undefined;
  isAgreement?: boolean | undefined;
  auditActor?: AuditUser | undefined;
  intoSectionId?: string | null | undefined;
};
/** Bulk persist in one transaction and one cap charge. */
export async function createDocumentsBulk(params: BulkPersistOptions): Promise<{
  created: BulkPersistDocumentCreated[];
  failed: BulkPersistDocumentFailed[];
  dispatches: Dispatch[];
}> {
  const {
    items,
    organizationId,
    ownerId,
    actorUserId,
    folderId = null,
    roomFolderId = null,
    roomFolderName = null,
    dataRoomId = null,
    personalOwnerId = null,
    libraryVisible,
    tagIds: rawTagIds,
    uploadedByViewerId = null,
    sourceLinkId = null,
    finalizeToRoom = false,
    isAgreement = false,
    auditActor,
    intoSectionId = null,
  } = params;
  const tagIds = normalizeUploadTagIds(rawTagIds);
  if (items.length === 0) {
    return { created: [], failed: [], dispatches: [] };
  }
  if (personalOwnerId) {
    await assertPersonalUpload({
      personalOwnerId,
      dataRoomId,
      actorUserId,
      organizationId,
    });
  }
  if (isAgreement) await assertAgreementsAllowed(organizationId);
  assertSectionTarget(dataRoomId, intoSectionId);
  for (const item of items) {
    const { key, storageType } = item.documentInput;
    assertUploadKeyOwned(organizationId, key, storageType);
  }
  // A repeated key falls back to the per-file writer.
  const batchKeys = items
    .map((item) => item.documentInput.key)
    .filter((key): key is string => Boolean(key));
  if (new Set(batchKeys).size !== batchKeys.length) {
    throw new Error("Duplicate upload keys in batch");
  }
  await assertSourceLinkOwned(sourceLinkId, organizationId);
  if (
    dataRoomId &&
    !(await findDataroomUploadPolicy(
      dataRoomId,
      organizationId,
      params.roomActor,
    ))
  ) {
    throw new ApiError({ code: "not_found", message: "Data room not found" });
  }
  const roomScope: NodeScope | null = dataRoomId
    ? {
        spaceType: "DATAROOM",
        dataRoomId,
        organizationId,
      }
    : null;
  const personalScope: NodeScope | null = personalOwnerId
    ? { spaceType: "PERSONAL", organizationId, ownerId: personalOwnerId }
    : null;
  const libraryScope: NodeScope | null =
    !personalOwnerId && libraryVisible
      ? { spaceType: "LIBRARY", organizationId }
      : null;
  if (!roomScope && !personalScope && !libraryScope) {
    throw new ApiError({
      code: "bad_request",
      message:
        "Documents hidden from All Documents must be personal or in a dataroom",
    });
  }
  type TxCreated = BulkPersistDocumentCreated & {
    isDownloadOnly: boolean;
    dispatch: Dispatch | null;
    reused: boolean;
    roomFolderId: string | null;
    roomFolderName: string | null;
  };
  const organization = await getOrgMetadata(organizationId);
  if (!organization) {
    throw new ApiError({
      code: "not_found",
      message: "Organization not found",
    });
  }
  const orgMetadata = organization.metadata ?? null;
  const scanFailures: Array<BulkPersistDocumentFailed> = [];

  const scanVerdicts = await mapWithConcurrency(
    items,
    SIZE_LOOKUP_CONCURRENCY,
    (item) =>
      scanIngestItem({
        organizationId,
        key: item.documentInput.key ?? null,
        fileName: item.documentInput.name,
        declaredContentType: item.documentInput.contentType,
        storageType: item.documentInput.storageType,
        target: item.storageTarget,
      }).then((verdict) =>
        verdict.ok
          ? {
              item: {
                ...item,
                documentInput: {
                  ...item.documentInput,
                  contentType: verdict.resolvedContentType,
                },
              },
            }
          : {
              failed: {
                key: item.key,
                name: item.documentInput.name,
                error: verdict.reason,
              },
            },
      ),
  );
  const ingestItems: BulkPersistDocument[] = [];
  for (const verdict of scanVerdicts) {
    if ("failed" in verdict) {
      scanFailures.push(verdict.failed);
    } else if ("item" in verdict) {
      ingestItems.push(verdict.item);
    }
  }
  const planAllowedExtensions = planExtensions(
    await getOrgPlanKey(organizationId),
  );
  const scopedItems = ingestItems.filter((item) => {
    // Same plan file-type gate as the single writer and startUpload: a bulk
    // finalize must not persist types the plan does not allow.
    if (
      isExternalDocumentType(item.documentInput.type) ||
      isFileAllowedByExtensions(
        { name: item.documentInput.name, type: item.documentInput.contentType },
        planAllowedExtensions,
      )
    ) {
      return true;
    }
    scanFailures.push({
      key: item.key,
      name: item.documentInput.name,
      error: "This file type is not available on your plan.",
    });
    return false;
  });
  const storedSizes = await mapWithConcurrency(
    scopedItems,
    SIZE_LOOKUP_CONCURRENCY,
    async (item) => {
      const claimed = item.documentInput.fileSize ?? null;
      let size: number;
      if (item.sizeVerified && claimed !== null) {
        size = claimed;
      } else {
        size = await resolveStoredSize({
          organizationId,
          storageType: item.documentInput.storageType,
          key: item.documentInput.key,
          claimedSize: item.documentInput.fileSize ?? null,
          orgMetadata,
          target: item.storageTarget,
          expectedCreatedBy: actorUserId,
        });
      }
      await assertUploadSizeAllowed(organizationId, size);
      return size;
    },
  );
  const placements = scopedItems.map((item) => ({
    folderId: item.placement?.folderId ?? folderId,
    roomFolderId: item.placement?.roomFolderId ?? roomFolderId,
    roomFolderName: item.placement?.roomFolderName ?? roomFolderName,
    intoSectionId: item.placement?.intoSectionId ?? intoSectionId,
  }));

  const createdInTx = await db.transaction(async (tx): Promise<TxCreated[]> => {
    if (tagIds && tagIds.length > 0) {
      await assertTagsInOrgTx(tx, organizationId, tagIds);
    }
    const { createDocumentNodesBulk } =
      await import("@/features/content/server");
    // Claim keys before charging the cap: only fresh inserts consume quota.
    const claimed = await claimUploadKeys(
      tx,
      organizationId,
      scopedItems.map((item) => item.documentInput.key),
      roomScope
        ? { kind: "dataroom", dataRoomId: roomScope.dataRoomId }
        : personalScope
          ? { kind: "personal", ownerId: personalScope.ownerId }
          : { kind: "library" },
    );
    // Lock all parents in one statement.
    const roomParents = [
      ...new Set(placements.map((placement) => placement.roomFolderId)),
    ];
    const libraryParents = [
      ...new Set(placements.map((placement) => placement.folderId)),
    ];
    if (roomScope) {
      await lockNodeParents(tx, roomScope, roomParents);
    }
    if (libraryScope) {
      await lockNodeParents(tx, libraryScope, libraryParents);
    }
    if (personalScope) {
      await lockNodeParents(tx, personalScope, libraryParents);
    }

    const usedNamesByParent = new Map<string, Set<string>>();
    const nameSet = (
      scope: NodeScope,
      parentId: string | null,
    ): Set<string> => {
      const key = placementKey(scope, parentId);
      let set = usedNamesByParent.get(key);
      if (!set) {
        set = new Set<string>();
        usedNamesByParent.set(key, set);
      }
      return set;
    };
    const seedSiblings = async (
      scope: NodeScope,
      parents: Array<string | null>,
    ): Promise<void> => {
      const parentIds = [
        ...new Set(
          parents.filter((parent): parent is string => Boolean(parent)),
        ),
      ];
      const includeRoot = parents.some((parent) => parent === null);
      const matchesParent = (t: typeof node) => {
        if (includeRoot && parentIds.length > 0) {
          return orAll(isNull(t.parentId), inArray(t.parentId, parentIds));
        }
        return includeRoot
          ? isNull(t.parentId)
          : inArray(t.parentId, parentIds);
      };
      const siblings = await tx.query.node.findMany({
        columns: { parentId: true, name: true },
        where: {
          RAW: (t) =>
            andAll(
              eq(t.spaceType, scope.spaceType),
              scope.spaceType === "DATAROOM"
                ? eq(t.dataRoomId, scope.dataRoomId)
                : scope.spaceType === "PERSONAL"
                  ? andAll(
                      eq(t.organizationId, scope.organizationId),
                      eq(t.ownerId, scope.ownerId),
                    )
                  : eq(t.organizationId, scope.organizationId),
              eq(t.status, "active"),
              matchesParent(t),
            ),
        },
      });
      for (const sibling of siblings) {
        nameSet(scope, sibling.parentId).add(nameKeyOf(sibling.name));
      }
      for (const parent of parents) nameSet(scope, parent);
    };
    if (roomScope) await seedSiblings(roomScope, roomParents);
    if (libraryScope) await seedSiblings(libraryScope, libraryParents);
    if (personalScope) await seedSiblings(personalScope, libraryParents);

    type Prepared = {
      item: BulkPersistDocument;
      placement: (typeof placements)[number];
      finalName: string;
      type: string | null;
      isDownloadOnly: boolean;
      finalSheetNames: string[];
      originalFileName: string | null;
      storedSize: number;
    };
    const tr = await serverMsgTranslator();
    const prepared: Prepared[] = scopedItems.map((item, index) => {
      const storedSize = storedSizes[index] ?? 0;
      const facts = resolveDocumentFacts({
        documentInput: item.documentInput,
        sheetNames: item.sheetNames ?? [],
        storedSize,
      });
      if (
        isAgreement &&
        !isSupportedAgreementFile({
          type: facts.type,
          contentType: item.documentInput.contentType,
          fileName: facts.originalFileName ?? item.documentInput.name,
        })
      ) {
        throw new ApiError({
          code: "bad_request",
          message: tr(AGREEMENT_FILE_TYPE_ERROR_MESSAGE),
        });
      }
      const placement = defined(placements[index]);
      const collisionSets: Array<Set<string>> = [];
      if (roomScope) {
        collisionSets.push(nameSet(roomScope, placement.roomFolderId));
      }
      if (libraryScope) {
        collisionSets.push(nameSet(libraryScope, placement.folderId));
      }
      if (personalScope) {
        collisionSets.push(nameSet(personalScope, placement.folderId));
      }
      return {
        item,
        placement,
        finalName: allocateFreeName(item.documentInput.name, collisionSets),
        ...facts,
        storedSize,
      };
    });

    const reused: Array<{
      prep: Prepared;
      doc: typeof document.$inferSelect;
    }> = [];
    const fresh: Prepared[] = [];
    for (const prep of prepared) {
      const key = prep.item.documentInput.key;
      const existing = key ? claimed.get(key) : null;
      if (existing) reused.push({ prep, doc: existing });
      else fresh.push(prep);
    }

    if (fresh.length > 0) {
      await assertDocumentUploadCap(
        tx,
        organizationId,
        {
          dataRoomId,
          libraryVisible: Boolean(libraryScope) || Boolean(personalScope),
        },
        fresh.length,
      );
    }
    const insertedRows: Array<{
      prep: Prepared;
      doc: typeof document.$inferSelect;
      version: typeof DocumentVersion.$inferSelect | undefined;
    }> = [];
    if (fresh.length > 0) {
      // Multi-row inserts per chunk (bind-param limit), not per file.
      for (const chunk of chunkArray(fresh, 200)) {
        const insertedDocs = await tx
          .insert(document)
          .values(
            chunk.map((prep) =>
              documentRowValues({
                name: prep.finalName,
                type: prep.type,
                contentType: prep.item.documentInput.contentType,
                storageType: prep.item.documentInput.storageType,
                key: prep.item.documentInput.key,
                originalFileName: prep.originalFileName,
                externalUri: prep.item.documentInput.externalUri,
                storedSize: prep.storedSize,
                isDownloadOnly: prep.isDownloadOnly,
                numPages: prep.item.documentInput.numPages,
                organizationId,
                ownerId,
                metadata: null,
                uploadedByViewerId,
                sourceLinkId,
                isAgreement: isAgreement || false,
              }),
            ),
          )
          .returning();
        const insertedVersions = await tx
          .insert(DocumentVersion)
          .values(
            chunk.map((prep, index) =>
              versionRowValues({
                documentId: defined(insertedDocs[index]).id,
                type: prep.type,
                contentType: prep.item.documentInput.contentType,
                storageType: prep.item.documentInput.storageType,
                key: prep.item.documentInput.key,
                originalFileName: prep.originalFileName,
                externalUri: prep.item.documentInput.externalUri,
                storedSize: prep.storedSize,
                numPages: prep.item.documentInput.numPages,
                sheetNames: prep.finalSheetNames,
                actorUserId,
                storageTarget: prep.item.storageTarget,
              }),
            ),
          )
          .returning();
        chunk.forEach((prep, index) => {
          insertedRows.push({
            prep,
            doc: defined(insertedDocs[index]),
            version: insertedVersions[index],
          });
        });
      }
    }

    const placeNodes = async (
      scope: NodeScope,
      rows: Array<{
        prep: Prepared;
        doc: typeof document.$inferSelect;
        parentId: string | null;
        intoSectionId: string | null;
      }>,
    ): Promise<Array<{ nodeId: string; key: string }>> => {
      if (rows.length === 0) return [];
      // Sections are a per-row target, so bucket by section before the bulk call.
      const bySection = new Map<string, typeof rows>();
      for (const row of rows) {
        const key = row.intoSectionId ?? "";
        const bucket = bySection.get(key) ?? [];
        bucket.push(row);
        bySection.set(key, bucket);
      }
      const createdNodes: Array<{ nodeId: string; key: string }> = [];
      for (const [sectionKey, bucket] of bySection) {
        const { created, failed } = await createDocumentNodesBulk(tx, {
          scope,
          parentsLocked: true,
          actorId: actorUserId,
          intoSectionId: sectionKey === "" ? null : sectionKey,
          documents: bucket.map((row) => ({
            key: row.prep.item.key,
            parentId: row.parentId,
            name: row.doc.name,
            documentId: row.doc.id,
          })),
        });
        if (failed.length > 0) {
          throw new Error(
            `Failed to place ${scope.spaceType === "DATAROOM" ? "room" : "library"} nodes: ${failed
              .map((f) => f.error)
              .join("; ")}`,
          );
        }
        createdNodes.push(
          ...created.map((row) => ({ nodeId: row.id, key: row.key })),
        );
      }
      if (createdNodes.length !== rows.length) {
        throw new Error(
          `${scope.spaceType === "DATAROOM" ? "Room" : "Library"} node bulk insert count mismatch`,
        );
      }
      return createdNodes;
    };

    if (roomScope) {
      const createdRoomNodes = await placeNodes(
        roomScope,
        insertedRows.map((row) => ({
          prep: row.prep,
          doc: row.doc,
          parentId: row.prep.placement.roomFolderId,
          intoSectionId: row.prep.placement.intoSectionId,
        })),
      );
      if (tagIds && tagIds.length > 0 && createdRoomNodes.length > 0) {
        await tx
          .insert(nodeTag)
          .values(
            createdRoomNodes.flatMap((row) =>
              tagIds.map((tagId) => ({ nodeId: row.nodeId, tagId })),
            ),
          );
      }
    }
    if (libraryScope) {
      const createdLibraryNodes = await placeNodes(
        libraryScope,
        insertedRows.map((row) => ({
          prep: row.prep,
          doc: row.doc,
          parentId: row.prep.placement.folderId,
          intoSectionId: dataRoomId ? null : row.prep.placement.intoSectionId,
        })),
      );
      if (tagIds && tagIds.length > 0 && createdLibraryNodes.length > 0) {
        await tx
          .insert(nodeTag)
          .values(
            createdLibraryNodes.flatMap((row) =>
              tagIds.map((tagId) => ({ nodeId: row.nodeId, tagId })),
            ),
          );
      }
    }
    if (personalScope) {
      const createdPersonalNodes = await placeNodes(
        personalScope,
        insertedRows.map((row) => ({
          prep: row.prep,
          doc: row.doc,
          parentId: row.prep.placement.folderId,
          intoSectionId: row.prep.placement.intoSectionId,
        })),
      );
      if (tagIds && tagIds.length > 0 && createdPersonalNodes.length > 0) {
        await tx
          .insert(nodeTag)
          .values(
            createdPersonalNodes.flatMap((row) =>
              tagIds.map((tagId) => ({ nodeId: row.nodeId, tagId })),
            ),
          );
      }
    }
    if (
      isViewerUpload({ uploadedByViewerId, isAgreement }) &&
      insertedRows.length > 0
    ) {
      await bumpViewerUploadCount(tx, uploadedByViewerId, insertedRows.length);
    }

    // Personal docs never emit org webhooks.
    const createdDispatches = personalScope
      ? []
      : await buildDocumentDispatch(tx, {
          organizationId,
          documents: insertedRows.map((row) => ({
            id: row.doc.id,
            name: row.doc.name,
          })),
          userId: actorUserId,
        });

    // Reused rows report their actual placements, not the retry's requested
    // destination (mirrors the single-writer reuse path).
    const reusedPlacements =
      reused.length > 0
        ? await tx
            .select({
              documentId: node.documentId,
              parentId: node.parentId,
              spaceType: node.spaceType,
              dataRoomId: node.dataRoomId,
            })
            .from(node)
            .where(
              andAll(
                inArray(
                  node.documentId,
                  reused.map((row) => row.doc.id),
                ),
                eq(node.organizationId, organizationId),
                eq(node.status, "active"),
              ),
            )
        : [];
    const reusedRoomParentIds = [
      ...new Set(
        reusedPlacements
          .filter((p) => p.spaceType === "DATAROOM")
          .map((p) => p.parentId)
          .filter((id): id is string => id !== null),
      ),
    ];
    const reusedRoomFolderNames = new Map<string, string>();
    if (reusedRoomParentIds.length > 0) {
      const parentRows = await tx
        .select({ id: node.id, name: node.name })
        .from(node)
        .where(inArray(node.id, reusedRoomParentIds));
      for (const parent of parentRows) {
        reusedRoomFolderNames.set(parent.id, parent.name);
      }
    }
    const actualPlacementFor = (docId: string) => {
      const rows = reusedPlacements.filter((p) => p.documentId === docId);
      const room = roomScope
        ? rows.find(
            (p) =>
              p.spaceType === "DATAROOM" &&
              p.dataRoomId === roomScope.dataRoomId,
          )
        : undefined;
      const library = rows.find((p) => p.spaceType === "LIBRARY");
      const personal = rows.find((p) => p.spaceType === "PERSONAL");
      return {
        folderId: library?.parentId ?? personal?.parentId ?? null,
        roomFolderId: room?.parentId ?? null,
        roomFolderName: room?.parentId
          ? (reusedRoomFolderNames.get(room.parentId) ?? null)
          : null,
      };
    };

    const withDispatch: TxCreated[] = [];
    for (const row of reused) {
      const actual = actualPlacementFor(row.doc.id);
      withDispatch.push({
        key: row.prep.item.key,
        id: row.doc.id,
        name: row.doc.name,
        parentId: libraryScope || personalScope ? actual.folderId : null,
        versions: [],
        type: row.prep.type,
        contentType: row.doc.contentType,
        fileSize: row.doc.fileSize,
        downloadOnly: row.doc.downloadOnly,
        isDownloadOnly: row.prep.isDownloadOnly,
        dispatch: null,
        reused: true,
        roomFolderId: actual.roomFolderId,
        roomFolderName: actual.roomFolderName,
      });
    }
    insertedRows.forEach((row, index) => {
      withDispatch.push({
        key: row.prep.item.key,
        id: row.doc.id,
        name: row.doc.name,
        parentId:
          libraryScope || personalScope ? row.prep.placement.folderId : null,
        versions: row.version ? [row.version] : [],
        type: row.prep.type,
        contentType: row.doc.contentType,
        fileSize: row.doc.fileSize,
        downloadOnly: row.doc.downloadOnly,
        isDownloadOnly: row.prep.isDownloadOnly,
        dispatch: createdDispatches[index] ?? null,
        reused: false,
        roomFolderId: row.prep.placement.roomFolderId,
        roomFolderName: row.prep.placement.roomFolderName,
      });
    });
    if (dataRoomId && insertedRows.length > 0) {
      await syncRoomContent(tx, {
        dataRoomId,
        folders: [],
        documents: insertedRows.map((row) => ({
          documentId: row.doc.id,
          roomFolderId: row.prep.placement.roomFolderId,
        })),
        hideFromAllLinks: Boolean(uploadedByViewerId || finalizeToRoom),
      });
    }
    return withDispatch;
  });
  const insertedDocs = createdInTx.filter((created) => !created.reused);
  const dispatches: Dispatch[] = [];
  for (const created of createdInTx) {
    if (created.dispatch) dispatches.push(created.dispatch);
  }
  // Outside tx, after response: one Trigger call per task type, not per version.
  await dispatchVersionProcessing(
    insertedDocs.flatMap((created) => {
      if (created.versions.length === 0 || created.isDownloadOnly) return [];
      const primaryVersion = created.versions[0];
      if (!primaryVersion) return [];
      return [
        {
          versionId: primaryVersion.id,
          type: created.type,
          contentType: created.contentType || null,
          fileSize: created.fileSize,
        },
      ];
    }),
    organizationId,
  );
  if (
    dataRoomId &&
    insertedDocs.length > 0 &&
    auditActor &&
    !uploadedByViewerId &&
    !finalizeToRoom
  ) {
    auditDocsAdded({
      organizationId,
      dataRoomId,
      user: auditActor,
      documents: insertedDocs.map((insertedDoc) => ({
        id: insertedDoc.id,
        name: insertedDoc.name,
        folderName: insertedDoc.roomFolderName,
      })),
    });
  }
  return {
    created: createdInTx.map(
      ({
        isDownloadOnly: _ignored,
        dispatch: _dispatch,
        roomFolderId: _roomFolderId,
        roomFolderName: _roomFolderName,
        ...rest
      }) => rest,
    ),
    failed: scanFailures,
    dispatches,
  };
}
