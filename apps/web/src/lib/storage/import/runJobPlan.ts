import {
  getOrgPlanKey,
  remainingDocumentSlots,
} from "@/features/billing/server/assertPlanLimit";
import {
  documentLimitMessage,
  documentPlanRequiredMessage,
  type DocumentLimitScope,
} from "@/features/billing/shared/plans/resourceLimits";
import { libraryPlacedDocIds } from "@/features/content/server/nodes/service/helpers/libraryPlacement";
import { createDataroomCore } from "@/features/datarooms/server/rooms/dataroomCrud";
import { type RoomActor } from "@/features/datarooms/server/rooms/orgAccess";
import { type AuditUser } from "@/lib/audit/auditActor";
import { auditRoomCreated } from "@/lib/audit/dataroomAdminAudit";

import "server-only";

import { db, eq, inArray } from "@hvelv/db";
import { parseCustomerStorage } from "@hvelv/object-storage";

import { roomVisibleToActor } from "@/lib/api/roomExclusion";
import { chunkArray } from "@/lib/async/mapWithConcurrency";
import { andAll } from "@/lib/db/sqlPredicates";
import { getOrgS3 } from "@/lib/storage/s3Client";

import { headSourceObject } from "./copyObject";
import {
  IMPORT_MAX_OBJECTS,
  IMPORT_META_CONCURRENCY,
  IMPORT_SUMMARY_ITEM_CAP,
} from "./limits";
import { listPrefixRecursive, type ListedFile } from "./listPrefix";
import {
  countDocumentsByPrefix,
  planImport,
  type CopyPlan,
  type PlannedCopy,
} from "./plan";
import { mapPool } from "./pool";
import {
  compactSelection,
  fileNameFromKey,
  folderNameFromPrefix,
} from "./prefixes";
import { uniqueRoomName } from "./rooms";
import type { ImportDestination, ImportSelectionEntry } from "./types";

async function listSelection(args: {
  client: Parameters<typeof listPrefixRecursive>[0]["client"];
  bucket: string;
  hidePrefix: string | null;
  items: ImportSelectionEntry[];
  maxObjects: number;
}): Promise<ListedFile[]> {
  const compact = compactSelection(args.items);
  const seen = new Set<string>();
  // One extra slot detects "more than maxObjects" without fully enumerating an oversized selection.
  const budget = { remaining: args.maxObjects + 1 };
  // Prefix listings run concurrently; Promise.all keeps selection order so limit accounting is stable.
  const contributions = await Promise.all(
    compact.map(async (item): Promise<ListedFile[]> => {
      if (item.type === "object") {
        if (budget.remaining <= 0) return [];
        budget.remaining -= 1;
        return [
          {
            key: item.key,
            name: fileNameFromKey(item.key),
            size: 0,
            lastModified: null,
            etag: null,
          },
        ];
      }
      return listPrefixRecursive({
        client: args.client,
        bucket: args.bucket,
        prefix: item.key,
        hidePrefix: args.hidePrefix,
        maxObjects: args.maxObjects,
        budget,
      });
    }),
  );
  const files: ListedFile[] = [];
  for (const contribution of contributions) {
    for (const file of contribution) {
      if (seen.has(file.key)) continue;
      seen.add(file.key);
      files.push(file);
    }
  }
  // Past the shared cap => the whole selection is too big.
  if (files.length > args.maxObjects) {
    throw new Error(
      `This selection has more than ${args.maxObjects} files. Narrow the folders and try again.`,
    );
  }
  return files;
}
/** List metadata when present (avoids a HEAD per object); else HEAD. */
async function resolveSourceMeta(args: {
  client: Parameters<typeof headSourceObject>[0]["client"];
  bucket: string;
  file: ListedFile;
}): Promise<{
  size: number;
  etag: string | null;
  contentType: string | null;
}> {
  if (args.file.etag && args.file.size > 0) {
    return {
      size: args.file.size,
      etag: args.file.etag,
      contentType: null,
    };
  }
  const head = await headSourceObject({
    client: args.client,
    bucket: args.bucket,
    key: args.file.key,
  });
  return {
    size: head.contentLength,
    etag: head.etag,
    contentType: head.contentType,
  };
}
/** Planning only — no writes. */
export async function buildPlan(args: {
  organizationId: string;
  orgS3: Awaited<ReturnType<typeof getOrgS3>>;
  customer: NonNullable<ReturnType<typeof parseCustomerStorage>>;
  scanPrefixes: string[];
  hidePrefix: string | null;
  selectionItems: ImportSelectionEntry[];
}): Promise<CopyPlan> {
  const listed = await listSelection({
    client: args.orgS3.client,
    bucket: args.customer.bucket,
    hidePrefix: args.hidePrefix,
    items: args.selectionItems,
    maxObjects: IMPORT_MAX_OBJECTS,
  });
  // Chunked to stay under the PG bind-parameter limit.
  const keys = listed.map((file) => file.key);
  const existingRows: Array<{
    sourceKey: string;
    etag: string | null;
    documentId: string;
  }> = [];
  if (keys.length > 0) {
    const CHUNK_SIZE = 1000;
    const chunks = chunkArray(keys, CHUNK_SIZE);
    const chunkResults = await Promise.all(
      chunks.map((chunk) =>
        db.query.storageImportedObject.findMany({
          columns: { sourceKey: true, etag: true, documentId: true },
          where: {
            organizationId: args.organizationId,
            bucket: args.customer.bucket,
            endpoint: args.customer.endpoint,
            sourceKey: { in: chunk },
          },
        }),
      ),
    );
    for (const rows of chunkResults) {
      existingRows.push(...rows);
    }
  }
  const existingByKey = new Map<
    string,
    {
      etag: string | null;
      documentId: string;
    }
  >();
  for (const row of existingRows) {
    existingByKey.set(row.sourceKey, {
      etag: row.etag,
      documentId: row.documentId,
    });
  }
  // Unbounded HEAD fan-out trips S3 rate limits.
  const failedMeta: Array<{ key: string; error: string }> = [];
  const files = await mapPool(listed, IMPORT_META_CONCURRENCY, async (file) => {
    try {
      const meta = await resolveSourceMeta({
        client: args.orgS3.client,
        bucket: args.customer.bucket,
        file,
      });
      return {
        key: file.key,
        name: file.name,
        size: meta.size,
        etag: meta.etag,
        contentType: meta.contentType,
      };
    } catch (error) {
      failedMeta.push({
        key: file.key,
        error:
          error instanceof Error
            ? error.message
            : "Could not read object metadata",
      });
      return null;
    }
  });
  const plan = planImport({
    files: files.filter((file) => file !== null),
    scanPrefixes: args.scanPrefixes,
    hidePrefix: args.hidePrefix,
    existingByKey,
    selectionItems: args.selectionItems,
  });
  if (failedMeta.length > 0) {
    plan.stats.listed = listed.length;
    plan.stats.failed += failedMeta.length;
    plan.stats.failedItems = [
      ...failedMeta.map((failed) => ({
        key: failed.key,
        error: failed.error,
      })),
      ...plan.stats.failedItems,
    ].slice(0, IMPORT_SUMMARY_ITEM_CAP);
  }
  return plan;
}
/** Resolve the destination dataroom before the copy phase so failures surface early. */
export async function resolveDestinationRoom(args: {
  organizationId: string;
  actorUserId: string;
  auditUser: AuditUser;
  roomActor: NonNullable<RoomActor>;
  destination: ImportDestination;
}): Promise<string | null> {
  if (args.destination.mode === "one_room") {
    const name = await uniqueRoomName(
      args.organizationId,
      args.destination.roomName?.trim() || "Imported dataroom",
    );
    const created = await createDataroomCore({
      organizationId: args.organizationId,
      ownerId: args.actorUserId,
      name,
    });
    if (!created.ok) throw new Error("Could not create the dataroom");
    auditRoomCreated({
      organizationId: args.organizationId,
      dataRoomId: created.data.dataRoom.id,
      user: args.auditUser,
      dataroom: { id: created.data.dataRoom.id, name },
    });
    return created.data.dataRoom.id;
  }
  if (args.destination.mode === "existing_room") {
    const roomId = args.destination.existingRoomId;
    const room = roomId
      ? await db.query.dataRoom.findFirst({
          columns: { id: true },
          where: {
            id: roomId,
            organizationId: args.organizationId,
            isArchived: false,
          },
        })
      : undefined;
    if (!room || !(await roomVisibleToActor(room.id, args.roomActor))) {
      throw new Error("That dataroom was not found");
    }
    return room.id;
  }
  return null;
}

async function countMissingPlacements(args: {
  organizationId: string;
  items: readonly Pick<PlannedCopy, "documentId">[];
  dataRoomId: string | null;
}): Promise<number> {
  const documentIds = Array.from(
    new Set(
      args.items
        .map((item) => item.documentId)
        .filter((id): id is string => Boolean(id)),
    ),
  );
  if (documentIds.length === 0) return args.items.length;
  const placed = args.dataRoomId
    ? new Set(
        (
          await db.query.node.findMany({
            columns: { documentId: true },
            where: {
              RAW: (t) =>
                andAll(
                  eq(t.organizationId, args.organizationId),
                  eq(t.dataRoomId, args.dataRoomId ?? ""),
                  eq(t.spaceType, "DATAROOM"),
                  eq(t.nodeType, "DOCUMENT"),
                  eq(t.status, "active"),
                  inArray(t.documentId, documentIds),
                ),
            },
          })
        )
          .map((row) => row.documentId)
          .filter((id): id is string => Boolean(id)),
      )
    : await libraryPlacedDocIds(db, documentIds, {
        organizationId: args.organizationId,
      });
  let missing = 0;
  for (const planned of args.items) {
    if (!planned.documentId || !placed.has(planned.documentId)) missing += 1;
  }
  return missing;
}

/** New rooms are checked from zero; existing pools by missing placements. */
export async function importCapacityError(args: {
  organizationId: string;
  mode: ImportDestination["mode"];
  planKey: Awaited<ReturnType<typeof getOrgPlanKey>>;
  documentScope: DocumentLimitScope;
  documentCap: number | null;
  items: readonly PlannedCopy[];
  existingRoomId: string | null;
  manyRoomLabels: Map<string, string>;
}): Promise<string | null> {
  if (args.planKey == null) {
    return documentPlanRequiredMessage("import files");
  }

  if (
    (args.mode === "one_room" ||
      args.mode === "many_rooms" ||
      args.mode === "existing_room") &&
    args.documentScope !== "dataroom"
  ) {
    return "Datarooms require a Business plan or higher.";
  }
  if (args.documentCap == null) return null;

  if (args.mode === "one_room") {
    if (args.items.length <= args.documentCap) return null;
    return `This import needs ${args.items.length} document slots, but a dataroom holds ${args.documentCap}. Upgrade to import more.`;
  }

  if (args.mode === "many_rooms") {
    const counts = countDocumentsByPrefix(
      args.items,
      Array.from(args.manyRoomLabels.keys()),
    );
    for (const [prefix, count] of counts) {
      if (count <= args.documentCap) continue;
      const label =
        args.manyRoomLabels.get(prefix) ?? folderNameFromPrefix(prefix);
      return `The folder “${label}” has ${count} files, but this plan allows ${args.documentCap} documents per dataroom. Upgrade to import more.`;
    }
    return null;
  }

  const dataRoomId = args.mode === "existing_room" ? args.existingRoomId : null;
  const scope: DocumentLimitScope = dataRoomId ? "dataroom" : "library";
  if (scope !== args.documentScope) return null;
  const [remaining, missing] = await Promise.all([
    remainingDocumentSlots({
      organizationId: args.organizationId,
      placements: { dataRoomId, libraryVisible: !dataRoomId },
    }),
    countMissingPlacements({
      organizationId: args.organizationId,
      items: args.items,
      dataRoomId,
    }),
  ]);
  if (missing <= remaining) return null;
  return `${documentLimitMessage(args.documentCap, scope, "import more")} This import needs ${missing} new placements, but only ${remaining} remain.`;
}
