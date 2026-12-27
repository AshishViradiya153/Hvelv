import "server-only";

import { DeleteObjectCommand } from "@aws-sdk/client-s3";
import { logger, schedules } from "@trigger.dev/sdk/v3";

import { and, db, eq, inArray, isNotNull, lte } from "@hvelv/db";
import { BulkDownloadArchive, effectiveDownloadExpiry } from "@hvelv/db/schema";

import {
  manifestPurgeCutoff,
  TERMINAL_DOWNLOAD_STATUSES,
} from "@/features/viewer/server/downloads/manifestRetention";
import { mapWithConcurrency } from "@/lib/async/mapWithConcurrency";
import { getOrgS3 } from "@/lib/storage/s3Client";
import { fromFields, type TargetFields } from "@/lib/storage/storageTarget";
import { abortMultipartUploadsForDownload } from "@/lib/trigger/bulkDownloadZip/helpers";
import {
  claimExpiredArchive,
  expirySweepBatch,
} from "@/lib/trigger/downloadSweepQueries";
import {
  keysetCursorCondition,
  sweepKeyset,
} from "@/lib/trigger/utils/keysetSweep";
import { withinSweepBudget } from "@/lib/trigger/utils/sweepDeadline";

const CRON_MAX_DURATION_SEC = 15 * 60;

/** Per-pass cap: five sweeps share one budget, so no single backlogged pass
 *  may consume it all and starve the ones after it. */
const MAX_BATCHES_PER_SWEEP = 20;

/** Abandoned rows (queued, failed, cancelled, revoked) this old expire. */
const STALE_ROW_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** The expiry readers gate on: artifact, then access, then the default TTL
 *  from creation (legacy rows would leak forever otherwise). Shared with the
 *  (status, expiry, id) index so the planner can serve the keyset. */
const effectiveArtifactExpiry = effectiveDownloadExpiry(BulkDownloadArchive);

// Cron expressions run in UTC (Trigger.dev default).
export const downloadSweep = schedules.task({
  id: "download-sweep",
  maxDuration: CRON_MAX_DURATION_SEC,
  cron: "0 3 * * *",
  run: async () => {
    const now = new Date();
    const startedAt = Date.now();
    const BATCH_SIZE = 50;
    let deleted = 0;
    let attempted = 0;
    let manifestPurged = 0;

    const withinBudget = () =>
      withinSweepBudget(startedAt, CRON_MAX_DURATION_SEC);

    const deleteZip = async (
      row: {
        id: string;
        organizationId: string;
        zipKey: string | null;
      } & TargetFields,
    ) => {
      const zipKey = row.zipKey;
      if (!zipKey) return 0;
      try {
        const target = fromFields(row);
        const { client, config } = await getOrgS3(row.organizationId, zipKey, {
          target,
        });
        await client.send(
          new DeleteObjectCommand({ Bucket: config.bucket, Key: zipKey }),
        );
        return 1;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        logger.warn("[download-sweep] Failed to delete archive", {
          id: row.id,
          organizationId: row.organizationId,
          zipKey,
          message,
        });
        return 0;
      }
    };

    /** The one DOWNLOAD_EXPIRED audit for a row: written by the pass whose
     *  claim moves it to EXPIRED, never by a later object-cleanup retry. */
    const auditExpired = async (row: {
      id: string;
      organizationId: string;
      dataroomId?: string | null;
      exportTitle?: string | null;
      scopeType?: string | null;
      linkId?: string | null;
      viewId?: string | null;
    }) => {
      try {
        const { recordDownloadAudit } =
          await import("@/features/viewer/server/downloads/notify/downloadAudit");
        await recordDownloadAudit({
          organizationId: row.organizationId,
          dataroomId: row.dataroomId,
          jobId: row.id,
          action: "DOWNLOAD_EXPIRED",
          actor: { id: "system", type: "SYSTEM" },
          exportTitle: row.exportTitle ?? null,
          scopeType: row.scopeType,
          linkId: row.linkId,
          viewId: row.viewId,
        });
      } catch (auditError) {
        logger.error("[download-sweep] audit write failed (best-effort)", {
          error: auditError,
        });
      }
    };

    deleted += await sweepKeyset({
      batchSize: BATCH_SIZE,
      withinBudget,
      maxBatches: MAX_BATCHES_PER_SWEEP,
      fetchBatch: (cursor) =>
        expirySweepBatch({ now, cursor, limit: BATCH_SIZE }),
      handle: async (batch) => {
        attempted += batch.length;
        const deletedFlags = await mapWithConcurrency(batch, 5, async (row) => {
          // Claim before deleting: an extend committed after the snapshot
          // moves the expiry past `now`, so the CAS loses and the artifact
          // is kept.
          if (!(await claimExpiredArchive(row, now))) return 0;
          // Audited at the claim, so a failed object delete cannot lose it.
          await auditExpired(row);
          const deletedZip = await deleteZip(row);
          if (deletedZip && row.zipKey) {
            // Object is gone: drop the handle. A failed delete keeps it on
            // the EXPIRED row, where the retry pass owns it.
            await db
              .update(BulkDownloadArchive)
              .set({ zipKey: null, updatedAt: new Date() })
              .where(
                and(
                  eq(BulkDownloadArchive.id, row.id),
                  eq(BulkDownloadArchive.status, "EXPIRED"),
                  eq(BulkDownloadArchive.zipKey, row.zipKey),
                ),
              )
              .catch(() => undefined);
          }
          return 1;
        });
        return deletedFlags.reduce((sum: number, n) => sum + n, 0);
      },
    });

    deleted += await sweepKeyset({
      batchSize: BATCH_SIZE,
      withinBudget,
      maxBatches: MAX_BATCHES_PER_SWEEP,
      fetchBatch: (cursor) =>
        db
          .select({
            id: BulkDownloadArchive.id,
            // Least-recently-attempted first: a failed delete is bumped in
            // `updatedAt`, which rotates it behind untouched rows instead of
            // being re-read at the head of every run.
            at: BulkDownloadArchive.updatedAt,
            organizationId: BulkDownloadArchive.organizationId,
            zipKey: BulkDownloadArchive.zipKey,
            bucket: BulkDownloadArchive.bucket,
            region: BulkDownloadArchive.region,
            provider: BulkDownloadArchive.provider,
            endpoint: BulkDownloadArchive.endpoint,
            credentialId: BulkDownloadArchive.credentialId,
            keyPrefix: BulkDownloadArchive.keyPrefix,
            forcePathStyle: BulkDownloadArchive.forcePathStyle,
          })
          .from(BulkDownloadArchive)
          .where(
            and(
              eq(BulkDownloadArchive.status, "EXPIRED"),
              isNotNull(BulkDownloadArchive.zipKey),
              // Rows bumped during this run sort out of it.
              lte(BulkDownloadArchive.updatedAt, now),
              keysetCursorCondition(
                BulkDownloadArchive.updatedAt,
                BulkDownloadArchive.id,
                cursor,
              ),
            ),
          )
          .orderBy(BulkDownloadArchive.updatedAt, BulkDownloadArchive.id)
          .limit(BATCH_SIZE),
      handle: async (batch) => {
        attempted += batch.length;
        const cleared = await mapWithConcurrency(batch, 5, async (row) => {
          // Already audited when the claim moved the row to EXPIRED; this
          // pass only retries the object delete and clears the handle.
          const zipKey = row.zipKey;
          if (!zipKey) return 0;
          if (!(await deleteZip(row))) {
            // Retry later without blocking the rest of the queue.
            await db
              .update(BulkDownloadArchive)
              .set({ updatedAt: new Date() })
              .where(
                and(
                  eq(BulkDownloadArchive.id, row.id),
                  eq(BulkDownloadArchive.status, "EXPIRED"),
                  eq(BulkDownloadArchive.zipKey, zipKey),
                ),
              )
              .catch(() => undefined);
            return 0;
          }
          const updated = await db
            .update(BulkDownloadArchive)
            .set({ zipKey: null, updatedAt: new Date() })
            .where(
              and(
                eq(BulkDownloadArchive.id, row.id),
                eq(BulkDownloadArchive.status, "EXPIRED"),
                eq(BulkDownloadArchive.zipKey, zipKey),
              ),
            )
            .returning({ id: BulkDownloadArchive.id });
          return updated.length > 0 ? 1 : 0;
        });
        return cleared.reduce((sum: number, n) => sum + n, 0);
      },
    });

    const staleCutoff = new Date(Date.now() - STALE_ROW_TTL_MS);
    deleted += await sweepKeyset({
      batchSize: BATCH_SIZE,
      withinBudget,
      maxBatches: MAX_BATCHES_PER_SWEEP,
      fetchBatch: (cursor) =>
        db
          .select({
            id: BulkDownloadArchive.id,
            at: BulkDownloadArchive.createdAt,
            organizationId: BulkDownloadArchive.organizationId,
            dataroomId: BulkDownloadArchive.dataroomId,
            exportTitle: BulkDownloadArchive.exportTitle,
            scopeType: BulkDownloadArchive.scopeType,
            linkId: BulkDownloadArchive.linkId,
            viewId: BulkDownloadArchive.viewId,
            zipKey: BulkDownloadArchive.zipKey,
            zipFileName: BulkDownloadArchive.zipFileName,
            status: BulkDownloadArchive.status,
            bucket: BulkDownloadArchive.bucket,
            region: BulkDownloadArchive.region,
            provider: BulkDownloadArchive.provider,
            endpoint: BulkDownloadArchive.endpoint,
            credentialId: BulkDownloadArchive.credentialId,
            keyPrefix: BulkDownloadArchive.keyPrefix,
            forcePathStyle: BulkDownloadArchive.forcePathStyle,
          })
          .from(BulkDownloadArchive)
          .where(
            and(
              inArray(BulkDownloadArchive.status, [
                "QUEUED",
                "FAILED",
                "CANCELLED",
                "CANCELLING",
                "REVOKED",
              ]),
              lte(BulkDownloadArchive.createdAt, staleCutoff),
              keysetCursorCondition(
                BulkDownloadArchive.createdAt,
                BulkDownloadArchive.id,
                cursor,
              ),
            ),
          )
          .orderBy(BulkDownloadArchive.createdAt, BulkDownloadArchive.id)
          .limit(BATCH_SIZE),
      handle: async (batch) => {
        attempted += batch.length;
        const cleared = await mapWithConcurrency(batch, 5, async (row) => {
          // Claim the row before touching its upload: a retry that reclaimed
          // it since the snapshot must win.
          const claimed = await db
            .update(BulkDownloadArchive)
            .set({ status: "EXPIRED", updatedAt: new Date() })
            .where(
              and(
                eq(BulkDownloadArchive.id, row.id),
                eq(BulkDownloadArchive.status, row.status),
              ),
            )
            .returning({ id: BulkDownloadArchive.id });
          if (claimed.length === 0) return 0;
          await auditExpired(row);
          // Backstop for a killed worker: the terminal row may still own a
          // multipart upload. Best effort, the lifecycle rule stays the
          // last resort.
          try {
            await abortMultipartUploadsForDownload(row);
          } catch (error) {
            logger.warn("[download-sweep] multipart abort failed", {
              id: row.id,
              message: error instanceof Error ? error.message : String(error),
            });
          }
          if (row.zipKey) {
            if (!(await deleteZip(row))) {
              // Keep the key on the EXPIRED row so the rotating EXPIRED
              // sweep retries the delete instead of losing the handle.
              return 0;
            }
            await db
              .update(BulkDownloadArchive)
              .set({ zipKey: null })
              .where(
                and(
                  eq(BulkDownloadArchive.id, row.id),
                  eq(BulkDownloadArchive.status, "EXPIRED"),
                ),
              )
              .catch(() => undefined);
          }
          return 1;
        });
        return cleared.reduce((sum: number, n) => sum + n, 0);
      },
    });

    const zombieCutoff = new Date(Date.now() - 2 * 60 * 60 * 1000);
    deleted += await sweepKeyset({
      batchSize: BATCH_SIZE,
      withinBudget,
      maxBatches: MAX_BATCHES_PER_SWEEP,
      fetchBatch: (cursor) =>
        db
          .select({
            id: BulkDownloadArchive.id,
            at: BulkDownloadArchive.updatedAt,
            organizationId: BulkDownloadArchive.organizationId,
            dataroomId: BulkDownloadArchive.dataroomId,
            exportTitle: BulkDownloadArchive.exportTitle,
            zipKey: BulkDownloadArchive.zipKey,
            zipFileName: BulkDownloadArchive.zipFileName,
            status: BulkDownloadArchive.status,
            updatedAt: BulkDownloadArchive.updatedAt,
            bucket: BulkDownloadArchive.bucket,
            region: BulkDownloadArchive.region,
            provider: BulkDownloadArchive.provider,
            endpoint: BulkDownloadArchive.endpoint,
            credentialId: BulkDownloadArchive.credentialId,
            keyPrefix: BulkDownloadArchive.keyPrefix,
            forcePathStyle: BulkDownloadArchive.forcePathStyle,
            scopeType: BulkDownloadArchive.scopeType,
            linkId: BulkDownloadArchive.linkId,
            viewId: BulkDownloadArchive.viewId,
          })
          .from(BulkDownloadArchive)
          .where(
            and(
              // QUEUED rows are legitimately waiting in the Trigger queue and
              // never heartbeat; only a stalled RUNNING lease is a zombie.
              inArray(BulkDownloadArchive.status, ["RUNNING"]),
              lte(BulkDownloadArchive.updatedAt, zombieCutoff),
              keysetCursorCondition(
                BulkDownloadArchive.updatedAt,
                BulkDownloadArchive.id,
                cursor,
              ),
            ),
          )
          .orderBy(BulkDownloadArchive.updatedAt, BulkDownloadArchive.id)
          .limit(BATCH_SIZE),
      handle: async (batch) => {
        attempted += batch.length;
        const cleared = await mapWithConcurrency(batch, 5, async (row) => {
          // Claim the dead lease before touching its upload: a worker that
          // heartbeated or completed since the snapshot must win.
          const claimed = await db
            .update(BulkDownloadArchive)
            .set({ status: "EXPIRED", updatedAt: new Date() })
            .where(
              and(
                eq(BulkDownloadArchive.id, row.id),
                eq(BulkDownloadArchive.status, row.status),
                lte(BulkDownloadArchive.updatedAt, zombieCutoff),
              ),
            )
            .returning({ id: BulkDownloadArchive.id });
          if (claimed.length === 0) return 0;
          await auditExpired(row);
          // Best effort: a bucket without the list permission must not keep
          // the zombie row alive (the lifecycle rule stays the backstop).
          try {
            await abortMultipartUploadsForDownload(row);
          } catch (error) {
            logger.warn("[download-sweep] multipart abort failed", {
              id: row.id,
              message: error instanceof Error ? error.message : String(error),
            });
          }
          if (row.zipKey) {
            if (!(await deleteZip(row))) {
              // Object outlived the lease: the EXPIRED sweep owns the retry.
              return 0;
            }
            await db
              .update(BulkDownloadArchive)
              .set({ zipKey: null })
              .where(
                and(
                  eq(BulkDownloadArchive.id, row.id),
                  eq(BulkDownloadArchive.status, "EXPIRED"),
                ),
              )
              .catch(() => undefined);
          }
          return 1;
        });
        return cleared.reduce((sum: number, n) => sum + n, 0);
      },
    });

    // Manifest retention: terminal rows stay (history/audit), the unbounded
    // manifest payload does not. Fetch, build and re-create all stop reading
    // it once the artifact window and the re-create grace have passed.
    const manifestCutoff = manifestPurgeCutoff(now);
    manifestPurged += await sweepKeyset({
      batchSize: BATCH_SIZE,
      withinBudget,
      maxBatches: MAX_BATCHES_PER_SWEEP,
      fetchBatch: (cursor) =>
        db
          .select({
            id: BulkDownloadArchive.id,
            at: effectiveArtifactExpiry,
          })
          .from(BulkDownloadArchive)
          .where(
            and(
              inArray(BulkDownloadArchive.status, [
                ...TERMINAL_DOWNLOAD_STATUSES,
              ]),
              isNotNull(BulkDownloadArchive.manifestJson),
              lte(effectiveArtifactExpiry, manifestCutoff),
              keysetCursorCondition(
                effectiveArtifactExpiry,
                BulkDownloadArchive.id,
                cursor,
              ),
            ),
          )
          .orderBy(effectiveArtifactExpiry, BulkDownloadArchive.id)
          .limit(BATCH_SIZE),
      handle: async (batch) => {
        const cleared = await db
          .update(BulkDownloadArchive)
          .set({ manifestJson: null })
          .where(
            and(
              inArray(
                BulkDownloadArchive.id,
                batch.map((row) => row.id),
              ),
              inArray(BulkDownloadArchive.status, [
                ...TERMINAL_DOWNLOAD_STATUSES,
              ]),
              isNotNull(BulkDownloadArchive.manifestJson),
              // An extend between snapshot and update keeps the manifest.
              lte(effectiveArtifactExpiry, manifestCutoff),
            ),
          )
          .returning({ id: BulkDownloadArchive.id });
        return cleared.length;
      },
    });

    logger.info("[download-sweep] Completed", {
      deleted,
      attempted,
      manifestPurged,
    });

    return { deleted, attempted, manifestPurged };
  },
});
