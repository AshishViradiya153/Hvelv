import "server-only";

import { and, db, eq, isNotNull, lte } from "@hvelv/db";
import { BulkDownloadArchive, effectiveDownloadExpiry } from "@hvelv/db/schema";

import { keysetCursorCondition } from "@/lib/trigger/utils/keysetSweep";

/** The expiry readers gate on: artifact, then access, then the default TTL
 *  from creation (legacy rows would leak forever otherwise). Shared with the
 *  (status, expiry, id) index so the planner can serve the keyset. */
const effectiveArtifactExpiry = effectiveDownloadExpiry(BulkDownloadArchive);

/** Expiry pass batch query, aligned with the (status, expiry, id) index. */
export function expirySweepBatch(args: {
  now: Date;
  cursor: { at: Date; id: string } | null;
  limit: number;
}) {
  return db
    .select({
      id: BulkDownloadArchive.id,
      at: effectiveArtifactExpiry,
      organizationId: BulkDownloadArchive.organizationId,
      dataroomId: BulkDownloadArchive.dataroomId,
      exportTitle: BulkDownloadArchive.exportTitle,
      zipKey: BulkDownloadArchive.zipKey,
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
        eq(BulkDownloadArchive.status, "COMPLETED"),
        lte(effectiveArtifactExpiry, args.now),
        isNotNull(BulkDownloadArchive.zipKey),
        keysetCursorCondition(
          effectiveArtifactExpiry,
          BulkDownloadArchive.id,
          args.cursor,
        ),
      ),
    )
    .orderBy(effectiveArtifactExpiry, BulkDownloadArchive.id)
    .limit(args.limit);
}

/** Claim one snapshot row before deleting its artifact. The CAS re-checks the
 *  expiry so an extend committed after the snapshot wins and the ZIP survives. */
export async function claimExpiredArchive(
  row: { id: string },
  now: Date,
): Promise<boolean> {
  const claimed = await db
    .update(BulkDownloadArchive)
    .set({ status: "EXPIRED", updatedAt: new Date() })
    .where(
      and(
        eq(BulkDownloadArchive.id, row.id),
        eq(BulkDownloadArchive.status, "COMPLETED"),
        lte(effectiveArtifactExpiry, now),
      ),
    )
    .returning({ id: BulkDownloadArchive.id });
  return claimed.length > 0;
}
