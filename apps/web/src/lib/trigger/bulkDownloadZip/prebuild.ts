import { guardViewerLink } from "@/features/datarooms/server/rooms/archiveGate";
import { type DownloadManifest } from "@/features/viewer/server/downloads/zip/manifest";
import { rebuildItemsFromManifest } from "@/features/viewer/server/downloads/zip/rebuildItems";
import { groupAccessStillValid } from "@/features/viewer/server/view/auth/gate/authorizeDataroomGroup";

import "server-only";

import { logger } from "@trigger.dev/sdk/v3";

import { and, db, eq, inArray, isNull } from "@hvelv/db";
import { BulkDownloadArchive } from "@hvelv/db/schema";
import type { StorageTarget } from "@hvelv/object-storage";

import { andAll } from "@/lib/db/sqlPredicates";
import type { BulkZipFile } from "@/lib/storage/bulkZip";
import { fromFields } from "@/lib/storage/storageTarget";
import { updateStatus } from "@/lib/trigger/utils/status";
import { getWatermarkConfig } from "@/lib/utils/watermark/getWatermarkConfig";

import {
  coerceWatermark,
  expiredBeforeBuild,
  failureCodeForMessage,
  manifestForBuild,
  rebuiltItemsFailure,
  watermarkFailureForBuild,
  type BulkDownloadZipWatermark,
  type BulkZipFailureCode,
} from "./decisions";
import { sendTerminalExportEmail } from "./helpers";
import { auditBulkDownloadFailed } from "./shared";

/** Pre-build outcome: only `ready` continues to the ZIP build. */
type PrebuildOutcome =
  | {
      kind: "ready";
      preRow: BulkDownloadPreRow;
      target: StorageTarget;
      manifest: DownloadManifest;
      items: BulkZipFile[];
      watermark: BulkDownloadZipWatermark;
      zipFileName: string;
      exportTitle: string;
      emailTo: string | null;
      emailOptIn: boolean;
      queuedArtifactExpiry: Date | null;
      queuedAccessExpiry: Date | null;
      emitBulkNotice: (ready: boolean, title: string) => Promise<boolean>;
    }
  | { kind: "skipped" }
  | { kind: "cancelled" }
  | { kind: "failed" };

async function loadPreRow(jobId: string) {
  return db.query.BulkDownloadArchive.findFirst({
    columns: {
      cancelRequestedAt: true,
      artifactExpiresAt: true,
      accessExpiresAt: true,
      emailOptIn: true,
      emailTo: true,
      readyNotifiedAt: true,
      failureNotifiedAt: true,
      exportTitle: true,
      dataroomId: true,
      zipFileName: true,
      linkId: true,
      viewId: true,
      scopeType: true,
      requesterType: true,
      requestedBy: true,
      manifestJson: true,
      watermarkJson: true,
      fileCount: true,
      bucket: true,
      region: true,
      provider: true,
      endpoint: true,
      credentialId: true,
      keyPrefix: true,
      forcePathStyle: true,
    },
    where: { id: jobId },
  });
}

type BulkDownloadPreRow = NonNullable<Awaited<ReturnType<typeof loadPreRow>>>;

/** Idempotent in-app terminal notice for an export: the Notification row
 *  (unique per dedupe key) is the delivery marker, not the email columns.
 *  False only when delivery was not accepted, so the caller can retry. */
export async function emitTerminalBulkNotice(args: {
  organizationId: string;
  jobId: string;
  ready: boolean;
  title: string;
  requesterType: string | null;
  requestedBy: string | null;
}): Promise<boolean> {
  const requesterId = args.requesterType === "USER" ? args.requestedBy : null;
  // Viewers have no in-app inbox: nothing to deliver.
  if (!requesterId) return true;
  const { bulkNoticeDelivered, emit, notifyBulkFailed, notifyBulkReady } =
    await import("@/features/notifications/server/emitters");
  if (
    await bulkNoticeDelivered({
      organizationId: args.organizationId,
      userId: requesterId,
      jobId: args.jobId,
      ready: args.ready,
    })
  ) {
    return true;
  }
  const delivered = await emit(args.ready ? "bulk:ready" : "bulk:failed", () =>
    args.ready
      ? notifyBulkReady(
          args.organizationId,
          requesterId,
          args.jobId,
          args.title,
        )
      : notifyBulkFailed(
          args.organizationId,
          requesterId,
          args.jobId,
          args.title,
        ),
  );
  if (!delivered) {
    logger.warn("[bulk-download-zip] in-app export notice not delivered", {
      jobId: args.jobId,
      ready: args.ready,
    });
  }
  return delivered;
}

/** Everything that must still hold between claim and build (cancel, source
 * liveness, manifest); terminal failures are written here, never thrown. */
export async function prepareBulkZipBuild(args: {
  jobId: string;
  organizationId: string;
  orgSlug: string;
}): Promise<PrebuildOutcome> {
  const { jobId, organizationId, orgSlug } = args;

  const preRow = await loadPreRow(jobId);
  if (!preRow) {
    throw new Error(`Job not found after claim: ${jobId}`);
  }
  const target = fromFields(preRow);
  const zipFileName = preRow.zipFileName ?? `export-${jobId.slice(0, 8)}.zip`;
  const manifest = manifestForBuild(preRow.manifestJson);

  if (preRow.cancelRequestedAt) {
    const flipped = await db
      .update(BulkDownloadArchive)
      .set({ status: "CANCELLED", updatedAt: new Date() })
      .where(
        and(
          eq(BulkDownloadArchive.id, jobId),
          eq(BulkDownloadArchive.status, "RUNNING"),
        ),
      )
      .returning({ id: BulkDownloadArchive.id });
    if (flipped.length === 0) return { kind: "skipped" };
    try {
      const { recordDownloadAudit } =
        await import("@/features/viewer/server/downloads/notify/downloadAudit");
      await recordDownloadAudit({
        organizationId,
        dataroomId: preRow.dataroomId ?? null,
        jobId,
        action: "DOWNLOAD_CANCELLED",
        actor: { id: "system", type: "SYSTEM" },
        exportTitle: preRow.exportTitle ?? null,
        scopeType: preRow.scopeType,
        linkId: preRow.linkId,
        viewId: preRow.viewId,
      });
    } catch (auditError) {
      logger.error("[bulk-zip] audit write failed", { error: auditError });
    }
    return { kind: "cancelled" };
  }

  // In-app terminal notices mirror each other (email opt-in independent).
  const emitBulkNotice = (ready: boolean, title: string) =>
    emitTerminalBulkNotice({
      organizationId,
      jobId,
      ready,
      title,
      requesterType: preRow.requesterType,
      requestedBy: preRow.requestedBy,
    });
  const markJobFailed = async (
    message: string,
    explicitFailureCode?: BulkZipFailureCode,
  ): Promise<PrebuildOutcome> => {
    const failureCode = explicitFailureCode ?? failureCodeForMessage(message);
    const marked = await db
      .update(BulkDownloadArchive)
      .set({
        status: "FAILED",
        failureCode,
        errorMessage: message.slice(0, 500),
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(BulkDownloadArchive.id, jobId),
          eq(BulkDownloadArchive.status, "RUNNING"),
        ),
      )
      .returning({ id: BulkDownloadArchive.id });
    // Revoked/expired meanwhile: nothing to report as an export failure.
    if (marked.length === 0) return { kind: "failed" };
    await auditBulkDownloadFailed({
      organizationId,
      jobId,
      dataroomId: preRow.dataroomId,
      exportTitle: zipFileName,
      scopeType: preRow.scopeType,
      linkId: preRow.linkId,
      viewId: preRow.viewId,
      failureCode,
    });
    // The title the user recognizes, not the technical file name. Guarded: a
    // notice failure must never replace the export failure we are reporting.
    try {
      await emitBulkNotice(false, preRow.exportTitle ?? zipFileName);
    } catch (noticeError) {
      logger.warn("[bulk-download-zip] failure notice threw", {
        jobId,
        error: noticeError,
      });
    }
    if (
      preRow.emailTo &&
      preRow.emailOptIn !== false &&
      !preRow.failureNotifiedAt
    ) {
      try {
        await sendTerminalExportEmail({
          jobId,
          orgSlug,
          to: preRow.emailTo,
          exportTitle: zipFileName,
          requesterType: preRow.requesterType,
          linkId: preRow.linkId,
          ready: false,
        });
      } catch {
        /* failure email best-effort */
      }
    }
    return { kind: "failed" };
  };

  // A build past the link/artifact expiry can only produce an unusable ZIP
  // and a misleading "ready" email.
  const expired = expiredBeforeBuild({
    artifactExpiresAt: preRow.artifactExpiresAt,
    accessExpiresAt: preRow.accessExpiresAt,
    now: Date.now(),
  });
  if (expired) return markJobFailed(expired.message, expired.failureCode);

  let watermark: BulkDownloadZipWatermark;
  try {
    watermark = coerceWatermark(preRow.watermarkJson);
  } catch {
    // Enabled-but-unreadable must fail closed, never ship a clean ZIP.
    return markJobFailed(
      "Watermark settings could not be read",
      "WATERMARK_FAILED",
    );
  }

  if (!manifest) {
    return markJobFailed("Export manifest missing", "MISSING_MANIFEST");
  }

  const documentIds = [
    ...new Set(manifest.items.map((item) => item.documentId).filter(Boolean)),
  ];
  const manifestDocuments = await db.query.document.findMany({
    columns: { id: true },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.organizationId, organizationId),
          eq(t.status, "active"),
          isNull(t.deletedAt),
          inArray(t.id, documentIds),
        ),
    },
  });
  if (manifestDocuments.length !== documentIds.length) {
    return await markJobFailed("Export source document is no longer available");
  }
  // Placements must still be active at build time: a document removed from
  // the folder/room after queueing must not be baked into the ZIP.
  const sourceNodeIds = [
    ...new Set(
      manifest.items
        .map((item) => item.sourceNodeId)
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  if (sourceNodeIds.length > 0) {
    const activePlacements = await db.query.node.findMany({
      columns: { id: true },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.organizationId, organizationId),
            eq(t.status, "active"),
            // Placement must still belong to the job's room scope.
            ...(preRow.dataroomId ? [eq(t.dataRoomId, preRow.dataroomId)] : []),
            inArray(t.id, sourceNodeIds),
          ),
      },
    });
    if (activePlacements.length !== sourceNodeIds.length) {
      return await markJobFailed(
        "Export source document is no longer available",
      );
    }
  }
  if (preRow.scopeType === "PERSONAL_FOLDER" && preRow.requestedBy) {
    const placements = await db.query.node.findMany({
      columns: { documentId: true },
      where: {
        RAW: (t) =>
          andAll(
            eq(t.organizationId, organizationId),
            eq(t.spaceType, "PERSONAL"),
            eq(t.ownerId, preRow.requestedBy ?? ""),
            eq(t.nodeType, "DOCUMENT"),
            eq(t.status, "active"),
            inArray(t.documentId, documentIds),
          ),
      },
    });
    const accessibleIds = new Set(
      placements
        .map((placement) => placement.documentId)
        .filter((id): id is string => Boolean(id)),
    );
    if (documentIds.some((documentId) => !accessibleIds.has(documentId))) {
      return await markJobFailed(
        "Export source document is no longer available",
      );
    }
  }
  if (preRow.requesterType === "VIEWER" && preRow.linkId) {
    // Build-time provenance recheck (revoked/archived/expired links must
    // not bake). Global allowDownload stays unchecked: per-node grants
    // legitimately override it (see effectivePerm precedence).
    const link = await db.query.Link.findFirst({
      columns: {
        id: true,
        isActive: true,
        isArchived: true,
        expiresAt: true,
        domainId: true,
        dataRoomId: true,
        audienceType: true,
        groupId: true,
        enableWatermark: true,
        watermarkConfigJson: true,
      },
      where: { id: preRow.linkId, organizationId },
      with: {
        Domain: { columns: { archived: true, verified: true } },
        dataRoom: { columns: { isArchived: true } },
        watermarkConfig: { columns: { watermarkConfig: true } },
      },
    });
    if (!link) {
      return await markJobFailed("Export source link is no longer available");
    }
    try {
      guardViewerLink({
        ...link,
        domain: link.Domain,
        dataRoom: link.dataRoom,
      });
    } catch {
      return await markJobFailed("Export source link is no longer available");
    }
    // The watermark policy is snapshotted at queue time but stays editable:
    // recheck before baking under a policy that may have changed (the fetch
    // path refuses a mismatched archive too; failing here saves the build).
    const currentWatermark = link.enableWatermark
      ? getWatermarkConfig(link)
      : null;
    const watermarkFailure = watermarkFailureForBuild({
      enabled: link.enableWatermark === true,
      current: currentWatermark,
      stored: watermark,
    });
    if (watermarkFailure) {
      return await markJobFailed(
        watermarkFailure.message,
        watermarkFailure.failureCode,
      );
    }
    let jobViewerId: string | null = preRow.requestedBy ?? null;
    if (preRow.viewId) {
      const view = await db.query.View.findFirst({
        columns: { id: true, viewerId: true },
        where: { id: preRow.viewId, linkId: preRow.linkId },
      });
      if (!view) {
        return await markJobFailed("Export source view is no longer available");
      }
      jobViewerId = view.viewerId ?? jobViewerId;
    }
    // GROUP membership is live state: a member removed between queue and
    // build must not get a ZIP (fetch rechecks too, but a build for revoked
    // viewers wastes storage and misleads by email).
    if (
      !(await groupAccessStillValid({
        audienceType: link.audienceType,
        groupId: link.groupId,
        viewerId: jobViewerId,
        organizationId,
      }))
    ) {
      return await markJobFailed("Export source viewer no longer has access");
    }
  }

  const items = await rebuildItemsFromManifest(manifest, organizationId);
  const itemsFailure = rebuiltItemsFailure({
    available: items.length,
    expected: manifest.items.length,
  });
  if (itemsFailure) {
    return markJobFailed(itemsFailure.message, itemsFailure.failureCode);
  }

  const queuedArtifactExpiry = preRow.artifactExpiresAt ?? null;
  const queuedAccessExpiry = preRow.accessExpiresAt ?? null;
  const emailOptIn = preRow.emailOptIn !== false;
  const emailTo = preRow.emailTo ?? null;
  const exportTitle = preRow.exportTitle ?? zipFileName;

  await db
    .update(BulkDownloadArchive)
    .set({
      totalItems: items.length,
      fileCount: items.length,
      processedItems: 0,
      progressPct: 0,
      updatedAt: new Date(),
    })
    .where(eq(BulkDownloadArchive.id, jobId))
    .catch(() => undefined);

  updateStatus({ progress: 0, text: `Preparing 0/${items.length}` });

  return {
    kind: "ready",
    preRow,
    target,
    manifest,
    items,
    watermark,
    zipFileName,
    exportTitle,
    emailTo,
    emailOptIn,
    queuedArtifactExpiry,
    queuedAccessExpiry,
    emitBulkNotice,
  };
}
