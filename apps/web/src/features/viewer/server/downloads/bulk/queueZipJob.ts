import "server-only";

import { tasks } from "@trigger.dev/sdk/v3";

import { and, db, eq, sql } from "@hvelv/db";
import type { BulkDownloadArchiveStatus } from "@hvelv/db/enums";
import { BulkDownloadArchive } from "@hvelv/db/schema";

import { recordDownloadAudit } from "@/features/viewer/server/downloads/notify/downloadAudit";
import {
  findDedupeSlot,
  releaseDedupeSlot,
} from "@/features/viewer/server/downloads/zip/dedupeSlot";
import type { DownloadManifest } from "@/features/viewer/server/downloads/zip/manifest";
import {
  decideDedupeSlot,
  isReusableJob,
} from "@/features/viewer/server/downloads/zip/reuse";
import { ApiError } from "@/lib/api/errors";
import { targetForPath, toFields } from "@/lib/storage/storageTarget";
import type {
  bulkDownloadZip,
  BulkDownloadZipWatermark,
} from "@/lib/trigger/bulkDownloadZip.task";
import { triggerRegionFromOrg } from "@/lib/trigger/utils/status";
import type { JsonObject } from "@/lib/types/jsonValue";

// The DB column type doesn't accept explicit undefined; project items exactly.
function toManifestJson(manifest: DownloadManifest | null | undefined): {
  items: {
    documentId: string;
    versionId: string;
    versionNumber?: number;
    sourceNodeId?: string | null;
    relativePath: string;
  }[];
  directories?: string[] | undefined;
} | null {
  if (!manifest) return null;
  return {
    items: manifest.items.map((item) => ({
      documentId: item.documentId,
      versionId: item.versionId,
      // Kept for download analytics; rebuild ignores it and re-reads the DB.
      ...(item.versionNumber !== undefined
        ? { versionNumber: item.versionNumber }
        : {}),
      ...(item.sourceNodeId !== undefined
        ? { sourceNodeId: item.sourceNodeId }
        : {}),
      relativePath: item.relativePath,
    })),
    ...(manifest.directories?.length
      ? { directories: manifest.directories }
      : {}),
  };
}

/** Insert QUEUED row → trigger with minimal payload; the worker rebuilds items
 * from the manifest. Trigger throw marks the row FAILED. */
export async function queueZipDownloadJob(opts: {
  organizationId: string;
  requesterType?: "USER" | "VIEWER" | undefined;
  requestedBy?: string | undefined;
  linkId?: string | null | undefined;
  viewId?: string | null | undefined;
  dataroomId?: string | null | undefined;
  scopeType?: string | null | undefined;
  scopeId?: string | null | undefined;
  exportTitle?: string | null | undefined;
  zipFileName: string;
  manifestJson?: DownloadManifest | null | undefined;
  manifestHash?: string | null | undefined;
  dedupeKey?: string | null | undefined;
  watermarkJson?: unknown;
  fileCount?: number | null | undefined;
  totalItems?: number | null | undefined;
  artifactExpiresAt?: Date | null | undefined;
  accessExpiresAt?: Date | null | undefined;
  emailTo?: string | null | undefined;
  emailOptIn?: boolean | undefined;
  watermark: BulkDownloadZipWatermark;
  orgMetadataSource: Parameters<typeof triggerRegionFromOrg>[0];
}): Promise<{
  jobId: string;
  reused?: boolean;
  status: BulkDownloadArchiveStatus;
}> {
  const totalItems = opts.totalItems ?? opts.fileCount ?? null;
  const target = targetForPath({
    organizationId: opts.organizationId,
    organizationMetadata: opts.orgMetadataSource as
      string | JsonObject | null | undefined,
  });
  const targetWhere = sql`${BulkDownloadArchive.dedupeKey} is not null and ${BulkDownloadArchive.status} in ('QUEUED', 'RUNNING', 'CANCELLING', 'COMPLETED')`;
  const insertJob = () =>
    db
      .insert(BulkDownloadArchive)
      .values({
        organizationId: opts.organizationId,
        status: "QUEUED",
        requesterType: opts.requesterType ?? "USER",
        requestedBy: opts.requestedBy,
        linkId: opts.linkId ?? null,
        viewId: opts.viewId ?? null,
        dataroomId: opts.dataroomId ?? null,
        scopeType: opts.scopeType ?? null,
        scopeId: opts.scopeId ?? null,
        exportTitle: opts.exportTitle ?? null,
        zipFileName: opts.zipFileName,
        ...toFields(target),
        manifestJson: toManifestJson(opts.manifestJson),
        manifestHash: opts.manifestHash ?? null,
        dedupeKey: opts.dedupeKey ?? null,
        watermarkJson: opts.watermarkJson ?? opts.watermark,
        fileCount: opts.fileCount ?? null,
        totalItems,
        processedItems: 0,
        progressPct: 0,
        artifactExpiresAt: opts.artifactExpiresAt ?? null,
        accessExpiresAt: opts.accessExpiresAt ?? null,
        emailTo: opts.emailTo ?? null,
        emailOptIn: opts.emailOptIn ?? true,
        downloadCount: 0,
      })
      .onConflictDoNothing({
        target: [
          BulkDownloadArchive.organizationId,
          BulkDownloadArchive.dedupeKey,
        ],
        where: targetWhere,
      })
      .returning({ id: BulkDownloadArchive.id });

  let [job] = await insertJob();

  if (!job && opts.dedupeKey) {
    const dedupeKey = opts.dedupeKey;
    const organizationId = opts.organizationId;
    // The unique index keeps expired/stale rows in the dedupe slot (it cannot
    // express time). Never hand such a row back as a fresh job: reuse a usable
    // owner, release a dead one, then retry once.
    for (let round = 0; !job && round < 2; round++) {
      const holder = await findDedupeSlot({ organizationId, dedupeKey });
      if (holder) {
        if (decideDedupeSlot(holder) === "reuse") {
          return { jobId: holder.id, reused: true, status: holder.status };
        }
        await releaseDedupeSlot(holder);
      }
      [job] = await insertJob();
    }
    if (!job) {
      const live = await findDedupeSlot({ organizationId, dedupeKey });
      // Never hand back a row that is no longer usable (legacy CANCELLING,
      // expired COMPLETED): the caller would report a dead job as queued.
      if (live && isReusableJob(live)) {
        return { jobId: live.id, reused: true, status: live.status };
      }
    }
  }

  if (!job) {
    throw new ApiError({
      code: "internal_server_error",
      message: "Failed to create bulk download job",
    });
  }

  try {
    const region = triggerRegionFromOrg(opts.orgMetadataSource);
    await tasks.trigger<typeof bulkDownloadZip>(
      "bulk-download-zip",
      {
        jobId: job.id,
        organizationId: opts.organizationId,
      },
      {
        idempotencyKey: `bulk-download:${job.id}`,
        tags: [`bulk-download:${job.id}`],
        region,
      },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await db
      .update(BulkDownloadArchive)
      .set({
        status: "FAILED",
        failureCode: "TRIGGER_FAILED",
        errorMessage: message.slice(0, 500),
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(BulkDownloadArchive.id, job.id),
          eq(BulkDownloadArchive.status, "QUEUED"),
        ),
      )
      .catch(() => undefined);
    await recordDownloadAudit({
      organizationId: opts.organizationId,
      dataroomId: opts.dataroomId ?? null,
      jobId: job.id,
      action: "DOWNLOAD_FAILED",
      actor: { id: "system", type: "SYSTEM" },
      fileCount: totalItems ?? 0,
      exportTitle: opts.exportTitle ?? null,
      scopeType: opts.scopeType ?? null,
      linkId: opts.linkId ?? null,
      viewId: opts.viewId ?? null,
      detail: { failureCode: "TRIGGER_FAILED" },
    });
    if (err instanceof ApiError) throw err;
    console.error(`[downloads] Failed to queue job ${job.id}:`, err);
    throw new ApiError({
      code: "internal_server_error",
      message: "Failed to queue the download. Please try again.",
    });
  }

  return { jobId: job.id, status: "QUEUED" };
}
