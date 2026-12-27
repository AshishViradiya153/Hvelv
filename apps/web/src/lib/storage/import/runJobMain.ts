import { getOrgPlanKey } from "@/features/billing/server/assertPlanLimit";
import { docCountScope } from "@/features/billing/shared/plans/planUi";
import {
  planLimits,
  type DocumentLimitScope,
} from "@/features/billing/shared/plans/resourceLimits";
import { addFoldersWithContents } from "@/features/datarooms/server/ordering/addFolders";
import { createDataroomCore } from "@/features/datarooms/server/rooms/dataroomCrud";
import { resolveFolderMapForUpload } from "@/features/folders/server/bulk/bulkFolderResolve";
import { resolveAuditUser, type AuditUser } from "@/lib/audit/auditActor";
import {
  auditDocsAdded,
  auditFoldersCreated,
  auditRoomCreated,
} from "@/lib/audit/dataroomAdminAudit";

import "server-only";

import { db } from "@hvelv/db";
import { parseCustomerStorage } from "@hvelv/object-storage";

import { orgStoragePrefix } from "@/lib/storage/keyPrefix";
import { getOrgS3 } from "@/lib/storage/s3Client";
import { pushCapped } from "@/lib/utils/pushCapped";
import type { Dispatch } from "@/lib/webhooks/buildDispatch";
import { enqueueWebhooks } from "@/lib/webhooks/enqueue";

import { parseImportGrant } from "./grant";
import { isImportCancelled, patchImportJob, seedImportStats } from "./jobState";
import {
  IMPORT_COPY_CONCURRENCY,
  IMPORT_PROGRESS_WRITE_EVERY,
  IMPORT_SUMMARY_ITEM_CAP,
} from "./limits";
import { planFolderPaths } from "./plan";
import { mapPool } from "./pool";
import {
  compactSelection,
  folderNameFromPrefix,
  folderPathForImportKey,
  isKeyUnderPrefix,
  normalizeScanPrefix,
  uniqueImportRootLabels,
} from "./prefixes";
import { uniqueRoomName } from "./rooms";
import { copyOne } from "./runJobCopy";
import {
  buildPlan,
  importCapacityError,
  resolveDestinationRoom,
} from "./runJobPlan";
import { CancelledError } from "./shared";
import type {
  ImportDestination,
  ImportJobStats,
  ImportSelection,
} from "./types";

export async function runStorageImportJob(args: {
  jobId: string;
  organizationId: string;
}): Promise<void> {
  const job = await db.query.storageImportJob.findFirst({
    where: { id: args.jobId, organizationId: args.organizationId },
  });
  if (!job) throw new Error("Import job not found");
  const organization = await db.query.Organization.findFirst({
    columns: { id: true, metadata: true },
    where: { id: args.organizationId },
  });
  if (!organization) throw new Error("Organization not found");
  const customer = parseCustomerStorage(organization.metadata);
  if (!customer) {
    throw new Error("Connected storage is not available");
  }
  if (
    typeof job.selection !== "object" ||
    job.selection === null ||
    typeof job.destination !== "object" ||
    job.destination === null
  ) {
    throw new Error("Storage import job is malformed");
  }
  const selection = job.selection as ImportSelection;
  const destination = job.destination as ImportDestination;
  const grant = parseImportGrant(organization.metadata);
  if (!grant) {
    throw new Error("Storage import access was revoked");
  }
  const scanPrefixes = selection.scanPrefixes ?? grant.scanPrefixes;
  if (!scanPrefixes.length) {
    throw new Error("Connected storage import is not enabled");
  }
  if (
    !scanPrefixes.every((prefix) =>
      grant.scanPrefixes.some((allowed) => isKeyUnderPrefix(prefix, allowed)),
    )
  ) {
    throw new Error("Storage import prefixes are no longer allowed");
  }
  const hidePrefix = orgStoragePrefix({
    organizationId: args.organizationId,
    organizationMetadata: organization.metadata,
  });
  const orgS3 = await getOrgS3(args.organizationId, undefined, {
    orgMetadata: organization.metadata,
  });
  let stats = seedImportStats();
  // Mutated inside the pool so progress reflects copy-phase work, not just the end.
  let progress = {
    copied: 0,
    failed: 0,
    failedItems: [] as ImportJobStats["failedItems"],
  };
  const mark = async (
    status?: "RUNNING" | "COMPLETED" | "FAILED" | "CANCELLED",
    errorMessage?: string | null,
  ) => {
    await patchImportJob({
      jobId: args.jobId,
      organizationId: args.organizationId,
      status,
      stats: { ...stats, ...progress },
      errorMessage,
      completed:
        status === "COMPLETED" || status === "FAILED" || status === "CANCELLED",
    });
  };
  if (job.cancelled) {
    await mark("CANCELLED");
    return;
  }
  await mark("RUNNING");
  if (!job.createdById) {
    throw new Error("Import job is missing an actor");
  }
  const actorUserId = job.createdById;
  // Runs later as its creator: re-check membership (left, or excluded from the room).
  const { roomActorForUser } =
    await import("@/features/datarooms/server/rooms/orgAccess");
  const resolvedActor = await roomActorForUser(
    args.organizationId,
    actorUserId,
  );
  if (!resolvedActor) {
    await mark("FAILED", "The member who started this import has left.");
    return;
  }
  const roomActor = resolvedActor;
  const auditUser: AuditUser = await resolveAuditUser(actorUserId);
  const libraryVisible =
    destination.mode === "many_rooms" || destination.mode === "library"
      ? true
      : destination.libraryVisible;
  const targetFolderId = destination.targetFolderId ?? null;
  // many_rooms: root labels must match folderPathForImportKey. targetFolderId
  // is never set with many_rooms (only from All Docs / room entry points).
  const selectionItemsForPlan = selection.items;
  const selectionCompactItems = compactSelection(selectionItemsForPlan);
  const selectionRootLabels = uniqueImportRootLabels(
    selectionCompactItems
      .filter((item) => item.type === "prefix")
      .map((item) => item.key),
  );
  const manyRoomRequested =
    destination.mode === "many_rooms"
      ? (destination.manyRoomPrefixes ?? []).map(normalizeScanPrefix)
      : [];
  const manyRoomLabels = new Map<string, string>();
  for (const prefix of manyRoomRequested) {
    // Reuse the selection's root label so the room points at the same
    // library folder that planImport built for these documents.
    const label = folderPathForImportKey(
      `${prefix}__hvelv_room__`,
      selectionCompactItems,
      selectionRootLabels,
    );
    if (label) manyRoomLabels.set(prefix, label);
  }
  const manyRoomPrefixPaths = Array.from(manyRoomLabels.values());
  const sourcePrefixByRoomLabel = new Map(
    Array.from(manyRoomLabels, ([prefix, label]) => [label, prefix] as const),
  );
  const roomPrefixForKey = (key: string): string | null => {
    let match: string | null = null;
    for (const prefix of manyRoomLabels.keys()) {
      if (
        isKeyUnderPrefix(key, prefix) &&
        (!match || prefix.length > match.length)
      ) {
        match = prefix;
      }
    }
    return match;
  };

  const planKey = await getOrgPlanKey(args.organizationId);
  const documentScope: DocumentLimitScope =
    planKey && docCountScope(planKey) === "dataroom" ? "dataroom" : "library";
  const documentCap = planKey ? planLimits(planKey).documents : null;
  // Phase 1: serialized planning (no shared mutable state).
  const plan = await buildPlan({
    organizationId: args.organizationId,
    orgS3,
    customer,
    scanPrefixes,
    hidePrefix,
    selectionItems: selection.items,
  });
  stats = {
    ...plan.stats,
    roomsCreated: stats.roomsCreated,
  };
  // Seed live counters with the planning outcome so copy results accumulate on top.
  progress = {
    copied: 0,
    failed: plan.stats.failed,
    failedItems: [...plan.stats.failedItems],
  };
  const capacityError = await importCapacityError({
    organizationId: args.organizationId,
    mode: destination.mode,
    planKey,
    documentScope,
    documentCap,
    items: plan.items,
    existingRoomId: destination.existingRoomId ?? null,
    manyRoomLabels,
  });
  if (capacityError) {
    await mark("FAILED", capacityError);
    return;
  }
  if (await isImportCancelled(args.jobId, args.organizationId)) {
    await mark("CANCELLED");
    return;
  }
  // Resolve AFTER planning so a rejected/empty plan never leaves an orphan
  // dataroom; a zero-item one_room import skips creation entirely.
  let dataRoomId: string | null = null;
  if (destination.mode !== "one_room" || plan.items.length > 0) {
    try {
      dataRoomId = await resolveDestinationRoom({
        organizationId: args.organizationId,
        actorUserId,
        auditUser,
        roomActor,
        destination,
      });
    } catch (error) {
      await mark(
        "FAILED",
        error instanceof Error
          ? error.message
          : "Could not prepare the destination",
      );
      return;
    }
  }
  if (dataRoomId) stats.roomsCreated = [dataRoomId];
  // Top-level prefixes must be in the folder map even with no direct files,
  // or the matching many_rooms dataroom never gets created.
  const folderPaths = planFolderPaths(plan, manyRoomPrefixPaths);
  if (await isImportCancelled(args.jobId, args.organizationId)) {
    await mark("CANCELLED");
    return;
  }
  const resolvedFolders = await resolveFolderMapForUpload({
    paths: folderPaths,
    organizationId: args.organizationId,
    ownerId: actorUserId,
    dataRoomId,
    destinationFolderId: targetFolderId,
    // No target folder => room root, so nested imports stay room-local.
    isRoomRootUpload: Boolean(dataRoomId) && libraryVisible && !targetFolderId,
    libraryVisibleOverride: libraryVisible,
  });
  if (resolvedFolders.failed.length > 0) {
    await mark(
      "FAILED",
      resolvedFolders.failed[0]?.error ??
        "Could not prepare the destination folders.",
    );
    return;
  }
  // many_rooms: create every dataroom BEFORE copying so a creation failure aborts before any object is
  // copied. Folders link in after (Phase 3) because the files must already exist in the library folders.
  const manyRoomRooms: Array<{
    prefixPath: string;
    sourcePrefix: string;
    roomId: string;
  }> = [];
  if (destination.mode === "many_rooms") {
    for (const prefixPath of manyRoomPrefixPaths) {
      if (await isImportCancelled(args.jobId, args.organizationId)) {
        await mark("CANCELLED");
        return;
      }
      const entry = resolvedFolders.folderMap[prefixPath];
      const folderId = entry?.libraryFolderId;
      if (!folderId) {
        progress.failed += 1;
        progress.failedItems = pushCapped(
          progress.failedItems,
          {
            key: prefixPath,
            error: "Could not prepare the folder for this dataroom.",
          },
          IMPORT_SUMMARY_ITEM_CAP,
        );
        continue;
      }
      const name = await uniqueRoomName(
        args.organizationId,
        folderNameFromPrefix(prefixPath),
      );
      const created = await createDataroomCore({
        organizationId: args.organizationId,
        ownerId: actorUserId,
        name,
      });
      if (!created.ok) {
        await mark("FAILED", `Could not create the dataroom “${name}”.`);
        return;
      }
      auditRoomCreated({
        organizationId: args.organizationId,
        dataRoomId: created.data.dataRoom.id,
        user: auditUser,
        dataroom: { id: created.data.dataRoom.id, name },
      });
      manyRoomRooms.push({
        prefixPath,
        sourcePrefix: sourcePrefixByRoomLabel.get(prefixPath) ?? prefixPath,
        roomId: created.data.dataRoom.id,
      });
      stats.roomsCreated = [...stats.roomsCreated, created.data.dataRoom.id];
    }
  }
  // Cancellation polled per item; the CancelledError throw aborts the pool.
  const jobDispatches: Dispatch[] = [];
  const planItems = plan.items;
  const documentIdByKey = new Map<string, string>();
  const kindByKey = new Map<string, "copied" | "unchanged">();
  let placedUnchanged = 0;
  let cancelRequested = false;
  try {
    let processed = 0;
    await mapPool(
      planItems,
      IMPORT_COPY_CONCURRENCY,
      async (item) => {
        processed += 1;
        const result = await copyOne(
          {
            jobId: args.jobId,
            auditUser,
            organizationId: args.organizationId,
            orgS3,
            customer,
            orgMetadata: organization.metadata,
            actorUserId,
            roomActor,
            dataRoomId,
            libraryVisible,
            destinationFolderId: targetFolderId,
            folderMap: resolvedFolders.folderMap,
            dispatches: jobDispatches,
          },
          item,
        );
        if (result.kind === "failed") {
          if (!item.copyVersion) {
            stats.skipped = Math.max(0, stats.skipped - 1);
            stats.skippedItems = stats.skippedItems.filter(
              (entry) => entry.key !== item.key,
            );
          }
          progress.failed += 1;
          progress.failedItems = pushCapped(
            progress.failedItems,
            {
              key: result.key,
              error: result.error,
            },
            IMPORT_SUMMARY_ITEM_CAP,
          );
        } else {
          documentIdByKey.set(result.key, result.documentId);
          kindByKey.set(result.key, result.kind);
          if (result.kind === "copied") progress.copied += 1;
          else placedUnchanged += 1;
        }
        if (await isImportCancelled(args.jobId, args.organizationId)) {
          cancelRequested = true;
          throw new CancelledError();
        }
        if (processed % IMPORT_PROGRESS_WRITE_EVERY === 0) {
          await mark("RUNNING");
        }
      },
      // Sibling workers must stop pulling items once cancellation is detected;
      // otherwise they keep copying as unawaited promises after the throw.
      () => cancelRequested,
    );
  } catch (error) {
    if (error instanceof CancelledError) {
      if (jobDispatches.length > 0) {
        enqueueWebhooks(args.organizationId, jobDispatches);
      }
      await mark("CANCELLED");
      return;
    }
    // Created documents persist on this path, so their events must fire —
    // dropping them would silently lose webhook notifications for work already done.
    if (jobDispatches.length > 0) {
      enqueueWebhooks(args.organizationId, jobDispatches);
    }
    throw error;
  }
  if (await isImportCancelled(args.jobId, args.organizationId)) {
    await mark("CANCELLED");
    return;
  }
  const keyByDocumentId = new Map(
    Array.from(documentIdByKey, ([key, id]) => [id, key] as const),
  );
  const failRoomDocuments = (
    documentIds: string[],
    message: string,
    fallbackKey: string,
  ) => {
    if (documentIds.length === 0) {
      progress.failed += 1;
      progress.failedItems = pushCapped(
        progress.failedItems,
        { key: fallbackKey, error: message },
        IMPORT_SUMMARY_ITEM_CAP,
      );
      return;
    }
    for (const id of documentIds) {
      const key = keyByDocumentId.get(id);
      if (!key) continue;
      const kind = kindByKey.get(key);
      if (kind === "copied") progress.copied = Math.max(0, progress.copied - 1);
      else if (kind === "unchanged") {
        placedUnchanged = Math.max(0, placedUnchanged - 1);
      }
      progress.failed += 1;
      progress.failedItems = pushCapped(
        progress.failedItems,
        { key, error: message },
        IMPORT_SUMMARY_ITEM_CAP,
      );
    }
  };
  if (destination.mode === "many_rooms") {
    for (const { prefixPath, sourcePrefix, roomId } of manyRoomRooms) {
      if (await isImportCancelled(args.jobId, args.organizationId)) {
        await mark("CANCELLED");
        return;
      }
      const entry = resolvedFolders.folderMap[prefixPath];
      const folderId = entry?.libraryFolderId;
      if (!folderId) continue;
      const documentIds = planItems
        .filter((item) => roomPrefixForKey(item.key) === sourcePrefix)
        .map((item) => documentIdByKey.get(item.key))
        .filter((id): id is string => Boolean(id));
      try {
        const added = await addFoldersWithContents({
          organizationId: args.organizationId,
          dataRoomId: roomId,
          folderIds: [folderId],
          ownerId: actorUserId,
          actorScope: "ALL",
          documentIds,
        });
        if (added.auditCreatedFolders.length > 0) {
          auditFoldersCreated({
            organizationId: args.organizationId,
            dataRoomId: roomId,
            user: auditUser,
            operationId: `storage-import:${args.jobId}`,
            folders: added.auditCreatedFolders,
          });
        }
        if (added.auditAddedDocuments.length > 0) {
          auditDocsAdded({
            organizationId: args.organizationId,
            dataRoomId: roomId,
            user: auditUser,
            operationId: `storage-import:${args.jobId}`,
            documents: added.auditAddedDocuments,
          });
        }
        const present = new Set(added.sourceDocumentIds);
        const missing = documentIds.filter((id) => !present.has(id));
        failRoomDocuments(
          missing,
          "The document was not added to its dataroom.",
          prefixPath,
        );
      } catch (error) {
        failRoomDocuments(
          documentIds,
          error instanceof Error
            ? error.message
            : "Could not add the folder to its dataroom.",
          prefixPath,
        );
      }
    }
  }
  if (jobDispatches.length > 0) {
    enqueueWebhooks(args.organizationId, jobDispatches);
  }
  if (await isImportCancelled(args.jobId, args.organizationId)) {
    await mark("CANCELLED");
    return;
  }
  const status =
    progress.failed > 0 && progress.copied === 0 && placedUnchanged === 0
      ? "FAILED"
      : "COMPLETED";
  await mark(status, status === "FAILED" ? "Nothing could be imported." : null);
}
