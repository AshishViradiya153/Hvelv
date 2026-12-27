import { zipProgressPct } from "@/features/viewer/server/downloads/zip/zipProgress";

import "server-only";

import { Readable } from "node:stream";
import {
  AbortMultipartUploadCommand,
  ListMultipartUploadsCommand,
} from "@aws-sdk/client-s3";
import { logger } from "@trigger.dev/sdk/v3";

import { and, db, eq, isNull } from "@hvelv/db";
import { BulkDownloadArchive } from "@hvelv/db/schema";
import type { StorageTarget } from "@hvelv/object-storage";

import { getOrgS3 } from "@/lib/storage/s3Client";
import { buildOrgObjectKey } from "@/lib/storage/s3Key";
import { fromFields, type TargetFields } from "@/lib/storage/storageTarget";
import { updateStatus } from "@/lib/trigger/utils/status";
import type { JsonObject } from "@/lib/types/jsonValue";

// The pure watermark snapshot lives in ./decisions; re-exported so callers
// keep one import site for the ZIP job's helpers.
export { coerceWatermark } from "./decisions";
export type { BulkDownloadZipWatermark } from "./decisions";

export function asNodeReadable(body: unknown): Readable {
  if (body instanceof Readable) return body;
  if (body && typeof (body as { pipe?: unknown }).pipe === "function") {
    return body as Readable;
  }
  if (
    body &&
    typeof (body as { getReader?: unknown }).getReader === "function"
  ) {
    return Readable.fromWeb(
      body as import("stream/web").ReadableStream<Uint8Array>,
    );
  }
  throw new Error("Unsupported stream body");
}

export function exportKey(args: {
  organizationId: string;
  organizationMetadata: string | JsonObject | null | undefined;
  target: StorageTarget;
  jobId: string;
  zipFileName: string;
}): string {
  const withExt = args.zipFileName.toLowerCase().endsWith(".zip")
    ? args.zipFileName
    : `${args.zipFileName}.zip`;
  // Code points, never UTF-16 units: a split emoji makes an invalid S3 key.
  const fileName =
    [...withExt].length > 180
      ? `${[...withExt].slice(0, 176).join("")}.zip`
      : withExt;

  return buildOrgObjectKey({
    organizationId: args.organizationId,
    organizationMetadata: args.organizationMetadata,
    target: args.target,
    tail: `exports/bulk-download/${args.jobId}/${fileName}`,
  }).key;
}

type DownloadArchiveRow = {
  id: string;
  organizationId: string;
  zipFileName: string | null;
  zipKey: string | null;
} & TargetFields;

/** The archive key for a job: the recorded object key, or the deterministic
 *  key its build would have used (reproducible from the row alone). */
function downloadArchiveKey(row: DownloadArchiveRow): string {
  return (
    row.zipKey ??
    exportKey({
      organizationId: row.organizationId,
      organizationMetadata: null,
      target: fromFields(row),
      jobId: row.id,
      zipFileName: row.zipFileName ?? `export-${row.id.slice(0, 8)}.zip`,
    })
  );
}

/** Abort every in-flight multipart upload for a download's archive key
 *  (a killed worker leaves one; the SDK only aborts on a handled error). */
export async function abortMultipartUploadsForDownload(
  row: DownloadArchiveRow,
): Promise<void> {
  const key = downloadArchiveKey(row);
  const { client, config } = await getOrgS3(row.organizationId, key, {
    target: fromFields(row),
  });
  const listed = await client.send(
    new ListMultipartUploadsCommand({ Bucket: config.bucket, Prefix: key }),
  );
  const stale = (listed.Uploads ?? []).filter(
    (upload) => upload.Key === key && upload.UploadId,
  );
  await Promise.allSettled(
    stale.map((upload) =>
      client.send(
        new AbortMultipartUploadCommand({
          Bucket: config.bucket,
          Key: key,
          UploadId: upload.UploadId,
        }),
      ),
    ),
  );
}

export async function writeProgress(args: {
  jobId: string;
  processed: number;
  total: number;
}) {
  const pct = zipProgressPct(args.processed, args.total);
  updateStatus({
    progress: pct,
    text: `Preparing ${args.processed}/${args.total}`,
  });
  await db
    .update(BulkDownloadArchive)
    .set({
      processedItems: args.processed,
      totalItems: args.total,
      progressPct: pct,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(BulkDownloadArchive.id, args.jobId),
        eq(BulkDownloadArchive.status, "RUNNING"),
      ),
    )
    // The write is also the worker's heartbeat (the lease reads updatedAt).
    // A failed write must not kill an otherwise healthy build, but it must be
    // visible: a silently stalled heartbeat is how a live job looks dead.
    .catch((error: unknown) => {
      logger.warn("[bulk-download-zip] progress write failed", {
        jobId: args.jobId,
        processed: args.processed,
        total: args.total,
        message: error instanceof Error ? error.message : String(error),
      });
    });
}

export async function sendTerminalExportEmail(args: {
  jobId: string;
  orgSlug: string;
  to: string;
  exportTitle: string | null;
  requesterType: string | null;
  linkId: string | null;
  ready: boolean;
  expiresAt?: Date | null;
}): Promise<void> {
  const { sendExportReadyEmail, sendExportFailedEmail, downloadsPageUrl } =
    await import("@/features/viewer/server/downloads/notify/downloadEmail");
  const downloadsUrl = downloadsPageUrl({
    requesterType: args.requesterType,
    orgSlug: args.orgSlug,
    linkId: args.linkId,
    jobId: args.jobId,
  });

  if (args.ready) {
    await sendExportReadyEmail({
      to: args.to,
      exportTitle: args.exportTitle ?? "Export",
      downloadsUrl,
      jobId: args.jobId,
      expiresAt: args.expiresAt,
    });
    await db
      .update(BulkDownloadArchive)
      .set({ readyNotifiedAt: new Date() })
      .where(
        and(
          eq(BulkDownloadArchive.id, args.jobId),
          eq(BulkDownloadArchive.status, "COMPLETED"),
          isNull(BulkDownloadArchive.readyNotifiedAt),
        ),
      );
    return;
  }

  await sendExportFailedEmail({
    to: args.to,
    exportTitle: args.exportTitle ?? "Export",
    downloadsUrl,
    jobId: args.jobId,
  });
  await db
    .update(BulkDownloadArchive)
    .set({ failureNotifiedAt: new Date() })
    .where(
      and(
        eq(BulkDownloadArchive.id, args.jobId),
        eq(BulkDownloadArchive.status, "FAILED"),
        isNull(BulkDownloadArchive.failureNotifiedAt),
      ),
    );
}
