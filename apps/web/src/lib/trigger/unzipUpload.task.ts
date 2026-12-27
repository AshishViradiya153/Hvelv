import { waitUntil } from "@vercel/functions";

import {
  assertFolderUploadAllowed,
  countDocumentPlacements,
  featureAllowed,
  getOrgPlanKey,
} from "@/features/billing/server/assertPlanLimit";
import { documentUploadScope } from "@/features/billing/shared/plans/planUi";
import { planLimits } from "@/features/billing/shared/plans/resourceLimits";
import type { RoomActor } from "@/features/datarooms/server/rooms/orgAccess";
import { createDocument } from "@/features/documents/server/create/createDocument";
import {
  claimVersionForProcessing,
  markVersionCompleted,
  markVersionFailed,
  queueAfterResponse,
  type VersionProcessingInput,
} from "@/features/documents/server/versions/queueVersionProcessing";
import {
  BULK_UPLOAD_FOLDER_LIMITS,
  expandFolderPrefixes,
} from "@/features/folders/server/bulk/bulkFolderPaths";
import {
  bulkFolderLibraryPlan,
  resolveFolderMapForUpload,
} from "@/features/folders/server/bulk/bulkFolderResolve";
import { findFoldersByPath } from "@/features/folders/server/paths/createFolderPaths";

import "server-only";

import { randomUUID } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { logger, task } from "@trigger.dev/sdk/v3";
import yauzl from "yauzl";

import { db, eq, sql } from "@hvelv/db";
import { document } from "@hvelv/db/schema";

import { roomVisibleToActor } from "@/lib/api/roomExclusion";
import { andAll } from "@/lib/db/sqlPredicates";
import { deleteOrphanUpload } from "@/lib/storage/deleteOrphanUpload";
import { targetForPath } from "@/lib/storage/storageTarget";
import { uploadStreamToS3 } from "@/lib/storage/upload";
import { targetForVersionRow } from "@/lib/storage/versionKey";
import type { JsonObject } from "@/lib/types/jsonValue";
import {
  pruneEmptyCreatedFolders,
  rollbackUnzipJob,
} from "@/lib/unzip/cleanup";
import { orderedGate } from "@/lib/unzip/concurrency";
import { failJob } from "@/lib/unzip/failJob";
import {
  progressPatch,
  readUnzipCancelled,
  readUnzipState,
  type JobProgress,
} from "@/lib/unzip/jobState";
import {
  MAX_UNZIP_BYTES,
  UNZIP_BUFFER_BYTES,
  UNZIP_CANCEL_POLL_MS,
  UNZIP_EXTRACT_CANCEL_POLL_MS,
  UNZIP_MAX_ENTRIES,
  UNZIP_META_TIMEOUT_MS,
  UNZIP_PARALLEL_UPLOADS,
  UNZIP_PROGRESS_WRITE_EVERY,
  UNZIP_SUMMARY_ITEM_CAP,
} from "@/lib/unzip/limits";
import { openZip, planUnzipEntries, type PlannedEntry } from "@/lib/unzip/plan";
import {
  errorMessage,
  UnzipCancelledError,
  UnzipRejectedError,
  UnzipSupersededError,
} from "@/lib/unzip/rejection";
import { updateUnzipState } from "@/lib/unzip/state";
import { buildUnzipEntryKey } from "@/lib/unzip/storage";
import * as zip from "@/lib/unzip/zip";
import { toError } from "@/lib/utils/async/toError";
import { metadataToSource } from "@/lib/utils/misc/jsonMetadata";
import { pushCapped } from "@/lib/utils/pushCapped";
import type { Dispatch } from "@/lib/webhooks/buildDispatch";
import { enqueueWebhooks } from "@/lib/webhooks/enqueue";

import { downloadZipToTemp, mapFolderEntry } from "./unzipUploadShared";

const TASK_MAX_DURATION_SEC = 60 * 60;
export const unzipUpload = task({
  id: "unzip-upload",
  maxDuration: TASK_MAX_DURATION_SEC,
  concurrency: { total: 2 },
  machine: "medium-1x",
  run: async (
    payload: {
      documentVersionId: string;
    },
    ctx,
  ) => {
    const startedAt = new Date().toISOString();
    const versionId = payload.documentVersionId;
    const claimedAttempt = await claimVersionForProcessing(versionId);
    if (claimedAttempt == null) {
      logger.info("[unzip-upload] Already processed or running; skipping", {
        versionId,
        attempt: ctx.ctx.attempt.number,
      });
      return { skipped: true };
    }
    const version = await db.query.DocumentVersion.findFirst({
      columns: {
        id: true,
        bucket: true,
        region: true,
        provider: true,
        endpoint: true,
        credentialId: true,
        keyPrefix: true,
        forcePathStyle: true,
      },
      where: { id: versionId },
      with: {
        document: {
          columns: {
            id: true,
            name: true,
            originalFilePath: true,
            metadata: true,
            ownerId: true,
            organizationId: true,
          },
          with: {
            Organization: { columns: { metadata: true } },
            nodes: {
              where: { spaceType: "DATAROOM", status: "active" },
              columns: { dataRoomId: true, parentId: true },
            },
          },
        },
      },
    });
    if (!version) return { skipped: true };
    // Drizzle types the relation as present (inner-join inference), but the
    // SQL is a LEFT JOIN: an orphaned row really can come back null.
    const docRow = (version as { document?: typeof version.document }).document;
    if (!docRow) {
      await markVersionFailed(
        versionId,
        "Unzip document not found",
        claimedAttempt,
      );
      return { success: false as const, message: "Unzip document not found" };
    }
    const doc = docRow;
    const organizationId = doc.organizationId;
    const organizationMetadata = metadataToSource(doc.Organization.metadata);
    const zipKey = doc.originalFilePath;
    if (!zipKey) {
      await markVersionFailed(
        versionId,
        "Zip object key missing",
        claimedAttempt,
      );
      return { success: false as const, message: "Zip object key missing" };
    }
    // One target for every entry write/delete: the version's stamped bucket wins, else the snapshot
    // route — resolving per-call from current config splits writes when storage rotates mid-extraction.
    const entryTarget =
      targetForVersionRow(version) ??
      targetForPath({
        organizationId,
        organizationMetadata,
        filePath: zipKey,
      });
    const unzip = readUnzipState(doc.metadata);
    if (!unzip) {
      await markVersionFailed(
        versionId,
        "Not an auto-unzip document",
        claimedAttempt,
      );
      return { success: false as const, message: "Not an auto-unzip document" };
    }
    const actor = doc.ownerId
      ? await db.query.User.findFirst({
          columns: { id: true, name: true, email: true },
          where: { id: doc.ownerId },
        })
      : null;
    const { getNodeTagIdsByNode } =
      await import("@/features/content/server/nodes/service/helpers/queries");
    const libPlacement = await db.query.node.findFirst({
      columns: { id: true, parentId: true },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.documentId, doc.id),
            eq(t.organizationId, doc.organizationId),
            eq(t.spaceType, "LIBRARY"),
            eq(t.nodeType, "DOCUMENT"),
          ),
      },
    });
    const tagIdsByNode = libPlacement
      ? await getNodeTagIdsByNode(db, [libPlacement.id])
      : new Map<string, string[]>();
    const tagIds = libPlacement
      ? (tagIdsByNode.get(libPlacement.id) ?? [])
      : [];
    const roomPlacement = unzip.dataRoomId
      ? (doc.nodes.find(
          (placement) => placement.dataRoomId === unzip.dataRoomId,
        ) ?? null)
      : (doc.nodes[0] ?? null);
    const docDataRoomId = roomPlacement?.dataRoomId ?? null;
    const isRoomRootUpload = Boolean(
      docDataRoomId && !(roomPlacement?.parentId ?? null),
    );
    const destinationFolderId =
      roomPlacement?.parentId ?? libPlacement?.parentId ?? null;
    const progress: JobProgress = {
      totalEntries: 0,
      extractedFiles: 0,
      skippedFiles: 0,
      failedFiles: 0,
      bytesExtracted: 0,
      declaredTotalBytes: 0,
      skipped: [],
      failed: [],
    };
    const jobDispatches: Dispatch[] = [];
    const pendingDispatch: VersionProcessingInput[] = [];
    const dispatchPendingProcessing = async () => {
      if (pendingDispatch.length === 0) return;
      const versions = pendingDispatch.splice(0);
      await queueAfterResponse(versions, { organizationId });
    };
    let writeCursor = 0;
    const patchState = async (patch: Partial<typeof unzip>) =>
      updateUnzipState(doc.id, patch, organizationId);
    let persistChain: Promise<void> = Promise.resolve();
    const persistProgress = () => {
      const run = async () => {
        await patchState(progressPatch(progress));
      };
      // Serialize writes: parallel workers snapshot `progress` at call time,
      // so overlapping read-modify-write cycles could persist an older
      // snapshot over a newer one.
      persistChain = persistChain.then(run, run);
      return persistChain;
    };
    const maybePersistProgress = async () => {
      if (++writeCursor % UNZIP_PROGRESS_WRITE_EVERY === 0) {
        await persistProgress();
      }
    };
    const endJob = (error: unknown) =>
      failJob({ patchState, versionId, claimedAttempt, error });

    // Recheck uploader membership at task time.
    let roomActor: NonNullable<RoomActor> | null = null;
    if (doc.ownerId) {
      const { roomActorForUser } =
        await import("@/features/datarooms/server/rooms/orgAccess");
      roomActor = await roomActorForUser(organizationId, doc.ownerId);
      if (
        !roomActor ||
        (docDataRoomId && !(await roomVisibleToActor(docDataRoomId, roomActor)))
      ) {
        return await endJob(
          new UnzipRejectedError(
            "The uploader no longer has access to this destination.",
          ),
        );
      }
    }

    let cancellationCheckedAt = -1;
    const checkCancelled = async (force = false) => {
      cancellationCheckedAt++;
      if (!force && cancellationCheckedAt % UNZIP_PROGRESS_WRITE_EVERY !== 0)
        return;
      const row = await db.query.document.findFirst({
        columns: { metadata: true },
        where: { id: doc.id },
      });
      if (!row || readUnzipCancelled(row.metadata)) {
        throw new UnzipCancelledError();
      }
      // Claim ownership: a retry (attempt+1) owns the version now; this
      // zombie must stop extracting instead of creating duplicate documents
      // per entry.
      const versionRow = await db.query.DocumentVersion.findFirst({
        columns: { processingAttempts: true, processingStatus: true },
        where: { id: versionId },
      });
      if (
        !versionRow ||
        versionRow.processingAttempts !== claimedAttempt ||
        versionRow.processingStatus !== "PROCESSING"
      ) {
        throw new UnzipSupersededError();
      }
    };
    const tmpPath = path.join(
      os.tmpdir(),
      `hvelv-unzip-${doc.id}-${randomUUID()}.zip`,
    );
    try {
      await checkCancelled(true);
      await patchState({ status: "RUNNING", startedAt, error: null });
      logger.info("[unzip-upload] Starting extraction", {
        documentId: doc.id,
        organizationId,
        zipKey,
        fileName: doc.name,
      });
      await downloadZipToTemp({
        zipKey,
        organizationId,
        organizationMetadata,
        tmpPath,
        target: targetForVersionRow(version),
      });
      const planController = new AbortController();
      const planTimeout = setTimeout(
        () =>
          planController.abort(
            new Error(
              `Archive metadata parsing timed out after ${UNZIP_META_TIMEOUT_MS}ms`,
            ),
          ),
        UNZIP_META_TIMEOUT_MS,
      );
      const planCancelPoll = setInterval(() => {
        void checkCancelled(true).catch((error: unknown) => {
          if (error instanceof UnzipCancelledError) planController.abort(error);
        });
      }, UNZIP_CANCEL_POLL_MS);
      const { planned, declaredTotal, tooManyEntries } = await (async () => {
        try {
          return await planUnzipEntries(tmpPath, {
            signal: planController.signal,
          });
        } finally {
          clearTimeout(planTimeout);
          clearInterval(planCancelPoll);
        }
      })();
      if (tooManyEntries) {
        return endJob(
          new UnzipRejectedError(
            `Archive contains too many entries (max ${UNZIP_MAX_ENTRIES})`,
          ),
        );
      }
      const extractable = planned.filter(
        (
          p,
        ): p is Extract<
          typeof p,
          {
            kind: "extract";
          }
        > => p.kind === "extract",
      );
      const skipped = planned.filter(
        (
          p,
        ): p is Extract<
          typeof p,
          {
            kind: "skip";
          }
        > => p.kind === "skip",
      );
      const preflightFailed = planned.filter(
        (
          p,
        ): p is Extract<
          typeof p,
          {
            kind: "fail";
          }
        > => p.kind === "fail",
      );
      if (declaredTotal > MAX_UNZIP_BYTES) {
        return endJob(
          new UnzipRejectedError(
            "Archive is too large after extraction (max 20 GB uncompressed)",
          ),
        );
      }
      progress.totalEntries = extractable.length;
      progress.declaredTotalBytes = declaredTotal;
      progress.skippedFiles = skipped.length;
      progress.skipped = skipped.map((s) => ({
        path: s.path,
        reason: s.reason,
      }));
      progress.failedFiles = preflightFailed.length;
      progress.failed = preflightFailed.map((s) => ({
        path: s.path,
        reason: s.reason,
      }));
      await persistProgress();
      if (extractable.length === 0) {
        return endJob(
          new UnzipRejectedError(
            "The archive contains no supported files to extract.",
          ),
        );
      }
      await checkCancelled();
      const planKey = await getOrgPlanKey(organizationId);
      if (planKey == null) {
        return endJob(new UnzipRejectedError("No active subscription found"));
      }
      if (!(await featureAllowed(organizationId, "autoUnzip"))) {
        return endJob(
          new UnzipRejectedError("Auto-unzip requires the Advanced plan"),
        );
      }
      // Cap first, scope second — mirrors assertDocumentUploadCap, where a
      // null (unlimited) cap short-circuits before any scope is computed.
      const docCap = planLimits(planKey).documents;
      const scope =
        docCap == null
          ? null
          : documentUploadScope(planKey, {
              dataRoomId: docDataRoomId,
              libraryVisible: Boolean(libPlacement),
            });
      if (scope && docCap != null) {
        const activeDocs = await countDocumentPlacements(
          db,
          organizationId,
          scope,
        );
        if (activeDocs + extractable.length > docCap) {
          waitUntil(
            (async () => {
              const { emit, notifyDocumentStorageLimit } =
                await import("@/features/notifications/server");
              await emit("document:storage-limit", () =>
                notifyDocumentStorageLimit(organizationId, {
                  used: activeDocs,
                  limit: docCap,
                  dataRoomId:
                    scope.kind === "dataroom" ? scope.dataRoomId : null,
                }),
              );
            })(),
          );
          return endJob(
            new UnzipRejectedError(
              `This archive would exceed your document limit (${docCap}). Upload a smaller ZIP or upgrade your plan.`,
            ),
          );
        }
      }
      const folderPaths = Array.from(
        new Set(
          extractable
            .map((p) => p.entry.folderPath)
            .filter((p): p is string => p != null),
        ),
      );
      // Folder creation accepts at most maxCount expanded prefixes per call
      // and throws beyond that; reject such archives up front (like the
      // document cap) in every scope instead of failing mid-extraction.
      const folderPrefixes =
        folderPaths.length > 0 ? expandFolderPrefixes(folderPaths) : [];
      if (folderPrefixes.length > BULK_UPLOAD_FOLDER_LIMITS.maxCount) {
        return endJob(
          new UnzipRejectedError(
            `This archive contains too many folders (max ${BULK_UPLOAD_FOLDER_LIMITS.maxCount}). Upload a smaller ZIP or split it into parts.`,
          ),
        );
      }
      // Only mirrored library folders count toward the cap; the lookup must use the resolver's anchor
      // (destination folder, or root for mirrors) or existing folders are missed and deltas overcount.
      const libraryPlan = bulkFolderLibraryPlan({
        destinationFolderId,
        dataRoomId: docDataRoomId,
        isRoomRootUpload,
        libraryVisibleOverride: Boolean(libPlacement),
      });
      if (folderPaths.length > 0 && libraryPlan.mirrorLibrary) {
        const prefixes = folderPrefixes;
        const existing = await findFoldersByPath(
          db,
          { kind: "library", organizationId },
          libraryPlan.baseParentId,
          "active",
          prefixes,
        );
        try {
          await assertFolderUploadAllowed(
            organizationId,
            prefixes.length - existing.size,
          );
        } catch (error) {
          return endJob(new UnzipRejectedError(errorMessage(error)));
        }
      }
      const folderMap =
        folderPaths.length > 0
          ? await resolveFolderMapForUpload({
              paths: folderPaths,
              destinationFolderId,
              organizationId,
              ownerId: doc.ownerId ?? "",
              dataRoomId: docDataRoomId,
              isRoomRootUpload,
              libraryVisibleOverride: Boolean(libPlacement),
              tagIds,
            })
          : null;
      const createdFolderIds = folderMap
        ? [
            ...folderMap.roomCreated.map((folder) => folder.id),
            ...folderMap.libraryCreated.map((folder) => folder.id),
          ]
        : [];
      if (createdFolderIds.length > 0) {
        await patchState({ createdFolderIds });
      }
      // Folder creation reports per-path failures instead of throwing;
      // affected entries fail explicitly below rather than landing at the
      // destination root with no record.
      const failedFolders = folderMap?.failed ?? [];
      const folderFailureFor = (folderPath: string): string | null => {
        for (const failure of failedFolders) {
          if (
            folderPath === failure.path ||
            folderPath.startsWith(`${failure.path}/`)
          ) {
            return failure.error;
          }
        }
        return null;
      };
      // One lookup avoids a SELECT per entry.
      const existingRows = await db
        .select({
          id: document.id,
          originalFilePath: document.originalFilePath,
          metadata: document.metadata,
          entryIndex: sql<number>`(${document.metadata}->>'unzipEntryIndex')::int`,
        })
        .from(document)
        .where(
          andAll(
            eq(document.organizationId, organizationId),
            eq(document.status, "active"),
            sql`${document.metadata}->>'unzipSourceDocumentId' = ${doc.id}`,
            sql`${document.metadata}->>'unzipEntryIndex' IS NOT NULL`,
          ),
        );
      const existingByIndex = new Map<
        number,
        {
          id: string;
          originalFilePath: string | null;
          entryBytes: number | null;
        }
      >();
      for (const row of existingRows) {
        // Null casts become 0 and would match a real entry 0.
        const entryIndexValue = row.entryIndex as number | null;
        if (entryIndexValue == null) continue;
        const entryIndex = Number(entryIndexValue);
        const entryBytes = (row.metadata as JsonObject | null)?.[
          "unzipEntryBytes"
        ];
        if (Number.isFinite(entryIndex)) {
          existingByIndex.set(entryIndex, {
            id: row.id,
            originalFilePath: row.originalFilePath,
            entryBytes:
              typeof entryBytes === "number" && Number.isFinite(entryBytes)
                ? entryBytes
                : null,
          });
        }
      }
      // Reads are sequential; buffered uploads use a bounded pool.
      const totalExtracted = { bytes: 0 };
      let cancelledRef = false;
      const wasCancelled = (): boolean => cancelledRef;
      // Refreshed by the extraction-phase poll below; stream guards check it
      // per chunk so cancel takes effect inside a large entry, not after it.
      const abortCheck = { cancelled: false };
      const writeGate = orderedGate(extractable.map((p) => p.entry.index));
      const readEntryBuffer = async (
        zipfile: yauzl.ZipFile,
        entry: yauzl.Entry,
        plannedEntry: PlannedEntry,
      ): Promise<{ buffer: Buffer; bytes: number }> => {
        const rs = await new Promise<Readable>(
          (resolveStream, rejectStream) => {
            zipfile.openReadStream(entry, (err, stream) =>
              err ? rejectStream(err) : resolveStream(stream),
            );
          },
        );
        // pipeline-based collection: source inflate errors reject the entry
        // instead of escaping as unhandled stream errors.
        return zip.collectStreamWithLimits(rs, {
          compressedSize: plannedEntry.compressedSize,
          totalExtracted,
          maxEntryBytes: UNZIP_BUFFER_BYTES,
          expectedCrc32: plannedEntry.crc32,
          shouldAbort: () => abortCheck.cancelled || cancelledRef,
        });
      };
      /** Never throws. */
      const recordEntryFailure = (
        plannedEntry: PlannedEntry,
        error: unknown,
      ) => {
        progress.failedFiles++;
        progress.failed = pushCapped(
          progress.failed,
          { path: plannedEntry.path, reason: errorMessage(error) },
          UNZIP_SUMMARY_ITEM_CAP,
        );
      };
      /** Idempotent per entry; never throws. */
      const runPersistExtracted = async (opts: {
        plannedEntry: PlannedEntry;
        entryBuffer: Buffer | null;
        /** Actual bytes for streaming entries. */
        actualBytes?: number | undefined;
        zipfile: yauzl.ZipFile | null;
        entry: yauzl.Entry | null;
      }): Promise<void> => {
        if (cancelledRef) return;
        const { plannedEntry, entryBuffer, actualBytes, zipfile, entry } = opts;
        const entryIndex = plannedEntry.index;
        const existingDoc = existingByIndex.get(entryIndex) ?? null;
        const fileKey =
          existingDoc?.originalFilePath ??
          buildUnzipEntryKey({
            organizationId,
            organizationMetadata,
            zipDocumentId: doc.id,
            entryIndex,
            fileName: plannedEntry.fileName,
            target: entryTarget,
          });
        // Reused entries already counted their bytes on the previous run.
        let extractedBytes =
          existingDoc?.entryBytes ??
          actualBytes ??
          zip.usableDeclaredSize(plannedEntry.uncompressedSize);
        if (!existingDoc) {
          const folderFailure = plannedEntry.folderPath
            ? folderFailureFor(plannedEntry.folderPath)
            : null;
          if (folderFailure) {
            recordEntryFailure(plannedEntry, new Error(folderFailure));
            await maybePersistProgress();
            return;
          }
          let readStream: Readable | null = null;
          let sourceStream: Readable | null = null;
          let actual = { bytes: 0 };
          try {
            if (entryBuffer) {
              readStream = Readable.from(entryBuffer);
            } else if (zipfile && entry) {
              sourceStream = await new Promise<Readable>(
                (resolveStream, rejectStream) => {
                  zipfile.openReadStream(entry, (err, rs) =>
                    err ? rejectStream(err) : resolveStream(rs),
                  );
                },
              );
              // Forward inflate errors into the guarded stream: an unhandled
              // source `error` event would crash the worker, not fail the entry.
              const limited = zip.limitEntryStream(sourceStream, {
                compressedSize: plannedEntry.compressedSize,
                totalExtracted,
                expectedCrc32: plannedEntry.crc32,
                shouldAbort: () => abortCheck.cancelled || cancelledRef,
              });
              readStream = limited.stream;
              actual = limited.actual;
            } else {
              throw new Error(
                `Missing zip handle for entry ${plannedEntry.fileName}`,
              );
            }
            await uploadStreamToS3({
              filePath: fileKey,
              readStream,
              contentType:
                plannedEntry.contentType ?? "application/octet-stream",
              organizationId,
              target: entryTarget,
            });
            if (!entryBuffer) extractedBytes = actual.bytes;
            await checkCancelled(true);
          } catch (error) {
            try {
              sourceStream?.destroy();
              readStream?.destroy();
            } catch {
              // already destroyed
            }
            if (error instanceof UnzipCancelledError) {
              await deleteOrphanUpload({
                organizationId,
                key: fileKey,
                label: `cancelled entry ${entryIndex}`,
                target: entryTarget,
              });
              return;
            }
            await deleteOrphanUpload({
              organizationId,
              key: fileKey,
              label: `entry ${entryIndex}`,
              target: entryTarget,
            });
            recordEntryFailure(plannedEntry, error);
            await maybePersistProgress();
            return;
          }
        }
        await writeGate.wait(entryIndex);
        if (wasCancelled()) return;
        try {
          await checkCancelled(true);
          if (!existingDoc) {
            const createdDoc = await createDocument({
              // Ownerless (a viewer's upload) is granted by its link.
              roomActor,
              storageTarget: entryTarget,
              documentInput: {
                name: plannedEntry.fileName,
                key: fileKey,
                storageType: "S3_PATH",
                contentType: plannedEntry.contentType,
                fileSize: null,
                type: plannedEntry.type ?? undefined,
              },
              organizationId,
              ownerId: doc.ownerId,
              actorUserId: doc.ownerId ?? "",
              destinationFolderId,
              relativePath: plannedEntry.folderPath,
              dataRoomId: docDataRoomId,
              isRoomRootUpload,
              libraryVisible: Boolean(libPlacement),
              tagIds,
              metadata: {
                unzipSourceDocumentId: doc.id,
                unzipEntryIndex: entryIndex,
                unzipEntryBytes: extractedBytes,
              } satisfies JsonObject,
              auditActor: actor
                ? {
                    id: actor.id,
                    name: actor.name || actor.email,
                    email: actor.email,
                  }
                : undefined,
              resolvedFolderIds: plannedEntry.folderPath
                ? (mapFolderEntry(
                    folderMap?.folderMap[plannedEntry.folderPath],
                  ) ?? null)
                : null,
              deferProcessingDispatch: true,
            });
            if (createdDoc.dispatch) jobDispatches.push(createdDoc.dispatch);
            const primaryVersion =
              createdDoc.versions.find((version) => version.isPrimary) ??
              createdDoc.versions[0];
            if (primaryVersion) {
              pendingDispatch.push({
                versionId: primaryVersion.id,
                type: primaryVersion.type,
                contentType: primaryVersion.contentType,
                fileSize: primaryVersion.fileSize,
              });
            }
          }
          progress.extractedFiles++;
          progress.bytesExtracted += extractedBytes;
        } catch (error) {
          if (error instanceof UnzipCancelledError) {
            cancelledRef = true;
            if (!existingDoc) {
              await deleteOrphanUpload({
                organizationId,
                key: fileKey,
                label: `cancelled entry ${entryIndex}`,
                target: entryTarget,
              });
            }
            return;
          }
          if (!existingDoc) {
            await deleteOrphanUpload({
              organizationId,
              key: fileKey,
              label: `entry ${entryIndex}`,
              target: entryTarget,
            });
          }
          recordEntryFailure(plannedEntry, error);
        }
        await maybePersistProgress();
      };
      const persistExtracted = async (
        opts: Parameters<typeof runPersistExtracted>[0],
      ): Promise<void> => {
        const entryIndex = opts.plannedEntry.index;
        try {
          await runPersistExtracted(opts);
        } finally {
          writeGate.release(entryIndex);
        }
      };
      // Bounded pool with slot-based backpressure.
      const poolInflight = new Set<Promise<void>>();
      const enqueueExtract = (
        plannedEntry: PlannedEntry,
        buffer: Buffer,
        actualBytes: number,
      ) => {
        // Keep worker promises non-rejecting; failures are recorded inside.
        const p = persistExtracted({
          plannedEntry,
          entryBuffer: buffer,
          actualBytes,
          zipfile: null,
          entry: null,
        })
          .catch((e: unknown) => {
            logger.error("[unzip-upload] buffered entry worker failed", {
              documentId: doc.id,
              entryIndex: plannedEntry.index,
              message: errorMessage(e),
            });
          })
          .finally(() => poolInflight.delete(p));
        poolInflight.add(p);
        return p;
      };
      const waitForSlot = async () => {
        while (poolInflight.size >= UNZIP_PARALLEL_UPLOADS) {
          await Promise.race([...poolInflight]);
        }
      };
      const drainPool = async () => {
        while (poolInflight.size > 0) {
          await Promise.race([...poolInflight]);
        }
      };
      {
        const zipfile = await openZip(tmpPath);
        let extractFailed = false;
        const hasExtractFailed = (): boolean => extractFailed;
        // Poll the cancel flag during extraction (in addition to per-entry
        // checkpoints) so stream guards can abort a large in-flight entry.
        // Started only after the archive opened; cleared in finally below.
        const cancelPoll = setInterval(() => {
          void checkCancelled(true).catch((error: unknown) => {
            if (error instanceof UnzipCancelledError) {
              abortCheck.cancelled = true;
            }
          });
        }, UNZIP_EXTRACT_CANCEL_POLL_MS);
        try {
          await new Promise<void>((resolve, reject) => {
            let cursor = 0;
            zipfile.on("error", (e) => {
              extractFailed = true;
              reject(toError(e));
            });
            zipfile.on("end", () => resolve());
            zipfile.on("entry", (entry: yauzl.Entry) => {
              // Directory entries were not planned; skip.
              if (zip.isDirectoryEntry(entry.fileName)) {
                zipfile.readEntry();
                return;
              }
              const plan = planned[cursor++];
              if (
                !plan ||
                plan.kind === "skip" ||
                plan.kind === "fail" ||
                plan.entry.rawName !== entry.fileName
              ) {
                zipfile.readEntry();
                return;
              }
              void (async () => {
                const plannedEntry = plan.entry;
                try {
                  await checkCancelled();
                  // Buffer only declared small sizes.
                  const declaredSize = plannedEntry.uncompressedSize;
                  const buffered =
                    declaredSize > 0 && declaredSize <= UNZIP_BUFFER_BYTES;
                  if (buffered) {
                    let zipEntry: {
                      buffer: Buffer;
                      bytes: number;
                    };
                    try {
                      zipEntry = await readEntryBuffer(
                        zipfile,
                        entry,
                        plannedEntry,
                      );
                    } catch (error) {
                      writeGate.release(plannedEntry.index);
                      if (error instanceof UnzipCancelledError) {
                        cancelledRef = true;
                        throw error;
                      }
                      recordEntryFailure(plannedEntry, error);
                      await maybePersistProgress();
                      zipfile.readEntry();
                      return;
                    }
                    void enqueueExtract(
                      plannedEntry,
                      zipEntry.buffer,
                      zipEntry.bytes,
                    );
                    await waitForSlot();
                  } else {
                    // Large or unknown-size entry - stream inline.
                    await persistExtracted({
                      plannedEntry,
                      entryBuffer: null,
                      zipfile,
                      entry,
                    });
                  }
                } catch (error) {
                  extractFailed = true;
                  if (error instanceof UnzipCancelledError) {
                    cancelledRef = true;
                  }
                  reject(toError(error));
                  return;
                }
                if (cancelledRef || abortCheck.cancelled) {
                  extractFailed = true;
                  cancelledRef = true;
                  reject(new UnzipCancelledError());
                  return;
                }
                zipfile.readEntry();
              })();
            });
            // Prime the first entry (lazyEntries).
            zipfile.readEntry();
          });
        } finally {
          clearInterval(cancelPoll);
          if (hasExtractFailed()) writeGate.releaseAll();
          // Drain workers before rollback.
          await drainPool();
          // yauzl keeps the fd open until close().
          zipfile.close();
        }
      }
      await persistProgress();
      if (progress.extractedFiles === 0) {
        return endJob(
          new Error("No files could be extracted from the archive."),
        );
      }
      const status = progress.failedFiles > 0 ? "PARTIAL" : "COMPLETED";
      const written = await patchState({
        status,
        completedAt: new Date().toISOString(),
      });
      if (!written) throw new UnzipCancelledError();
      await markVersionCompleted(versionId, {}, claimedAttempt);
      await dispatchPendingProcessing();
      if (jobDispatches.length > 0) {
        enqueueWebhooks(organizationId, jobDispatches);
      }
      // Best-effort: folders whose files all failed should not linger empty.
      try {
        await pruneEmptyCreatedFolders({
          organizationId,
          zipDocumentId: doc.id,
        });
      } catch (error) {
        logger.warn("[unzip-upload] Failed to prune empty folders", {
          documentId: doc.id,
          message: errorMessage(error),
        });
      }
      logger.info("[unzip-upload] Finished", {
        documentId: doc.id,
        organizationId,
        status,
        totalEntries: progress.totalEntries,
        extractedFiles: progress.extractedFiles,
        skippedFiles: progress.skippedFiles,
        failedFiles: progress.failedFiles,
        durationMs: Date.now() - new Date(startedAt).getTime(),
      });
      return {
        status,
        extracted: progress.extractedFiles,
      };
    } catch (error) {
      if (error instanceof UnzipSupersededError) {
        // Newer claimed run owns this job: stop quietly, never roll back.
        return { skipped: true, reason: "superseded" as const };
      }
      if (error instanceof UnzipCancelledError) {
        logger.info("[unzip-upload] Cancelled; rolling back", {
          documentId: doc.id,
          organizationId,
        });
        await rollbackUnzipJob({
          organizationId,
          zipDocumentId: doc.id,
          organizationMetadata,
        });
        return { cancelled: true };
      }
      // Documents created before the failure still need their webhooks.
      if (jobDispatches.length > 0) {
        enqueueWebhooks(organizationId, jobDispatches);
      }
      await dispatchPendingProcessing();
      logger.error("[unzip-upload] Failed", {
        documentId: doc.id,
        organizationId,
        message: errorMessage(error),
      });
      return endJob(error);
    } finally {
      try {
        fs.unlinkSync(tmpPath);
      } catch {
        // Already gone.
      }
    }
  },
});
