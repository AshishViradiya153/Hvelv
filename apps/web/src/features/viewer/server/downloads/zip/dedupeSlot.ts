import "server-only";

import { and, db, eq, inArray, isNotNull, ne } from "@hvelv/db";
import type { BulkDownloadArchiveStatus } from "@hvelv/db/enums";
import { BulkDownloadArchive } from "@hvelv/db/schema";

import { andAll } from "@/lib/db/sqlPredicates";

import { decideDedupeSlot, type ReuseCandidate } from "./reuse";

/** Statuses covered by BulkDownloadArchive_live_dedupeKey_idx. */
export const DEDUPE_SLOT_STATUSES = [
  "QUEUED",
  "RUNNING",
  "CANCELLING",
  "COMPLETED",
] as const;

export type DedupeSlotRow = Omit<ReuseCandidate, "status"> & {
  id: string;
  status: BulkDownloadArchiveStatus;
};

/** The row occupying the (organizationId, dedupeKey) slot, if any. */
export function findDedupeSlot(args: {
  organizationId: string;
  dedupeKey: string;
  excludeId?: string | undefined;
}): Promise<DedupeSlotRow | undefined> {
  const { organizationId, dedupeKey, excludeId } = args;
  return db.query.BulkDownloadArchive.findFirst({
    columns: {
      id: true,
      status: true,
      updatedAt: true,
      artifactExpiresAt: true,
      accessExpiresAt: true,
    },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.organizationId, organizationId),
          eq(t.dedupeKey, dedupeKey),
          inArray(t.status, [...DEDUPE_SLOT_STATUSES]),
          ...(excludeId ? [ne(t.id, excludeId)] : []),
        ),
    },
    orderBy: { createdAt: "desc", id: "desc" },
  });
}

/** Release a dead holder's slot. The CAS on the observed updatedAt keeps a
 *  row that became usable after the read from losing its key. */
export async function releaseDedupeSlot(row: DedupeSlotRow): Promise<boolean> {
  const released = await db
    .update(BulkDownloadArchive)
    .set({ dedupeKey: null })
    .where(
      and(
        eq(BulkDownloadArchive.id, row.id),
        eq(BulkDownloadArchive.updatedAt, row.updatedAt),
        inArray(BulkDownloadArchive.status, [...DEDUPE_SLOT_STATUSES]),
        isNotNull(BulkDownloadArchive.dedupeKey),
      ),
    )
    .returning({ id: BulkDownloadArchive.id });
  return released.length > 0;
}

/** Before a retried FAILED row re-enters the live set: a usable owner already
 *  serves the export (return false), a dead owner is released so the retry can
 *  take over. A free slot is claimable. */
export async function settleRetryDedupeSlot(args: {
  jobId: string;
  organizationId: string;
}): Promise<boolean> {
  const row = await db.query.BulkDownloadArchive.findFirst({
    columns: { dedupeKey: true },
    where: { id: args.jobId, organizationId: args.organizationId },
  });
  if (!row?.dedupeKey) return true;
  const holder = await findDedupeSlot({
    organizationId: args.organizationId,
    dedupeKey: row.dedupeKey,
    excludeId: args.jobId,
  });
  if (!holder) return true;
  if (decideDedupeSlot(holder) === "reuse") return false;
  await releaseDedupeSlot(holder);
  return true;
}
