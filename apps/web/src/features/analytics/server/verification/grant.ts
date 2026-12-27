import "server-only";

import { waitUntil } from "@vercel/functions";

import { db, inArray } from "@hvelv/db";
import { View } from "@hvelv/db/schema";

import { chunkArray } from "@/lib/async/mapWithConcurrency";
import { isTinybirdAnalyticsEnabled } from "@/lib/tinybird/client";
import { recordViewerVerification } from "@/lib/tinybird/recordViewerVerification";
import { formatDateForTinybird } from "@/lib/utils/text/format";

/** A proven contact can carry many earlier visits. */
const GRANT_BATCH_SIZE = 500;

export type VerificationGrant = {
  viewId: string;
  organizationId: string;
  dataroomId: string;
  viewedAt: Date;
};

/** Mark "reached" when there is nothing to write so the sweep skips it; proven visits stay "owed". */
export function verificationLedger(input: {
  dataroomId?: string | null | undefined;
  verified: boolean;
}): Date | null {
  return input.dataroomId && input.verified ? null : new Date();
}

export function grantRoomVisit(view: {
  id: string;
  organizationId?: string | null | undefined;
  dataRoomId?: string | null | undefined;
  viewedAt: Date;
  verified: boolean;
}): void {
  if (!view.verified || !view.dataRoomId || !view.organizationId) return;
  grantVerification([
    {
      viewId: view.id,
      organizationId: view.organizationId,
      dataroomId: view.dataRoomId,
      viewedAt: view.viewedAt,
    },
  ]);
}

/** Grants land in Tinybird, so "verified only" covers the whole room, not URL-sized id lists. */
export async function writeVerificationGrants(
  grants: VerificationGrant[],
): Promise<boolean> {
  let written = true;
  for (const batch of chunkArray(grants, GRANT_BATCH_SIZE)) {
    if (!(await writeVerificationBatch(batch))) written = false;
  }
  return written;
}

async function writeVerificationBatch(
  grants: VerificationGrant[],
): Promise<boolean> {
  if (grants.length === 0) return true;

  const viewIds = grants.map((grant) => grant.viewId);
  const rows = grants.map((grant) => ({
    // A view gets one grant; the id is stable so a retry dedupes.
    id: `vf_${grant.viewId}`,
    viewId: grant.viewId,
    organizationId: grant.organizationId,
    dataroomId: grant.dataroomId,
    viewedAt: formatDateForTinybird(grant.viewedAt),
    time: formatDateForTinybird(new Date()),
  }));

  // Cleared first: a write that never lands must leave the visit owed, or
  // the reconcile sweep would never try again.
  await markOwed(viewIds);
  try {
    // Disabled Tinybird accepts-and-discards ingests; marking synced here would skip these visits
    // forever in the sweep. Leave them owed until analytics is enabled.
    if (!isTinybirdAnalyticsEnabled()) return false;
    await recordViewerVerification(rows);
  } catch (error) {
    console.error("Failed to record viewer verification:", error);
    return false;
  }
  await markSynced(viewIds);
  return true;
}

/** `waitUntil` keeps the write alive past a serverless suspend; the viewer never waits. */
function grantVerification(grants: VerificationGrant[]): void {
  if (grants.length === 0) return;
  waitUntil(
    writeVerificationGrants(grants).catch((error: unknown) => {
      console.error("Failed to write verification grants:", error);
    }),
  );
}

async function markOwed(viewIds: string[]): Promise<void> {
  if (viewIds.length === 0) return;
  await db
    .update(View)
    .set({ verificationSyncedAt: null })
    .where(inArray(View.id, viewIds));
}

async function markSynced(viewIds: string[]): Promise<void> {
  if (viewIds.length === 0) return;
  await db
    .update(View)
    .set({ verificationSyncedAt: new Date() })
    .where(inArray(View.id, viewIds));
}

/** The ledger was stale, not the visit: mark it reached with no grant; a later proof re-owes it. */
export async function settleVerification(viewIds: string[]): Promise<void> {
  await markSynced(viewIds);
}
