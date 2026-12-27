import "server-only";

import { and, db, eq, gt, isNull, or, sql } from "@hvelv/db";
import { BulkDownloadArchive } from "@hvelv/db/schema";

/** Claim a ready archive for signing: the counter is bumped only while the row
 *  is still COMPLETED, unrevoked and inside both windows. False means a revoke
 *  or expiry landed between the caller's load and signing. */
export async function claimArchiveDownload(args: {
  id: string;
  now: Date;
}): Promise<boolean> {
  const counted = await db
    .update(BulkDownloadArchive)
    .set({
      downloadCount: sql`COALESCE(${BulkDownloadArchive.downloadCount}, 0) + 1`,
      lastDownloadedAt: args.now,
      updatedAt: args.now,
    })
    .where(
      and(
        eq(BulkDownloadArchive.id, args.id),
        eq(BulkDownloadArchive.status, "COMPLETED"),
        isNull(BulkDownloadArchive.revokedAt),
        or(
          isNull(BulkDownloadArchive.artifactExpiresAt),
          gt(BulkDownloadArchive.artifactExpiresAt, args.now),
        ),
        or(
          isNull(BulkDownloadArchive.accessExpiresAt),
          gt(BulkDownloadArchive.accessExpiresAt, args.now),
        ),
      ),
    )
    .returning({ id: BulkDownloadArchive.id });
  return counted.length > 0;
}
