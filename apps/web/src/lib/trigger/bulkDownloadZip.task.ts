import { settleRetryDedupeSlot } from "@/features/viewer/server/downloads/zip/dedupeSlot";
import { DOWNLOAD_TTL_MS } from "@/features/viewer/server/downloads/zip/expiry";
import { manifestDirectories } from "@/features/viewer/server/downloads/zip/manifest";
import { shouldReportZipProgress } from "@/features/viewer/server/downloads/zip/zipProgress";
import { emitWebhook } from "@/lib/webhooks/emit";

import "server-only";

import { PassThrough, Readable } from "node:stream";
import { Upload } from "@aws-sdk/lib-storage";
import { logger, task } from "@trigger.dev/sdk/v3";

import { and, db, eq, inArray, isNull, lt, or } from "@hvelv/db";
import { BulkDownloadArchive } from "@hvelv/db/schema";

import { mapWindowOrdered } from "@/lib/async/mapWithConcurrency";
import { isUniqueViolation } from "@/lib/db/pgDriverError";
import type { BulkZipFile } from "@/lib/storage/bulkZip";
import { discardResponseBody, fetchStorageUrl } from "@/lib/storage/safeFetch";
import { normalizeZipPath, planZipEntryNames } from "@/lib/storage/zipPath";
import { isFinalAttempt } from "@/lib/trigger/utils/attempts";
import { updateStatus } from "@/lib/trigger/utils/status";
import { metadataToSource } from "@/lib/utils/misc/jsonMetadata";
import {
  detectOoxmlKind,
  watermarkOoxmlBuffer,
} from "@/lib/utils/watermark/ooxmlWatermark";
import {
  createWatermarkData,
  type WatermarkViewerStamp,
} from "@/lib/utils/watermark/watermarkUtils";

import {
  classifyBulkZipFailure,
  isCancellationError,
} from "./bulkDownloadZip/decisions";
import {
  asNodeReadable,
  exportKey,
  sendTerminalExportEmail,
  writeProgress,
  type BulkDownloadZipWatermark,
} from "./bulkDownloadZip/helpers";
import {
  emitTerminalBulkNotice,
  prepareBulkZipBuild,
} from "./bulkDownloadZip/prebuild";
import { throwWatermarkFailure } from "./bulkDownloadZip/shared";
import {
  artifactStillServable,
  claimPolicy,
  completionOutcome,
  failureFollowUp,
  readyEmailDueAfterBuild,
  retryReadyEmailDecision,
  retrySeesCompletedJob,
  terminalMarkStatuses,
} from "./bulkDownloadZip/workerState";

export type { BulkDownloadZipWatermark };

const TASK_MAX_DURATION_SEC = 30 * 60;
/** Max RUNNING time without progress before retry takeover; longer than the task so live workers stay. */
const LEASE_TIMEOUT_MS = 35 * 60 * 1000;
const S3_DOWNLOAD_TIMEOUT_MS = 60 * 1000;
const S3_STREAM_TTFB_TIMEOUT_MS = 60 * 1000;

const ZIP_ITEM_BUILD_CONCURRENCY = 5;
const ZIP_DEFLATE_LEVEL = 6 as const;

export const bulkDownloadZip = task({
  id: "bulk-download-zip",
  maxDuration: TASK_MAX_DURATION_SEC,
  run: async (
    payload: {
      jobId: string;
      organizationId: string;
    },
    ctx,
  ) => {
    const [
      { ZipArchive },
      { ApiError },
      { fetchAnnotate },
      { downloadFileFromS3 },
      { getOrgS3, withSse },
      { getSignedDownloadUrl },
    ] = await Promise.all([
      import("archiver"),
      import("@/lib/api/errors"),
      import("@/lib/storage/annotate"),
      import("@/lib/storage/download"),
      import("@/lib/storage/s3Client"),
      import("@/lib/storage/signedUrl"),
    ]);

    const { jobId, organizationId } = payload;

    const organization = await db.query.Organization.findFirst({
      where: { id: organizationId },
      columns: { metadata: true, slug: true },
    });
    if (!organization)
      throw new Error(`Organization not found: ${organizationId}`);

    const orgMetadataSource = metadataToSource(organization.metadata);

    const isRetry = ctx.ctx.attempt.number > 1;

    // Terminal jobs need only the missing notification.
    if (isRetry) {
      const terminal = await db.query.BulkDownloadArchive.findFirst({
        columns: {
          status: true,
          readyNotifiedAt: true,
          failureNotifiedAt: true,
          emailTo: true,
          emailOptIn: true,
          exportTitle: true,
          zipFileName: true,
          requestedBy: true,
          requesterType: true,
          linkId: true,
          artifactExpiresAt: true,
          accessExpiresAt: true,
          revokedAt: true,
        },
        where: { id: jobId },
      });
      const retryNow = Date.now();
      if (terminal && retrySeesCompletedJob(terminal.status)) {
        // The artifact may have expired since the first attempt: never replay
        // "ready" side effects for something that can no longer be served.
        if (
          artifactStillServable({
            artifactExpiresAt: terminal.artifactExpiresAt,
            accessExpiresAt: terminal.accessExpiresAt,
            now: retryNow,
          })
        ) {
          // Idempotent re-emit: a previous attempt may have failed after the
          // CAS but before the webhook was written.
          await emitWebhook({
            tx: db,
            organizationId,
            eventIdSeed: `export-ready:${jobId}`,
            operation: { object: "export", action: "ready" },
            record: {
              organization_id: organizationId,
              export: {
                id: jobId,
                type: "bulk-download",
                expires_at:
                  terminal.artifactExpiresAt?.toISOString() ??
                  new Date().toISOString(),
              },
            },
          });
          // The in-app notice has its own delivery marker (the dedupe row),
          // not the email columns: re-attempt it even when the email was
          // accepted.
          const noticeDelivered = await emitTerminalBulkNotice({
            organizationId,
            jobId,
            ready: true,
            title: terminal.exportTitle ?? terminal.zipFileName ?? "Export",
            requesterType: terminal.requesterType,
            requestedBy: terminal.requestedBy,
          });
          if (!noticeDelivered) {
            // Fail the attempt so Trigger retries the notice (the job itself
            // is already COMPLETED and is never rebuilt).
            throw new Error("In-app export notification was not delivered");
          }
        }
      }
      const retryExpiry =
        terminal?.artifactExpiresAt ?? terminal?.accessExpiresAt ?? null;
      const retryEmail = retryReadyEmailDecision({
        status: terminal?.status ?? "",
        emailTo: terminal?.emailTo ?? null,
        emailOptIn: terminal?.emailOptIn,
        readyNotifiedAt: terminal?.readyNotifiedAt ?? null,
        revokedAt: terminal?.revokedAt ?? null,
        expiry: retryExpiry,
        now: retryNow,
      });
      if (retryEmail === "already-sent") {
        return { success: true, skipped: true };
      }
      if (retryEmail === "send" && terminal?.emailTo) {
        await sendTerminalExportEmail({
          jobId,
          orgSlug: organization.slug,
          to: terminal.emailTo,
          exportTitle: terminal.exportTitle,
          requesterType: terminal.requesterType,
          linkId: terminal.linkId,
          ready: true,
          expiresAt: retryExpiry,
        });
        return { success: true, notificationOnly: true };
      }
    }

    const runId = ctx.ctx.run.id;
    // A FAILED row keeps its dedupeKey outside the partial index. Before a
    // retry re-enters the live set, settle the slot: a newer usable job already
    // serves the export (skip), a dead owner is released (take over).
    if (isRetry && !(await settleRetryDedupeSlot({ jobId, organizationId }))) {
      logger.info(
        "[bulk-download-zip] A newer job owns this export; skipping retry",
        { jobId, organizationId },
      );
      return { success: false, skipped: true };
    }
    const claim = claimPolicy({ isRetry, runId });
    const staleRunning = and(
      eq(BulkDownloadArchive.status, "RUNNING"),
      lt(
        BulkDownloadArchive.updatedAt,
        new Date(Date.now() - LEASE_TIMEOUT_MS),
      ),
    );
    const claimableStatus = or(
      inArray(BulkDownloadArchive.status, [...claim.statuses]),
      ...(claim.takeStaleRunning ? [staleRunning] : []),
      ...(claim.ownedRunId
        ? [
            and(
              eq(BulkDownloadArchive.status, "RUNNING"),
              eq(BulkDownloadArchive.runId, claim.ownedRunId),
            ),
          ]
        : []),
    );

    let claimedJob: { id: string }[];
    try {
      claimedJob = await db
        .update(BulkDownloadArchive)
        .set({
          status: "RUNNING",
          runId,
          processedItems: 0,
          progressPct: 0,
          // A retry must not carry the previous attempt's failure metadata
          // into a later COMPLETED row.
          failureCode: null,
          errorMessage: null,
          updatedAt: new Date(),
        })
        .where(and(eq(BulkDownloadArchive.id, jobId), claimableStatus))
        .returning({ id: BulkDownloadArchive.id });
    } catch (error) {
      // A concurrent request took the dedupe slot after the settlement above:
      // the newer job owns the export, so step aside instead of retrying into
      // the same unique violation.
      if (!isUniqueViolation(error)) throw error;
      claimedJob = [];
    }

    if (claimedJob.length === 0) {
      logger.info(
        "[bulk-download-zip] Job already processed or running; skipping",
        {
          jobId,
          organizationId,
          attempt: ctx.ctx.attempt.number,
        },
      );
      return { success: false, skipped: true };
    }

    const prepared = await prepareBulkZipBuild({
      jobId,
      organizationId,
      orgSlug: organization.slug,
    });
    if (prepared.kind !== "ready") {
      if (prepared.kind === "skipped") return { success: false, skipped: true };
      if (prepared.kind === "cancelled") {
        return { success: false, cancelled: true };
      }
      return { success: false };
    }
    const {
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
    } = prepared;

    const zipKey = exportKey({
      organizationId,
      organizationMetadata: orgMetadataSource,
      target,
      jobId,
      zipFileName,
    });

    /** A failed orphan delete must not lose the only handle to the object:
     *  record the key on a terminal row so the download sweep can retry it
     *  (never on a live attempt, which owns the key itself). */
    const recordUncleanedUpload = async () => {
      await db
        .update(BulkDownloadArchive)
        .set({ zipKey })
        .where(
          and(
            eq(BulkDownloadArchive.id, jobId),
            isNull(BulkDownloadArchive.zipKey),
            inArray(BulkDownloadArchive.status, [
              "FAILED",
              "CANCELLED",
              "REVOKED",
              "EXPIRED",
            ]),
          ),
        )
        .catch(() => undefined);
    };

    logger.info("[bulk-download-zip] Starting ZIP build", {
      jobId,
      organizationId,
      zipKey,
      itemCount: items.length,
      watermarkEnabled: watermark.enabled,
    });

    let upload: Upload | undefined;
    // Mirrors for catch-cleanup: the consts below stay narrowly typed.
    let openArchive: InstanceType<typeof ZipArchive> | undefined;
    let openBody: PassThrough | undefined;
    // Every entry stream opened for this build, so a failure can destroy the
    // ones archiver never finished consuming.
    const openStreams = new Set<Readable>();
    try {
      const { client, config } = await getOrgS3(organizationId, zipKey, {
        target,
      });

      const archive = new ZipArchive({ zlib: { level: ZIP_DEFLATE_LEVEL } });
      const bodyStream = new PassThrough();
      openArchive = archive;
      openBody = bodyStream;

      // Entries archiver actually wrote; verified against what we appended so
      // a silently dropped member can never ship as a complete archive.
      let writtenEntries = 0;
      archive.on("entry", () => {
        writtenEntries += 1;
      });
      const trackStream = (stream: Readable): Readable => {
        openStreams.add(stream);
        stream.once("close", () => openStreams.delete(stream));
        return stream;
      };

      let archiveWarning: Error | undefined;
      archive.on("warning", (err) => {
        // A warning means an entry may be missing or degraded: never ship
        // the archive as complete.
        archiveWarning ??= err;
        logger.warn("[bulk-download-zip] archiver warning", {
          jobId,
          message: err.message,
        });
      });

      const archiveErrorPromise = new Promise<never>((_, reject) => {
        archive.on("error", (err) => reject(err));
        bodyStream.on("error", (err) => reject(err));
      });
      // Observed early: an unhandled rejection here would crash the worker
      // while the archiver keeps buffering into the dead stream.
      archiveErrorPromise.catch(() => {});
      let uploadFailed = false;

      archive.pipe(bodyStream);

      upload = new Upload({
        client,
        params: withSse(
          {
            Bucket: config.bucket,
            Key: zipKey,
            Body: bodyStream,
            ContentType: "application/zip",
          },
          config,
        ),
        leavePartsOnError: false,
      });

      const uploadPromise = upload.done();
      uploadPromise.catch(() => {
        uploadFailed = true;
      });

      const viewerDataFor = (): WatermarkViewerStamp => {
        if (!watermark.enabled) return createWatermarkData({});
        // Request-time stamp as-is; rebuilding would re-stamp in UTC.
        return { ...createWatermarkData({}), ...watermark.viewerStamp };
      };

      let openedCount = 0;
      const openItemStream = async (
        item: BulkZipFile,
      ): Promise<{ safePath: string; stream: Readable }> => {
        openedCount += 1;
        if (openedCount % 25 === 0) {
          const cancelRow = await db.query.BulkDownloadArchive.findFirst({
            columns: { cancelRequestedAt: true },
            where: { id: jobId },
          });
          if (cancelRow?.cancelRequestedAt) {
            throw Object.assign(new Error("Cancelled by user"), {
              code: "CANCELLED",
            });
          }
        }
        const safePath = normalizeZipPath(item.zipPath);
        // Source reads follow the version's stamped target; the archive
        // target is only the write destination (and fallback for
        // unstamped legacy versions).
        const itemTarget = item.target ?? target;

        if (watermark.enabled) {
          if (item.type === "pdf") {
            try {
              const url = await getSignedDownloadUrl(
                item.key,
                organizationId,
                15 * 60,
                { target: itemTarget },
              );
              const response = await fetchAnnotate({
                url,
                numPages:
                  typeof item.pageCount === "number" && item.pageCount > 0
                    ? Math.floor(item.pageCount)
                    : 1,
                watermarkConfig: watermark.config,
                originalFileName: item.originalFileName,
                viewerStamp: viewerDataFor(),
                fileType: "pdf",
              });
              if (!response.ok) {
                const msg = await response.text().catch(() => "");
                throw new Error(
                  `Watermarking PDF failed (${response.status}): ${msg || "unknown"}`,
                );
              }
              if (!response.body) throw new Error(`Empty body: ${safePath}`);
              return {
                safePath,
                stream: trackStream(asNodeReadable(response.body)),
              };
            } catch (wmErr) {
              throwWatermarkFailure({ jobId, safePath, cause: wmErr });
            }
          } else {
            try {
              let buffer = await downloadFileFromS3(item.key, organizationId, {
                timeoutMs: S3_DOWNLOAD_TIMEOUT_MS,
                target: itemTarget,
              });
              if (item.type === "image") {
                const { watermarkImage } =
                  await import("@/lib/utils/watermark/watermarkImage");
                buffer = Buffer.from(
                  (
                    await watermarkImage({
                      imageBuffer: buffer,
                      watermarkConfig: watermark.config,
                      viewerStamp: viewerDataFor(),
                    })
                  ).buffer,
                );
              } else {
                const kind = detectOoxmlKind({
                  type: item.type,
                  contentType: item.contentType ?? null,
                });
                if (kind) {
                  buffer = Buffer.from(
                    await watermarkOoxmlBuffer(
                      buffer,
                      kind,
                      watermark.config,
                      viewerDataFor(),
                    ),
                  );
                } else {
                  // Fail closed: never ship an unwatermarked copy. The explicit
                  // code keeps WATERMARK_FAILED off the message heuristic.
                  throw Object.assign(
                    new Error(`File type can't be watermarked: ${safePath}`),
                    { code: "WATERMARK_FAILED" },
                  );
                }
              }
              return { safePath, stream: trackStream(Readable.from([buffer])) };
            } catch (wmErr) {
              throwWatermarkFailure({ jobId, safePath, cause: wmErr });
            }
          }
        }

        const url = await getSignedDownloadUrl(
          item.key,
          organizationId,
          15 * 60,
          { target: itemTarget },
        );
        const response = await fetchStorageUrl(url, {
          timeoutMs: S3_STREAM_TTFB_TIMEOUT_MS,
        });
        if (!response.ok) {
          discardResponseBody(response);
          throw new Error(`Failed to fetch ${item.key} (${response.status})`);
        }
        if (!response.body) {
          throw new Error(`Empty response body for ${item.key}`);
        }
        return {
          safePath,
          stream: trackStream(asNodeReadable(response.body)),
        };
      };

      let appended = 0;
      let expectedEntries = 0;
      // Disambiguate duplicate entry names over the complete set, not append
      // order: the manifest already holds these names, so this only fixes
      // legacy manifests.
      const directoryEntries = manifestDirectories(manifest).map(
        (dir) => `${normalizeZipPath(dir)}/`,
      );
      const plannedNames = planZipEntryNames([
        ...directoryEntries.map((path) => ({ path })),
        ...items.map((item) => ({ path: normalizeZipPath(item.zipPath) })),
      ]);
      const plannedDirectoryNames = plannedNames.slice(
        0,
        directoryEntries.length,
      );
      const plannedItemNames = plannedNames.slice(directoryEntries.length);
      // Empty folders ride the manifest as directory entries; files alone
      // would silently drop them from the archive.
      for (const name of plannedDirectoryNames) {
        archive.append(Readable.from([]), { name });
        expectedEntries += 1;
      }
      await mapWindowOrdered(
        items,
        ZIP_ITEM_BUILD_CONCURRENCY,
        openItemStream,
        async (entry, index) => {
          if (uploadFailed) {
            throw new Error("Upload failed while building archive");
          }
          archive.append(entry.stream, {
            name: plannedItemNames[index] ?? entry.safePath,
          });
          appended += 1;
          expectedEntries += 1;
          if (shouldReportZipProgress(appended, items.length)) {
            await writeProgress({
              jobId,
              processed: appended,
              total: items.length,
            });
          }
          if (appended % 25 === 0) {
            logger.info("[bulk-download-zip] Streamed items into ZIP", {
              jobId,
              appended,
              total: items.length,
            });
          }
        },
      );

      await archive.finalize();
      await Promise.race([uploadPromise, archiveErrorPromise]);
      if (archiveWarning) {
        throw new Error(`Archive warning: ${archiveWarning.message}`);
      }
      // Fail closed on a mismatch too: a member archiver skipped (without a
      // warning) would otherwise produce a quietly incomplete export.
      if (writtenEntries !== expectedEntries) {
        throw new Error(
          `Archive incomplete: wrote ${writtenEntries} of ${expectedEntries} entries`,
        );
      }

      const completedAt = Date.now();
      const artifactExpiresAt =
        queuedArtifactExpiry ?? new Date(completedAt + DOWNLOAD_TTL_MS);
      const accessExpiresAt = queuedAccessExpiry ?? artifactExpiresAt;

      // The build can outlive the window checked before it started. An
      // unservable artifact is never announced (webhook, audit, notice,
      // email); terminalize it and reclaim the upload instead.
      if (
        !artifactStillServable({
          artifactExpiresAt,
          accessExpiresAt,
          now: completedAt,
        })
      ) {
        await db
          .update(BulkDownloadArchive)
          .set({
            status: "EXPIRED",
            artifactExpiresAt,
            accessExpiresAt,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(BulkDownloadArchive.id, jobId),
              eq(BulkDownloadArchive.status, "RUNNING"),
            ),
          )
          .catch((error: unknown) => {
            logger.warn("[bulk-download-zip] Failed to mark expired job", {
              jobId,
              message: error instanceof Error ? error.message : String(error),
            });
          });
        const { deleteOrphanUpload } =
          await import("@/lib/storage/deleteOrphanUpload");
        const cleaned = await deleteOrphanUpload({
          organizationId,
          key: zipKey,
          label: "expired bulk zip",
          target,
        });
        if (!cleaned) await recordUncleanedUpload();
        logger.info(
          "[bulk-download-zip] Artifact expired during build; not announcing",
          { jobId, organizationId, zipKey },
        );
        return { success: false, expired: true };
      }

      const completed = await db
        .update(BulkDownloadArchive)
        .set({
          status: "COMPLETED",
          zipKey,
          zipFileName: zipFileName.toLowerCase().endsWith(".zip")
            ? zipFileName
            : `${zipFileName}.zip`,
          fileCount: items.length,
          totalItems: items.length,
          processedItems: items.length,
          progressPct: 100,
          artifactExpiresAt,
          accessExpiresAt,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(BulkDownloadArchive.id, jobId),
            eq(BulkDownloadArchive.status, "RUNNING"),
          ),
        )
        .returning({ id: BulkDownloadArchive.id });

      if (completionOutcome(completed.length) === "orphaned") {
        logger.info(
          "[bulk-download-zip] Skipped COMPLETED - job no longer RUNNING",
          { jobId },
        );
        await upload.abort().catch(() => undefined);
        // The archive finished uploading but the row never recorded zipKey (job no longer RUNNING), so it
        // would be unreclaimable. Delete it unless another row already references the same key.
        const { deleteOrphanUpload } =
          await import("@/lib/storage/deleteOrphanUpload");
        const cleaned = await deleteOrphanUpload({
          organizationId,
          key: zipKey,
          label: "bulk zip not persisted",
          target,
        });
        if (!cleaned) await recordUncleanedUpload();
        return { success: false, skipped: true };
      }

      // After the CAS: consumers never hear "ready" for an export that was
      // cancelled/revoked while finishing. A failed emit is retried from the
      // retry branch with the same seed (idempotent).
      await emitWebhook({
        tx: db,
        organizationId,
        eventIdSeed: `export-ready:${jobId}`,
        operation: { object: "export", action: "ready" },
        record: {
          organization_id: organizationId,
          export: {
            id: jobId,
            type: "bulk-download",
            expires_at: artifactExpiresAt.toISOString(),
          },
        },
      });

      updateStatus({ progress: 100, text: "Complete" });

      logger.info("[bulk-download-zip] Completed", {
        jobId,
        organizationId,
        zipKey,
      });

      try {
        const { recordDownloadAudit } =
          await import("@/features/viewer/server/downloads/notify/downloadAudit");
        await recordDownloadAudit({
          organizationId,
          dataroomId: preRow.dataroomId ?? null,
          jobId,
          action: "DOWNLOAD_READY",
          actor: { id: "system", type: "SYSTEM" },
          fileCount: items.length,
          exportTitle,
          scopeType: preRow.scopeType,
          linkId: preRow.linkId,
          viewId: preRow.viewId,
        });
      } catch (auditError) {
        logger.error("[bulk-zip] audit write failed", { error: auditError });
      }

      // In-app first: an email outage must not suppress both channels.
      const noticeDelivered = await emitBulkNotice(true, exportTitle);

      if (
        readyEmailDueAfterBuild({
          emailTo,
          emailOptIn,
          artifactExpiresAt,
          readyNotifiedAt: preRow.readyNotifiedAt,
          failureNotifiedAt: preRow.failureNotifiedAt,
          now: Date.now(),
        }) &&
        emailTo
      ) {
        try {
          await sendTerminalExportEmail({
            jobId,
            orgSlug: organization.slug,
            to: emailTo,
            exportTitle,
            requesterType: preRow.requesterType,
            linkId: preRow.linkId,
            ready: true,
            expiresAt: artifactExpiresAt,
          });
        } catch (notifyErr) {
          logger.warn("[bulk-download-zip] Failed to email download reminder", {
            jobId,
            message:
              notifyErr instanceof Error
                ? notifyErr.message
                : String(notifyErr),
          });
          // Leave the marker NULL and fail the attempt so Trigger retries.
          throw notifyErr;
        }
      }

      if (!noticeDelivered) {
        // The job stays COMPLETED; failing the attempt makes Trigger retry,
        // and the retry branch re-attempts the in-app notice.
        throw new Error("In-app export notification was not delivered");
      }

      return { success: true, zipKey };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      const errorCode = (err as { code?: string | null } | null)?.code;
      const cancelled = isCancellationError({ message, code: errorCode });
      logger.error(
        cancelled
          ? "[bulk-download-zip] Cancelled"
          : "[bulk-download-zip] Failed",
        {
          jobId,
          organizationId,
          message,
        },
      );

      await upload?.abort().catch(() => undefined);
      // Tear down the pipeline: archiver + PassThrough + in-flight entry
      // streams would otherwise linger in the long-lived worker.
      openBody?.destroy();
      for (const stream of openStreams) stream.destroy();
      openStreams.clear();
      try {
        openArchive?.abort();
      } catch {
        // Best-effort: abort is only meaningful while finalizing.
      }
      // The row is never marked COMPLETED on this path, so an uploaded ZIP would
      // have no zipKey recorded. Delete it unless another row references it.
      const { deleteOrphanUpload } =
        await import("@/lib/storage/deleteOrphanUpload");
      const orphanCleaned = await deleteOrphanUpload({
        organizationId,
        key: zipKey,
        label: "failed bulk zip",
        target,
      });

      const failureCode = classifyBulkZipFailure({
        message,
        code: errorCode,
        cancelled,
      });

      const markedTerminal = await db
        .update(BulkDownloadArchive)
        .set({
          status: cancelled ? "CANCELLED" : "FAILED",
          failureCode,
          errorMessage: cancelled ? "Cancelled by user" : message.slice(0, 500),
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(BulkDownloadArchive.id, jobId),
            // A cancel during the build must end in CANCELLED, never stay
            // in CANCELLING (the concurrency slot would leak for days).
            inArray(BulkDownloadArchive.status, [
              ...terminalMarkStatuses(cancelled),
            ]),
          ),
        )
        .returning({ id: BulkDownloadArchive.id })
        .then((rows) => ({ count: rows.length }))
        .catch(() => ({ count: 0 }));

      if (!orphanCleaned) await recordUncleanedUpload();

      const recordExportAudit = async (
        action: "DOWNLOAD_CANCELLED" | "DOWNLOAD_FAILED",
      ): Promise<void> => {
        try {
          const { recordDownloadAudit } =
            await import("@/features/viewer/server/downloads/notify/downloadAudit");
          await recordDownloadAudit({
            organizationId,
            dataroomId: preRow.dataroomId ?? null,
            jobId,
            action,
            actor: { id: "system", type: "SYSTEM" },
            exportTitle,
            scopeType: preRow.scopeType,
            linkId: preRow.linkId,
            viewId: preRow.viewId,
          });
        } catch (auditError) {
          logger.error("[bulk-download-zip] audit write failed (best-effort)", {
            error: auditError,
          });
        }
      };

      // A retry can still succeed: announcing the failure now would contradict
      // the eventual result and suppress the ready email. Only an attempt that
      // can no longer be retried announces the failure.
      const followUp = failureFollowUp({
        cancelled,
        isFinalAttempt: isFinalAttempt({
          number: ctx.ctx.attempt.number,
          maxAttempts: ctx.ctx.run.maxAttempts,
        }),
        markedTerminal: markedTerminal.count > 0,
        emailTo,
        emailOptIn,
        failureNotifiedAt: preRow.failureNotifiedAt,
      });

      if (cancelled) {
        if (followUp.recordAudit) await recordExportAudit("DOWNLOAD_CANCELLED");
        return { success: false, cancelled: true };
      }

      if (followUp.sendFailureEmail && emailTo) {
        try {
          await sendTerminalExportEmail({
            jobId,
            orgSlug: organization.slug,
            to: emailTo,
            exportTitle,
            requesterType: preRow.requesterType,
            linkId: preRow.linkId,
            ready: false,
          });
        } catch (failureEmailErr) {
          logger.warn(
            "[bulk-download-zip] Failed to email user about ZIP failure",
            {
              jobId,
              message:
                failureEmailErr instanceof Error
                  ? failureEmailErr.message
                  : String(failureEmailErr),
            },
          );
        }
      }

      if (followUp.recordAudit) {
        if (followUp.emitFailureNotice) {
          try {
            const noticeDelivered = await emitBulkNotice(false, exportTitle);
            if (!noticeDelivered) {
              logger.warn("[bulk-download-zip] failure notice not delivered", {
                jobId,
              });
            }
          } catch (noticeError) {
            logger.warn("[bulk-download-zip] failure notice threw", {
              jobId,
              error: noticeError,
            });
          }
        }
        await recordExportAudit("DOWNLOAD_FAILED");
      }

      throw err instanceof ApiError
        ? err
        : new ApiError({
            code: "internal_server_error",
            message: message || "Failed to create bulk download ZIP",
          });
    }
  },
});
