import "server-only";

import { randomUUID } from "node:crypto";
import { AbortMultipartUploadCommand } from "@aws-sdk/client-s3";
import { logger, schedules } from "@trigger.dev/sdk/v3";

import { and, db, eq, gt, inArray, isNotNull, isNull, lt, or } from "@hvelv/db";
import { Upload } from "@hvelv/db/schema";
import type { StorageTarget } from "@hvelv/object-storage";

import { deleteOrphanUpload } from "@/lib/storage/deleteOrphanUpload";
import { getOrgS3, type OrgS3 } from "@/lib/storage/s3Client";
import { fromFields, type TargetFields } from "@/lib/storage/storageTarget";
import { withinSweepBudget } from "@/lib/trigger/utils/sweepDeadline";

const CRON_MAX_DURATION_SEC = 10 * 60;
const BATCH_SIZE = 200;
const CLAIMED_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;
/** Consumed rows are only a reuse/idempotency record; keep them a while, then
 *  prune so the table does not grow without bound. */
const CONSUMED_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
/** A crashed sweep's claim becomes reclaimable after this (hourly cron). */
const CLAIM_LEASE_MS = 60 * 60 * 1000;

type ExpiredUpload = {
  id: string;
  organizationId: string;
  key: string;
  multipartId: string | null;
  expiresAt: Date;
  claimedAt: Date | null;
} & TargetFields;

type StaleUpload = {
  id: string;
  organizationId: string;
  key: string;
  multipartId: string | null;
  claimedAt: Date | null;
} & TargetFields;

/** Fence deletions with `claimId`; keep `claimedAt` so a crashed sweep retries hourly, not after the 7-day prune. */
async function beginSweepLease(args: {
  id: string;
  expiresBefore: Date;
  expectedClaimedAt: Date | null;
}): Promise<string | null> {
  const { id, expiresBefore, expectedClaimedAt } = args;
  const claimId = randomUUID();
  const [leased] = await db
    .update(Upload)
    .set({ claimId, claimedAt: new Date() })
    .where(
      and(
        eq(Upload.id, id),
        isNull(Upload.consumedAt),
        expectedClaimedAt === null
          ? and(
              isNull(Upload.claimId),
              isNull(Upload.claimedAt),
              lt(Upload.expiresAt, expiresBefore),
            )
          : eq(Upload.claimedAt, expectedClaimedAt),
      ),
    )
    .returning({ id: Upload.id });
  return leased ? claimId : null;
}

/** Give the row back so the next sweep can retry a failed cleanup. */
async function releaseSweepLease(id: string, claimId: string): Promise<void> {
  await db
    .update(Upload)
    .set({ claimId: null, claimedAt: null })
    .where(
      and(
        eq(Upload.id, id),
        eq(Upload.claimId, claimId),
        isNull(Upload.consumedAt),
      ),
    );
}

/** A started multipart upload holds billed parts until it is aborted. */
async function discard(
  upload: ExpiredUpload,
  s3: OrgS3,
  target: StorageTarget,
): Promise<void> {
  if (upload.multipartId) {
    await s3.client
      .send(
        new AbortMultipartUploadCommand({
          Bucket: s3.config.bucket,
          Key: upload.key,
          UploadId: upload.multipartId,
        }),
      )
      .catch((error: unknown) => {
        const status = (
          error as {
            $metadata?: { httpStatusCode?: number | undefined } | undefined;
          }
        ).$metadata?.httpStatusCode;
        if (status !== 404) throw error;
      });
  }
  // Refuses keys a row still references, so a racing finalize is safe. A
  // failed S3 delete keeps the row so the next sweep retries it.
  const cleaned = await deleteOrphanUpload({
    organizationId: upload.organizationId,
    key: upload.key,
    label: "expired upload",
    orgS3: s3,
    target,
  });
  if (!cleaned) {
    throw new Error("S3 cleanup failed; keeping the upload row for retry");
  }
}

/** Consumed rows keep claimedAt and are excluded from both sweep loops, so
 *  prune them in bounded keyset batches. */
async function pruneConsumedUploads(
  now: Date,
  withinBudget: () => boolean,
): Promise<number> {
  const consumedCutoff = new Date(now.getTime() - CONSUMED_RETENTION_MS);
  let consumedPruned = 0;
  while (withinBudget()) {
    const expired: Array<{ id: string }> = await db
      .select({ id: Upload.id })
      .from(Upload)
      .where(
        and(
          isNotNull(Upload.consumedAt),
          lt(Upload.consumedAt, consumedCutoff),
        ),
      )
      .orderBy(Upload.consumedAt, Upload.id)
      .limit(BATCH_SIZE);
    if (expired.length === 0) break;
    const deleted = await db
      .delete(Upload)
      .where(
        inArray(
          Upload.id,
          expired.map((row) => row.id),
        ),
      )
      .returning({ id: Upload.id });
    consumedPruned += deleted.length;
    if (deleted.length === 0) break;
  }
  return consumedPruned;
}

// Cron expressions run in UTC (Trigger.dev default).
export const uploadSweep = schedules.task({
  id: "sweep-expired-uploads",
  maxDuration: CRON_MAX_DURATION_SEC,
  cron: "15 * * * *",
  run: async () => {
    const now = new Date();
    const startedAt = Date.now();
    const withinBudget = () =>
      withinSweepBudget(startedAt, CRON_MAX_DURATION_SEC);

    let swept = 0;
    let failed = 0;
    // Keyset: a row whose cleanup fails stays, and must not be re-read forever.
    let cursor: { expiresAt: Date; id: string } | null = null;
    while (withinBudget()) {
      const after: { expiresAt: Date; id: string } | null = cursor;
      const batch: ExpiredUpload[] = await db
        .select({
          id: Upload.id,
          organizationId: Upload.organizationId,
          key: Upload.key,
          multipartId: Upload.multipartId,
          expiresAt: Upload.expiresAt,
          claimedAt: Upload.claimedAt,
          bucket: Upload.bucket,
          region: Upload.region,
          provider: Upload.provider,
          endpoint: Upload.endpoint,
          credentialId: Upload.credentialId,
          keyPrefix: Upload.keyPrefix,
          forcePathStyle: Upload.forcePathStyle,
        })
        .from(Upload)
        .where(
          and(
            // Unclaimed, or claimed by a sweep that died over an hour ago
            // (crashed/failed lease release must not strand until the 7d prune).
            or(
              isNull(Upload.claimedAt),
              lt(Upload.claimedAt, new Date(now.getTime() - CLAIM_LEASE_MS)),
            ),
            // Consumed rows keep claimedAt but can never lease again;
            // including them spins the sweep on an unleasable page.
            isNull(Upload.consumedAt),
            lt(Upload.expiresAt, now),
            after
              ? or(
                  gt(Upload.expiresAt, after.expiresAt),
                  and(
                    eq(Upload.expiresAt, after.expiresAt),
                    gt(Upload.id, after.id),
                  ),
                )
              : undefined,
          ),
        )
        .orderBy(Upload.expiresAt, Upload.id)
        .limit(BATCH_SIZE);
      if (batch.length === 0) break;
      for (const upload of batch) {
        if (!withinBudget()) break;
        const lease = await beginSweepLease({
          id: upload.id,
          expiresBefore: now,
          expectedClaimedAt: upload.claimedAt,
        });
        if (!lease) {
          cursor = { expiresAt: upload.expiresAt, id: upload.id };
          continue;
        }
        try {
          const target = fromFields(upload);
          const s3 = await getOrgS3(upload.organizationId, undefined, {
            target,
          });
          await discard(upload, s3, target);
          await db
            .delete(Upload)
            .where(and(eq(Upload.id, upload.id), eq(Upload.claimId, lease)));
          swept += 1;
        } catch (error) {
          failed += 1;
          await releaseSweepLease(upload.id, lease).catch(() => {});
          logger.warn("[upload-sweep] cleanup failed", {
            uploadId: upload.id,
            message: error instanceof Error ? error.message : String(error),
          });
        }
        cursor = { expiresAt: upload.expiresAt, id: upload.id };
      }
    }

    const cutoff = new Date(now.getTime() - CLAIMED_RETENTION_MS);
    let staleCursor: { claimedAt: Date; id: string } | null = null;
    let pruned = 0;
    while (withinBudget()) {
      const after: { claimedAt: Date; id: string } | null = staleCursor;
      const stale: StaleUpload[] = await db
        .select({
          id: Upload.id,
          organizationId: Upload.organizationId,
          key: Upload.key,
          multipartId: Upload.multipartId,
          bucket: Upload.bucket,
          region: Upload.region,
          provider: Upload.provider,
          endpoint: Upload.endpoint,
          credentialId: Upload.credentialId,
          keyPrefix: Upload.keyPrefix,
          forcePathStyle: Upload.forcePathStyle,
          claimedAt: Upload.claimedAt,
        })
        .from(Upload)
        .where(
          and(
            lt(Upload.claimedAt, cutoff),
            isNull(Upload.consumedAt),
            after
              ? or(
                  gt(Upload.claimedAt, after.claimedAt),
                  and(
                    eq(Upload.claimedAt, after.claimedAt),
                    gt(Upload.id, after.id),
                  ),
                )
              : undefined,
          ),
        )
        .orderBy(Upload.claimedAt, Upload.id)
        .limit(BATCH_SIZE);
      if (stale.length === 0) break;

      for (const upload of stale) {
        if (!withinBudget()) break;
        if (!upload.claimedAt) continue;
        const lease = await beginSweepLease({
          id: upload.id,
          expiresBefore: now,
          expectedClaimedAt: upload.claimedAt,
        });
        if (!lease) {
          staleCursor = { claimedAt: upload.claimedAt, id: upload.id };
          continue;
        }
        try {
          const target = fromFields(upload);
          const s3 = await getOrgS3(upload.organizationId, undefined, {
            target,
          });
          // Abort a still-open multipart too: deleting the row alone would
          // leak billed parts in the bucket.
          if (upload.multipartId) {
            await s3.client
              .send(
                new AbortMultipartUploadCommand({
                  Bucket: s3.config.bucket,
                  Key: upload.key,
                  UploadId: upload.multipartId,
                }),
              )
              .catch((error: unknown) => {
                const status = (
                  error as {
                    $metadata?:
                      { httpStatusCode?: number | undefined } | undefined;
                  }
                ).$metadata?.httpStatusCode;
                if (status !== 404) throw error;
              });
          }
          const cleaned = await deleteOrphanUpload({
            organizationId: upload.organizationId,
            key: upload.key,
            label: "abandoned upload claim",
            orgS3: s3,
            target,
          });
          if (cleaned) {
            await db
              .delete(Upload)
              .where(and(eq(Upload.id, upload.id), eq(Upload.claimId, lease)));
            pruned += 1;
          } else {
            await releaseSweepLease(upload.id, lease).catch(() => {});
          }
        } catch (error) {
          failed += 1;
          await releaseSweepLease(upload.id, lease).catch(() => {});
          logger.warn("[upload-sweep] stale prune failed", {
            uploadId: upload.id,
            message: error instanceof Error ? error.message : String(error),
          });
        }
        staleCursor = { claimedAt: upload.claimedAt, id: upload.id };
      }
    }

    const consumedPruned = await pruneConsumedUploads(now, withinBudget);

    logger.info("[upload-sweep] done", {
      swept,
      failed,
      pruned,
      consumedPruned,
    });
  },
});
