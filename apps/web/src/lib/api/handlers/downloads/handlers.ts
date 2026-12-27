import { db, eq, inArray, type MemberRole } from "@hvelv/db";

import { contentScopeForRole } from "@/features/auth/shared/roles";
import { recordDownloadAudit } from "@/features/viewer/server/downloads/notify/downloadAudit";
import {
  accessDecisionError,
  assertManifestAccessible,
  canAccessDownload,
  hasDownloadPermission,
  loadDownloadManifest,
  loadDownloadRow,
  loadDownloadWatermark,
  toDownloadJson,
  type DownloadJsonRow,
  type DownloadRow,
} from "@/features/viewer/server/downloads/request/canAccessDownload";
import { requestDownload } from "@/features/viewer/server/downloads/request/requestDownload";
import { signArchiveDownload } from "@/features/viewer/server/downloads/request/signArchiveDownload";
import { teamRowDenial } from "@/features/viewer/server/downloads/request/teamRowAccess";
import { isDownloadScopeType } from "@/features/viewer/server/downloads/scope";
import { rebuildItemsFromManifest } from "@/features/viewer/server/downloads/zip/rebuildItems";
import {
  isRecreatableDownload,
  resolveExtendTarget,
} from "@/features/viewer/server/downloads/zip/ttl";
import { defined } from "@/lib/defined";

import "server-only";

import { NextRequest } from "next/server";
import { waitUntil } from "@vercel/functions";

import { BulkDownloadArchive } from "@hvelv/db/schema";

import { filterAccessibleDocuments } from "@/lib/api/documentOwnership";
import { ApiError } from "@/lib/api/errors";
import { bulkDeleteDownloadsBodySchema } from "@/lib/api/handlers/downloads/schema";
import { enforceRateLimit } from "@/lib/api/rateLimit";
import { roomVisibleToActor } from "@/lib/api/roomExclusion";
import type { RouteParams } from "@/lib/api/routeParams";
import { readJsonBody } from "@/lib/api/utils";
import { andAll } from "@/lib/db/sqlPredicates";
import { fromFields } from "@/lib/storage/storageTarget";
import type { BulkDownloadZipWatermark } from "@/lib/trigger/bulkDownloadZip.task";
import { needsMultipartAbort } from "@/lib/trigger/bulkDownloadZip/decisions";
import {
  abortMultipartUploadsForDownload,
  coerceWatermark,
} from "@/lib/trigger/bulkDownloadZip/helpers";
import { metadataToSource } from "@/lib/utils/misc/jsonMetadata";

export interface DownloadActorArgs {
  organizationId: string;
  userId: string;
  userEmail: string;
  role: MemberRole;
  organizationMetadata: string | null;
}

function memberActor(context: DownloadActorArgs) {
  return {
    userId: context.userId,
    scope: contentScopeForRole(context.role),
  };
}

function isPersonalSpace(request: NextRequest): boolean {
  return request.nextUrl.searchParams.get("space") === "personal";
}

/** Org jobs visible to the member: not VIEWER-type, not others' personal exports, not excluded rooms. */
async function loadTeamRow(
  context: DownloadActorArgs,
  id: string,
  opts?: { personalSpace?: boolean | undefined },
): Promise<DownloadRow> {
  const row = await loadDownloadRow(id, context.organizationId);
  const denial = teamRowDenial(
    row,
    {
      organizationId: context.organizationId,
      userId: context.userId,
      scope: contentScopeForRole(context.role),
      role: context.role,
    },
    {
      personalSpace: opts?.personalSpace,
      requirePermission: true,
      allowRoomlessPersonal: true,
    },
  );
  // Every hidden reason is the same 404: the row must not confirm it exists.
  if (denial) {
    throw new ApiError({ code: "not_found", message: "Download not found" });
  }
  const visible = defined(row);
  if (
    visible.dataroomId != null &&
    !(await roomVisibleToActor(visible.dataroomId, memberActor(context)))
  ) {
    throw new ApiError({ code: "not_found", message: "Download not found" });
  }
  return visible;
}

async function requireOwnedRow(
  context: DownloadActorArgs,
  id: string,
  opts?: { personalSpace?: boolean | undefined },
): Promise<DownloadRow> {
  const row = await loadTeamRow(context, id, opts);
  if (row.requestedBy !== context.userId) {
    throw new ApiError({
      code: "forbidden",
      message: "Only the owner can do this",
    });
  }
  return row;
}
/** Must stay in sync with the columns toDownloadJson renders. */
const downloadJsonReturning = {
  id: BulkDownloadArchive.id,
  organizationId: BulkDownloadArchive.organizationId,
  status: BulkDownloadArchive.status,
  requestedBy: BulkDownloadArchive.requestedBy,
  requesterType: BulkDownloadArchive.requesterType,
  dataroomId: BulkDownloadArchive.dataroomId,
  zipFileName: BulkDownloadArchive.zipFileName,
  fileCount: BulkDownloadArchive.fileCount,
  processedItems: BulkDownloadArchive.processedItems,
  totalItems: BulkDownloadArchive.totalItems,
  progressPct: BulkDownloadArchive.progressPct,
  artifactExpiresAt: BulkDownloadArchive.artifactExpiresAt,
  accessExpiresAt: BulkDownloadArchive.accessExpiresAt,
  createdAt: BulkDownloadArchive.createdAt,
  failureCode: BulkDownloadArchive.failureCode,
};
function ownerJson(row: DownloadJsonRow) {
  return { ...toDownloadJson(row), isOwner: true as const };
}
export async function getDownloadCore(
  request: NextRequest,
  context: DownloadActorArgs,
  params: RouteParams,
) {
  const userId = context.userId;
  const row = await loadTeamRow(context, String(params["id"] ?? ""), {
    personalSpace: isPersonalSpace(request),
  });
  return {
    download: { ...toDownloadJson(row), isOwner: row.requestedBy === userId },
  };
}
async function orgRateLimit(
  context: DownloadActorArgs,
  bucket: string,
  limit: number,
) {
  await enforceRateLimit({
    namespace: "internal",
    identifier: context.organizationId,
    bucket,
    limit,
    windowSeconds: 60,
  });
}

export async function downloadUrlCore(
  request: NextRequest,
  context: DownloadActorArgs,
  params: RouteParams,
) {
  await orgRateLimit(context, "downloads:url", 60);
  const userId = context.userId;
  const row = await loadTeamRow(context, String(params["id"] ?? ""), {
    personalSpace: isPersonalSpace(request),
  });
  const decision = await canAccessDownload({
    row,
    organizationId: context.organizationId,
  });
  if (!decision.ok) throw accessDecisionError(decision);
  const ready = decision.row;
  // Fetch-time recheck (parity with viewer path): documents must still be accessible with active
  // placements — a downgrade since queue time must not keep serving the pre-built ZIP.
  const manifest = await loadDownloadManifest(ready.id, context.organizationId);
  await assertManifestAccessible({
    manifest,
    organizationId: context.organizationId,
    // A contacts export is one generated file and has no manifest by design.
    requireManifest: ready.scopeType !== "CONTACTS_EXPORT",
    resolveAccessibleIds: (ids) => filterAccessibleDocuments(context, ids),
  });
  const { url } = await signArchiveDownload(ready);
  waitUntil(
    recordDownloadAudit({
      organizationId: ready.organizationId,
      dataroomId: ready.dataroomId,
      jobId: ready.id,
      action: "DOWNLOAD_DOWNLOADED",
      actor: {
        id: userId,
        name: context.userEmail,
        email: context.userEmail,
        type: "USER",
      },
      fileCount: ready.fileCount ?? undefined,
      exportTitle: ready.exportTitle ?? ready.zipFileName,
      scopeType: ready.scopeType,
      linkId: ready.linkId,
      viewId: ready.viewId,
      req: request,
    }),
  );
  return { url, fileName: ready.zipFileName };
}
export async function cancelDownloadCore(
  request: NextRequest,
  context: DownloadActorArgs,
  params: RouteParams,
) {
  await orgRateLimit(context, "downloads:cancel", 30);
  const id = String(params["id"] ?? "");
  const row = await requireOwnedRow(context, id, {
    personalSpace: isPersonalSpace(request),
  });
  if (row.status === "COMPLETED") {
    throw new ApiError({
      code: "bad_request",
      message: "Completed downloads cannot be cancelled - revoke instead",
    });
  }
  // CANCELLING is NOT terminal: it is on its way to CANCELLED and must be
  // finishable, or legacy rows linger until the sweep.
  if (["CANCELLED", "EXPIRED", "REVOKED", "FAILED"].includes(row.status)) {
    return { download: ownerJson(row) };
  }
  // Terminal immediately for every status: the worker polls cancelRequestedAt
  // and discards its build if it finishes. CANCELLING was a dead-end nothing
  // ever moved to CANCELLED, stranding rows (and viewer slots) for days.
  const next = "CANCELLED";
  const [updated] = await db
    .update(BulkDownloadArchive)
    .set({
      status: next,
      cancelRequestedAt: new Date(),
      updatedAt: new Date(),
    })
    .where(
      andAll(
        eq(BulkDownloadArchive.id, id),
        eq(BulkDownloadArchive.organizationId, row.organizationId),
        // Expected-status predicate: completing between load and update
        // must not be overwritten to CANCELLED.
        eq(BulkDownloadArchive.status, row.status),
      ),
    )
    .returning(downloadJsonReturning);
  if (!updated) {
    throw new ApiError({
      code: "bad_request",
      message: "This download changed state. Refresh and retry.",
    });
  }
  if (needsMultipartAbort(row.status)) {
    // The worker only aborts on a handled error; a killed one leaks its
    // multipart upload, and the sweep sees this row as CANCELLED. Abort here
    // (the stale sweep is the backstop).
    waitUntil(abortMultipartUploadsForDownload(row).catch(() => undefined));
  }
  // The worker may audit the same CANCELLED action; the stable event id dedupes.
  await recordDownloadAudit({
    organizationId: row.organizationId,
    dataroomId: row.dataroomId,
    jobId: id,
    action: "DOWNLOAD_CANCELLED",
    actor: {
      id: context.userId,
      name: context.userEmail,
      email: context.userEmail,
      type: "USER",
    },
    exportTitle: row.exportTitle ?? row.zipFileName,
    scopeType: row.scopeType,
    linkId: row.linkId,
    viewId: row.viewId,
    req: request,
  });
  return {
    download: ownerJson(updated),
  };
}
export async function extendDownloadCore(
  request: NextRequest,
  context: DownloadActorArgs,
  params: RouteParams,
) {
  await orgRateLimit(context, "downloads:extend", 30);
  const id = String(params["id"] ?? "");
  const row = await requireOwnedRow(context, id, {
    personalSpace: isPersonalSpace(request),
  });
  if (row.status !== "COMPLETED") {
    throw new ApiError({
      code: "bad_request",
      message: "Only completed downloads can be extended",
    });
  }
  const now = new Date();
  const currentExpiry =
    row.artifactExpiresAt ?? row.accessExpiresAt ?? row.createdAt;
  if (now >= currentExpiry) {
    throw new ApiError({
      code: "unprocessable_entity",
      message: "Expired downloads cannot be extended - recreate instead",
    });
  }
  const next = resolveExtendTarget({
    currentExpiry,
    createdAt: row.createdAt,
  });
  if (next.getTime() <= now.getTime()) {
    throw new ApiError({
      code: "unprocessable_entity",
      message: "This download reached its maximum lifetime - recreate instead",
    });
  }
  const [updated] = await db
    .update(BulkDownloadArchive)
    .set({
      artifactExpiresAt: next,
      accessExpiresAt: next,
      updatedAt: new Date(),
    })
    .where(
      andAll(
        eq(BulkDownloadArchive.id, id),
        eq(BulkDownloadArchive.organizationId, row.organizationId),
        eq(BulkDownloadArchive.status, "COMPLETED"),
      ),
    )
    .returning(downloadJsonReturning);
  if (!updated) {
    throw new ApiError({
      code: "bad_request",
      message: "This download changed state. Refresh and retry.",
    });
  }
  await recordDownloadAudit({
    organizationId: row.organizationId,
    dataroomId: row.dataroomId,
    jobId: id,
    action: "DOWNLOAD_EXTENDED",
    actor: {
      id: context.userId,
      name: context.userEmail,
      email: context.userEmail,
      type: "USER",
    },
    exportTitle: row.exportTitle ?? row.zipFileName,
    scopeType: row.scopeType,
    linkId: row.linkId,
    viewId: row.viewId,
    detail: { expiresAt: next.toISOString() },
    // One event per reached expiry: a later extend is a new event, a retry
    // of the same one still dedupes.
    eventId: `dlzip_${id}_extended_${next.getTime()}`,
    req: request,
  });
  return {
    download: ownerJson(updated),
  };
}
export async function revokeDownloadCore(
  request: NextRequest,
  context: DownloadActorArgs,
  params: RouteParams,
) {
  await orgRateLimit(context, "downloads:revoke", 30);
  const id = String(params["id"] ?? "");
  const row = await requireOwnedRow(context, id, {
    personalSpace: isPersonalSpace(request),
  });
  if (["EXPIRED", "REVOKED"].includes(row.status)) {
    return { download: ownerJson(row) };
  }
  const [updated] = await db
    .update(BulkDownloadArchive)
    .set({
      status: "REVOKED",
      revokedAt: new Date(),
      ...(row.status === "RUNNING" || row.status === "QUEUED"
        ? { cancelRequestedAt: new Date() }
        : {}),
      updatedAt: new Date(),
    })
    .where(
      andAll(
        eq(BulkDownloadArchive.id, id),
        eq(BulkDownloadArchive.organizationId, row.organizationId),
        eq(BulkDownloadArchive.status, row.status),
      ),
    )
    .returning(downloadJsonReturning);
  if (!updated) {
    throw new ApiError({
      code: "bad_request",
      message: "This download changed state. Refresh and retry.",
    });
  }
  if (needsMultipartAbort(row.status)) {
    // Same as cancel: a revoked live build may still hold a multipart upload.
    waitUntil(abortMultipartUploadsForDownload(row).catch(() => undefined));
  }
  await recordDownloadAudit({
    organizationId: row.organizationId,
    dataroomId: row.dataroomId,
    jobId: id,
    action: "DOWNLOAD_REVOKED",
    actor: {
      id: context.userId,
      name: context.userEmail,
      email: context.userEmail,
      type: "USER",
    },
    exportTitle: row.exportTitle ?? row.zipFileName,
    scopeType: row.scopeType,
    linkId: row.linkId,
    viewId: row.viewId,
    req: request,
  });
  return {
    download: ownerJson(updated),
  };
}
export async function retryDownloadCore(
  request: NextRequest,
  context: DownloadActorArgs,
  params: RouteParams,
) {
  await orgRateLimit(context, "downloads:retry", 10);
  const userId = context.userId;
  const id = String(params["id"] ?? "");
  const row = await requireOwnedRow(context, id, {
    personalSpace: isPersonalSpace(request),
  });
  if (row.requesterType === "VIEWER") {
    throw new ApiError({ code: "not_found", message: "Download not found" });
  }
  // Recreating a live export would queue a duplicate build and a second email.
  if (
    !isRecreatableDownload({
      status: row.status,
      artifactExpiresAt: row.artifactExpiresAt,
      accessExpiresAt: row.accessExpiresAt,
    })
  ) {
    throw new ApiError({
      code: "bad_request",
      message: "Only failed or expired exports can be recreated",
    });
  }
  const manifest = await loadDownloadManifest(id, context.organizationId);
  const { isScopeAlive } =
    await import("@/features/viewer/server/downloads/request/canAccessDownload");
  if (!(await isScopeAlive(row))) {
    throw new ApiError({
      code: "unprocessable_entity",
      message: "Source files are no longer available",
    });
  }
  if (!manifest?.items.length) {
    throw new ApiError({
      code: "unprocessable_entity",
      message: "This download cannot be recreated - request a new export",
    });
  }
  const items = await rebuildItemsFromManifest(
    manifest,
    context.organizationId,
  );
  if (items.length === 0) {
    throw new ApiError({
      code: "unprocessable_entity",
      message: "Source files are no longer available",
    });
  }
  const rawWm = await loadDownloadWatermark(id, context.organizationId);
  const watermark: BulkDownloadZipWatermark = coerceWatermark(rawWm);
  const orgMetadataSource = metadataToSource(context.organizationMetadata);
  // Never invent a scope id: a folder job recreated under a room id can
  // never be fetched again (scopeStatus reports it gone).
  const scopeId = row.scopeId ?? row.dataroomId;
  if (!scopeId) {
    throw new ApiError({
      code: "unprocessable_entity",
      message: "This download cannot be recreated - request a new export",
    });
  }
  const { jobId } = await requestDownload({
    organizationId: context.organizationId,
    requesterType: "USER",
    requestedBy: userId,
    requesterName: context.userEmail,
    scopeType: isDownloadScopeType(row.scopeType) ? row.scopeType : "DATAROOM",
    scopeId,
    dataroomId: row.dataroomId,
    exportTitle: row.exportTitle ?? row.zipFileName ?? "Recreated export",
    zipFileName: (row.zipFileName ?? `export-${id.slice(0, 8)}`).replace(
      /\.zip$/i,
      "",
    ),
    manifest,
    items,
    watermark,
    // Carry the original request's delivery choice; a retry must not
    // re-opt-out a user into email.
    emailTo: row.emailTo ?? context.userEmail,
    emailOptIn: row.emailOptIn !== false,
    documentIds: manifest.items.map((i) => i.documentId),
    orgMetadataSource,
    req: request,
  });
  const created = await loadDownloadRow(jobId, context.organizationId);
  return {
    download: created
      ? ownerJson(created)
      : { id: jobId, status: "QUEUED" as const, isOwner: true as const },
  };
}
export async function deleteDownloadCore(
  request: NextRequest,
  context: DownloadActorArgs,
  params: RouteParams,
) {
  await orgRateLimit(context, "downloads:delete", 30);
  const id = String(params["id"] ?? "");
  const row = await requireOwnedRow(context, id, {
    personalSpace: isPersonalSpace(request),
  });
  // An active job owns its object until the worker reaches a terminal state;
  // deleting the row underneath it only wastes the build and loses the handle.
  if (
    row.status === "QUEUED" ||
    row.status === "RUNNING" ||
    row.status === "CANCELLING"
  ) {
    throw new ApiError({
      code: "bad_request",
      message: "Cancel the download before deleting it",
    });
  }
  if (row.zipKey) {
    const { getOrgS3 } = await import("@/lib/storage/s3Client");
    const { DeleteObjectCommand } = await import("@aws-sdk/client-s3");
    const target = fromFields(row);
    const { client, config } = await getOrgS3(row.organizationId, row.zipKey, {
      target,
    });
    try {
      await client.send(
        new DeleteObjectCommand({ Bucket: config.bucket, Key: row.zipKey }),
      );
    } catch (error) {
      // Keep the row: it is the only handle that can retry the object delete.
      console.error("[downloads] object delete failed", { id, error });
      throw new ApiError({
        code: "internal_server_error",
        message: "Could not delete the export file. Please retry.",
      });
    }
  }
  await db
    .delete(BulkDownloadArchive)
    .where(
      andAll(
        eq(BulkDownloadArchive.id, id),
        eq(BulkDownloadArchive.organizationId, context.organizationId),
      ),
    );
  await recordDownloadAudit({
    organizationId: row.organizationId,
    dataroomId: row.dataroomId,
    jobId: id,
    action: "DOWNLOAD_CANCELLED",
    actor: {
      id: context.userId,
      name: context.userEmail,
      email: context.userEmail,
      type: "USER",
    },
    exportTitle: row.exportTitle ?? row.zipFileName,
    scopeType: row.scopeType,
    linkId: row.linkId,
    viewId: row.viewId,
    detail: { reason: "deleted" },
    // Distinct from an earlier cancel of the same job (stable id would dedupe).
    eventId: `dlzip_${id}_deleted_${Date.now()}`,
    req: request,
  });
  return { deletedId: id };
}
export async function bulkDeleteDownloadsCore(
  request: NextRequest,
  context: DownloadActorArgs,
  _params: RouteParams,
) {
  await orgRateLimit(context, "downloads:bulk-delete", 30);
  // Same schema as the published contract: strict fields, 1-50 ids.
  const { ids } = bulkDeleteDownloadsBodySchema.parse(
    await readJsonBody(request),
  );
  const rows = await db.query.BulkDownloadArchive.findMany({
    columns: {
      id: true,
      status: true,
      organizationId: true,
      requestedBy: true,
      zipKey: true,
      bucket: true,
      region: true,
      provider: true,
      endpoint: true,
      credentialId: true,
      keyPrefix: true,
      forcePathStyle: true,
      dataroomId: true,
      exportTitle: true,
      zipFileName: true,
      scopeType: true,
    },
    where: {
      RAW: (t) =>
        andAll(
          inArray(t.id, ids),
          eq(t.organizationId, context.organizationId),
          eq(t.requestedBy, context.userId),
        ),
    },
  });
  // `?space=personal` skips the route permission, so only the caller's own
  // personal artifacts count there. Otherwise one permission rule per
  // artifact type: a contacts export is not a generic library download.
  const owned = isPersonalSpace(request)
    ? rows.filter(
        (row) =>
          (row.scopeType ?? "").startsWith("PERSONAL") &&
          row.dataroomId === null,
      )
    : rows.filter((row) => hasDownloadPermission(context.role, row.scopeType));
  if (owned.length === 0)
    throw new ApiError({
      code: "not_found",
      message: "No owned downloads found",
    });
  // Same rule as single delete: an active job owns its object until terminal.
  if (
    owned.some(
      (row) =>
        row.status === "QUEUED" ||
        row.status === "RUNNING" ||
        row.status === "CANCELLING",
    )
  ) {
    throw new ApiError({
      code: "bad_request",
      message: "Cancel these downloads before deleting them",
    });
  }
  const { getOrgS3 } = await import("@/lib/storage/s3Client");
  const { DeleteObjectCommand } = await import("@aws-sdk/client-s3");
  const deleted: string[] = [];
  const failed: string[] = [];
  await Promise.all(
    owned.map(async (row) => {
      try {
        if (row.zipKey) {
          const target = fromFields(row);
          const { client, config } = await getOrgS3(
            row.organizationId,
            row.zipKey,
            { target },
          );
          await client.send(
            new DeleteObjectCommand({
              Bucket: config.bucket,
              Key: row.zipKey,
            }),
          );
        }
        // Row goes only with its object: never a row pointing at a deleted
        // object, never an object whose row was dropped.
        await db
          .delete(BulkDownloadArchive)
          .where(
            andAll(
              eq(BulkDownloadArchive.id, row.id),
              eq(BulkDownloadArchive.organizationId, context.organizationId),
            ),
          );
        deleted.push(row.id);
      } catch (error) {
        failed.push(row.id);
        console.error("[downloads] delete failed", { id: row.id, error });
      }
    }),
  );
  if (deleted.length === 0) {
    throw new ApiError({
      code: "internal_server_error",
      message: "Could not delete the selected exports. Please retry.",
    });
  }
  // One audit per deleted row would spam; single bulk event with ids in metadata.
  await recordDownloadAudit({
    organizationId: context.organizationId,
    dataroomId: owned[0]?.dataroomId ?? null,
    jobId: deleted[0] ?? defined(ids[0]),
    action: "DOWNLOAD_CANCELLED",
    actor: {
      id: context.userId,
      name: context.userEmail,
      email: context.userEmail,
      type: "USER",
    },
    exportTitle: `${deleted.length} exports deleted`,
    detail: { reason: "bulk_deleted", count: deleted.length },
    eventId: `dlzip_bulk_deleted_${Date.now()}`,
    req: request,
  });
  return {
    deletedIds: deleted,
    ...(failed.length > 0 ? { failedIds: failed } : {}),
  };
}
