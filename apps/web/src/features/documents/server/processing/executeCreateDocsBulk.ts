import "server-only";

import { z } from "zod";

import { db, eq, inArray, poolMax as pgPoolMax } from "@hvelv/db";
import { nameField } from "@hvelv/shared/api/schemas/v1-writes";
import { dataroomIdSchema, organizationIdSchema } from "@hvelv/shared/lib/ids";

import type { RoomActor } from "@/features/datarooms/server";
import {
  createDocumentsBulk,
  createDocument as persistDocument,
  type DocumentInput,
} from "@/features/documents/server/create/createDocument";
import { resolveUploadLibraryVisible } from "@/features/documents/server/placement/resolveUploadLibraryVisible";
import { tagBelongsToOrg } from "@/features/tags/server";
import type { BulkFolderMap } from "@/lib/actions/folderBulk";
import { ApiError, fromZodError, isDuplicateNameError } from "@/lib/api/errors";
import { chunkArray, mapWithConcurrency } from "@/lib/async/mapWithConcurrency";
import type { AuditUser } from "@/lib/audit/auditActor";
import { MAX_PAGES_LIMIT } from "@/lib/constants/content";
import {
  isPoolAcquireError,
  mapPersistErrorMessage,
} from "@/lib/db/poolErrors";
import { andAll } from "@/lib/db/sqlPredicates";
import { targetForPath, targetFromMetadata } from "@/lib/storage/storageTarget";
import { resolveStoredSize } from "@/lib/storage/storedSize";
import {
  forgetTusSizes,
  forgetTusTargets,
  readTusSizes,
  readTusTargets,
} from "@/lib/storage/tusSize";
import { keyOrgMatches } from "@/lib/utils/awsRegion";
import type { Dispatch } from "@/lib/webhooks/buildDispatch";

import { SIZE_LOOKUP_CONCURRENCY } from "../create/createDocumentShared";

const PERSIST_CHUNK = 100;

export type BulkCreatedDoc = {
  clientFileId: string;
  id: string;
  name: string;
  parentId: string | null;
};
export type BulkFailedDoc = {
  clientFileId: string;
  name: string;
  error: string;
};
const bulkDocItemSchema = z.object({
  clientFileId: z.string().min(1),
  name: nameField({ trim: true }),
  key: z.string().min(1),
  contentType: z.string().nullable().optional(),
  fileSize: z.number().int().nonnegative().nullable().optional(),
  numPages: z.number().int().min(0).max(MAX_PAGES_LIMIT).optional(),
  sheetNames: z.array(z.string().nullable()).optional(),
  relativePath: z.string().nullable().optional(),
});
export const createDocsBulkSchema = z.object({
  // Hard ceiling: bulk ops are HEAD-per-object; unbounded arrays are a DoS surface.
  documents: z.array(bulkDocItemSchema).min(1).max(500),
  destinationFolderId: z.string().nullable().optional(),
  organizationId: organizationIdSchema.optional(),
  dataRoomId: dataroomIdSchema.nullable().optional(),
  isRoomRootUpload: z.boolean().optional(),
  libraryVisible: z.boolean().optional(),
  space: z.enum(["library", "personal"]).optional(),
  tagId: z.string().optional(),
  folderMap: z
    .record(
      z.string(),
      z.object({
        libraryFolderId: z.string().nullable(),
        roomFolderId: z.string().nullable(),
        roomFolderName: z.string().nullable(),
      }),
    )
    .refine((map) => Object.keys(map).length <= 1000, {
      error: "folderMap has too many entries",
    })
    .optional(),
  intoSectionId: z.string().nullable().optional(),
});
export type DocsBulkOptions = z.infer<typeof createDocsBulkSchema>;
function resolveResolvedFolderIds(
  relativePath: string | null | undefined,
  folderMap: BulkFolderMap | undefined,
):
  | {
      folderId: string | null;
      roomFolderId: string | null;
      roomFolderName?: string | null | undefined;
    }
  | undefined {
  if (folderMap === undefined || !relativePath) return undefined;
  const entry = folderMap[relativePath];
  if (!entry) {
    console.warn(
      `[createDocsBulk] no folder-map entry for "${relativePath}" - falling back to get-or-create`,
    );
    return undefined;
  }
  return {
    folderId: entry.libraryFolderId,
    roomFolderId: entry.roomFolderId,
    roomFolderName: entry.roomFolderName,
  };
}
export async function executeCreateDocsBulk(
  context: {
    user: AuditUser;
    organizationId: string;
    /** The member placing files in a room; see `NewDocumentOptions.roomActor`. */
    roomActor: RoomActor;
  },
  params: DocsBulkOptions,
): Promise<{
  success: boolean;
  error?: string | undefined;
  data?:
    | {
        created: BulkCreatedDoc[];
        failed: BulkFailedDoc[];
      }
    | undefined;
  dispatches?: Dispatch[] | undefined;
}> {
  const validationResult = createDocsBulkSchema.safeParse(params);
  if (!validationResult.success) {
    const zodErrorResponse = fromZodError(validationResult.error);
    return {
      success: false,
      error: zodErrorResponse.error.message,
    };
  }
  const {
    documents,
    destinationFolderId = null,
    dataRoomId,
    isRoomRootUpload = false,
    libraryVisible,
    tagId,
    folderMap,
    intoSectionId = null,
    space = "library",
  } = validationResult.data;
  const isPersonal = space === "personal";
  if (isPersonal && dataRoomId) {
    return {
      success: false,
      error: "Personal documents cannot also be placed in a data room",
    };
  }
  if (!dataRoomId && intoSectionId) {
    return {
      success: false,
      error: "Sections are only available in datarooms",
    };
  }
  const finalOrganizationId = context.organizationId;
  const finalTagId = tagId?.trim() || undefined;
  if (finalTagId && !(await tagBelongsToOrg(finalOrganizationId, finalTagId))) {
    return {
      success: false,
      error: "Tag is invalid for this organization",
    };
  }
  const resolvedLibraryVisible = isPersonal
    ? false
    : await resolveUploadLibraryVisible(
        dataRoomId,
        finalOrganizationId,
        libraryVisible,
        context.roomActor,
      );
  if (resolvedLibraryVisible === null) {
    return {
      success: false,
      error: "Dataroom not found or you don't have access",
    };
  }
  if (destinationFolderId) {
    const dest = await db.query.node.findFirst({
      columns: {
        id: true,
        spaceType: true,
        dataRoomId: true,
        organizationId: true,
        ownerId: true,
      },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.id, destinationFolderId),
            eq(t.nodeType, "FOLDER"),
            eq(t.status, "active"),
          ),
      },
    });
    const destOk =
      dest &&
      dest.organizationId === finalOrganizationId &&
      (dataRoomId
        ? dest.spaceType === "DATAROOM" && dest.dataRoomId === dataRoomId
        : isPersonal
          ? dest.spaceType === "PERSONAL" && dest.ownerId === context.user.id
          : dest.spaceType === "LIBRARY");
    if (!destOk) {
      return { success: false, error: "Destination folder not found" };
    }
  }
  if (folderMap) {
    const mappedIds = new Set<string>();
    for (const entry of Object.values(folderMap)) {
      if (entry.libraryFolderId) mappedIds.add(entry.libraryFolderId);
      if (entry.roomFolderId) mappedIds.add(entry.roomFolderId);
    }
    if (mappedIds.size > 0) {
      const mappedFolders = await db.query.node.findMany({
        columns: {
          id: true,
          spaceType: true,
          dataRoomId: true,
          organizationId: true,
          ownerId: true,
        },
        where: {
          RAW: (t) =>
            andAll(
              inArray(t.id, [...mappedIds]),
              eq(t.nodeType, "FOLDER"),
              eq(t.status, "active"),
            ),
        },
      });
      const byId = new Map(mappedFolders.map((f) => [f.id, f]));
      for (const id of mappedIds) {
        const f = byId.get(id);
        const ok =
          f &&
          f.organizationId === finalOrganizationId &&
          (dataRoomId
            ? f.spaceType === "DATAROOM" && f.dataRoomId === dataRoomId
            : isPersonal
              ? f.spaceType === "PERSONAL" && f.ownerId === context.user.id
              : f.spaceType === "LIBRARY");
        if (!ok) {
          return {
            success: false,
            error: "Upload folder map references an unknown folder",
          };
        }
      }
    }
  }
  if (intoSectionId) {
    const section = await db.query.node.findFirst({
      columns: { id: true, parentId: true, dataRoomId: true },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.id, intoSectionId),
            eq(t.organizationId, finalOrganizationId),
            eq(t.nodeType, "SECTION"),
            eq(t.status, "active"),
          ),
      },
    });
    if (
      !section ||
      section.dataRoomId !== dataRoomId ||
      (section.parentId ?? null) !== (destinationFolderId ?? null)
    ) {
      return {
        success: false,
        error: "Section not found in destination folder",
      };
    }
  }
  const created: BulkCreatedDoc[] = [];
  const failed: BulkFailedDoc[] = [];
  const dispatches: Dispatch[] = [];
  type DocInput = DocsBulkOptions["documents"][number];
  // Populated after org metadata loads below; read by storageTargetFor and
  // rejectDocument (only invoked with deletes after population).
  let stampedTargets = new Map<string, string>();
  // Keys whose objects survive for a client retry (quota/HEAD failures):
  // their stamped targets must NOT be forgotten below, or the retry
  // re-derives the bucket from current config after a rotation.
  const retainedTargetKeys = new Set<string>();
  const rejectDocument = async (
    doc: DocInput,
    error: string,
    keepUpload = false,
  ): Promise<{
    ok: false;
    failed: BulkFailedDoc;
  }> => {
    if (!keepUpload) {
      const { deleteOrphanUpload } =
        await import("@/lib/storage/deleteOrphanUpload");
      await deleteOrphanUpload({
        organizationId: finalOrganizationId,
        key: doc.key,
        label: "bulk create",
        target: storageTargetFor(doc),
      });
    }
    return {
      ok: false as const,
      failed: {
        clientFileId: doc.clientFileId,
        name: doc.name,
        error,
      },
    };
  };
  type ReadyDoc = {
    doc: DocInput;
    resolvedFolderIds: ReturnType<typeof resolveResolvedFolderIds>;
  };

  const acceptKeyDocs: DocInput[] = [];
  for (const doc of documents) {
    if (!keyOrgMatches(finalOrganizationId, doc.key)) {
      const result = await rejectDocument(
        doc,
        "Invalid upload key for this organization",
        true,
      );
      failed.push(result.failed);
      continue;
    }
    acceptKeyDocs.push(doc);
  }

  // Resolve org storage metadata once: every HEAD below reuses it instead of
  // re-reading the organization row per file.
  const orgMetadata =
    (
      await db.query.Organization.findFirst({
        columns: { metadata: true },
        where: { id: finalOrganizationId },
      })
    )?.metadata ?? null;

  // The TUS finish already had S3's authoritative size; only HEAD the misses.
  const cachedSizes = await readTusSizes(acceptKeyDocs.map((doc) => doc.key));

  // TUS-stamped targets win over current org metadata (see retainedTargetKeys above).
  stampedTargets = await readTusTargets(acceptKeyDocs.map((doc) => doc.key));
  const storageTargetFor = (doc: DocInput) => {
    const stamped = stampedTargets.get(doc.key);
    if (stamped) {
      try {
        const parsed = targetFromMetadata({ storageTarget: stamped });
        if (parsed) return parsed;
      } catch {
        // Fall through to metadata resolution below.
      }
    }
    return targetForPath({
      organizationId: finalOrganizationId,
      organizationMetadata: orgMetadata,
      filePath: doc.key,
    });
  };

  const sizesResolved = await mapWithConcurrency(
    acceptKeyDocs,
    SIZE_LOOKUP_CONCURRENCY,
    async (doc) => {
      const cached = cachedSizes.get(doc.key);
      if (cached !== undefined) {
        doc.fileSize = cached;
        return { doc, ok: true as const };
      }
      try {
        const storedSize = await resolveStoredSize({
          organizationId: finalOrganizationId,
          storageType: "S3_PATH",
          key: doc.key,
          claimedSize: doc.fileSize ?? null,
          orgMetadata,
          target: storageTargetFor(doc),
          expectedCreatedBy: context.user.id,
        });
        doc.fileSize = storedSize;
        return { doc, ok: true as const };
      } catch (error) {
        const message =
          error instanceof Error
            ? error.message
            : "Upload not found for this organization";
        const result = await rejectDocument(doc, message, true);
        retainedTargetKeys.add(doc.key);
        failed.push(result.failed);
        return { doc, ok: false as const };
      }
    },
  );
  const sizedDocs = sizesResolved
    .filter((result) => result.ok)
    .map((result) => result.doc);

  // No org-wide pre-check: it would leak other users' ids; claimUploadKeys
  // does the scope-aware idempotency check in the transaction.
  const ready: ReadyDoc[] = sizedDocs.map((doc) => ({
    doc,
    resolvedFolderIds: resolveResolvedFolderIds(doc.relativePath, folderMap),
  }));

  const batchable = ready.filter(
    (item) => item.resolvedFolderIds !== undefined || !item.doc.relativePath,
  );
  const solo = ready.filter(
    (item) =>
      item.resolvedFolderIds === undefined && Boolean(item.doc.relativePath),
  );
  const persistOne = async (
    item: ReadyDoc,
  ): Promise<
    | {
        ok: true;
        created: BulkCreatedDoc;
        dispatch: Dispatch | null;
      }
    | {
        ok: false;
        failed: BulkFailedDoc;
      }
  > => {
    try {
      const documentInput: DocumentInput = {
        name: item.doc.name,
        key: item.doc.key,
        storageType: "S3_PATH",
        contentType: item.doc.contentType ?? null,
        fileSize: item.doc.fileSize ?? null,
        numPages: item.doc.numPages,
      };
      const document = await persistDocument({
        documentInput,
        storageTarget: storageTargetFor(item.doc),
        sheetNames: (item.doc.sheetNames ?? []).filter(
          (sheet): sheet is string => typeof sheet === "string",
        ),
        organizationId: finalOrganizationId,
        ownerId: context.user.id,
        actorUserId: context.user.id,
        roomActor: context.roomActor,
        destinationFolderId: destinationFolderId ?? null,
        relativePath: item.doc.relativePath ?? null,
        dataRoomId: isPersonal ? null : (dataRoomId ?? null),
        personalOwnerId: isPersonal ? context.user.id : null,
        isRoomRootUpload,
        libraryVisible: resolvedLibraryVisible,
        tagIds: finalTagId ? [finalTagId] : undefined,
        auditActor: dataRoomId ? context.user : undefined,
        resolvedFolderIds: item.resolvedFolderIds,
        intoSectionId: item.doc.relativePath ? null : intoSectionId,
      });
      return {
        ok: true as const,
        created: {
          clientFileId: item.doc.clientFileId,
          id: document.id,
          name: document.name,
          parentId: document.parentId ?? null,
        },
        dispatch: document.dispatch ?? null,
      };
    } catch (error) {
      const isQuota =
        error instanceof ApiError && error.code === "exceeded_limit";
      if (isQuota || isDuplicateNameError(error) || isPoolAcquireError(error)) {
        retainedTargetKeys.add(item.doc.key);
        return {
          ok: false as const,
          failed: {
            clientFileId: item.doc.clientFileId,
            name: item.doc.name,
            error: mapPersistErrorMessage(error),
          },
        };
      }
      return rejectDocument(item.doc, mapPersistErrorMessage(error));
    }
  };
  const collect = (
    outcomes: Array<
      | {
          ok: true;
          created: BulkCreatedDoc;
          dispatch: Dispatch | null;
        }
      | {
          ok: false;
          failed: BulkFailedDoc;
        }
    >,
  ) => {
    for (const outcome of outcomes) {
      if (outcome.ok) {
        created.push(outcome.created);
        if (outcome.dispatch) dispatches.push(outcome.dispatch);
      } else {
        failed.push(outcome.failed);
      }
    }
  };

  const persistBatch = async (items: ReadyDoc[]): Promise<void> => {
    const bulk = await createDocumentsBulk({
      items: items.map((item) => ({
        key: item.doc.clientFileId,
        documentInput: {
          name: item.doc.name,
          key: item.doc.key,
          storageType: "S3_PATH",
          contentType: item.doc.contentType ?? null,
          fileSize: item.doc.fileSize ?? null,
          numPages: item.doc.numPages,
        },
        sheetNames: item.doc.sheetNames ?? [],
        storageTarget: storageTargetFor(item.doc),
        sizeVerified: true,
        placement: {
          folderId:
            item.resolvedFolderIds?.folderId ??
            (dataRoomId ? null : (destinationFolderId ?? null)),
          roomFolderId:
            item.resolvedFolderIds?.roomFolderId ??
            (dataRoomId ? (destinationFolderId ?? null) : null),
          roomFolderName: item.resolvedFolderIds?.roomFolderName ?? null,
          intoSectionId: item.doc.relativePath ? null : intoSectionId,
        },
      })),
      organizationId: finalOrganizationId,
      ownerId: context.user.id,
      actorUserId: context.user.id,
      roomActor: context.roomActor,
      dataRoomId: isPersonal ? null : dataRoomId,
      personalOwnerId: isPersonal ? context.user.id : null,
      libraryVisible: resolvedLibraryVisible,
      tagIds: finalTagId ? [finalTagId] : undefined,
      auditActor: dataRoomId ? context.user : undefined,
    });
    dispatches.push(...bulk.dispatches);
    for (const row of bulk.created) {
      created.push({
        clientFileId: row.key,
        id: row.id,
        name: row.name,
        parentId: row.parentId ?? null,
      });
    }
    for (const row of bulk.failed) {
      failed.push({
        clientFileId: row.key,
        name: row.name,
        error: row.error,
      });
    }
  };

  for (const chunk of chunkArray(batchable, PERSIST_CHUNK)) {
    try {
      await persistBatch(chunk);
    } catch (error) {
      console.warn(
        "[createDocsBulk] batch persist failed; falling back to per-file",
        mapPersistErrorMessage(error),
        error,
      );
      collect(
        await mapWithConcurrency(
          chunk,
          Math.min(Math.max(1, pgPoolMax - 1), Math.max(1, chunk.length)),
          persistOne,
        ),
      );
    }
  }

  if (solo.length > 0) {
    collect(
      await mapWithConcurrency(
        solo,
        Math.min(Math.max(1, pgPoolMax - 1), Math.max(1, solo.length)),
        persistOne,
      ),
    );
  }
  // Sizes are consumed; drop them so a retry re-verifies against S3. Retained keys (kept for retry)
  // follow the same rule except the stamped bucket, which must survive rotation between attempts.
  await forgetTusSizes(acceptKeyDocs.map((doc) => doc.key));
  await forgetTusTargets(
    acceptKeyDocs
      .map((doc) => doc.key)
      .filter((key) => !retainedTargetKeys.has(key)),
  );

  return {
    success: true,
    data: { created, failed },
    dispatches,
  };
}
