import "server-only";

import { and, asc, db, eq, gt, isNotNull, isNull, or, sql } from "@hvelv/db";
import { View } from "@hvelv/db/schema";

import { verifiedViewCondition } from "@/lib/db/viewScope";

import { settleVerification, writeVerificationGrants } from "./grant";

const BATCH_SIZE = 500;

type OwedVisit = {
  viewId: string;
  organizationId: string | null;
  dataroomId: string | null;
  viewedAt: Date;
  proven: boolean;
};

/** Oldest owed visits first; keyset pagination so a LIMIT cannot starve later batches. */
async function owedVisits(
  after: { viewedAt: Date; id: string } | null,
): Promise<OwedVisit[]> {
  // The same rule the application reads: proven by the visit, or by the
  // contact behind it.
  const proven = sql<boolean>`(${verifiedViewCondition(View)})`;
  return db
    .select({
      viewId: View.id,
      organizationId: View.organizationId,
      dataroomId: View.dataRoomId,
      viewedAt: View.viewedAt,
      proven,
    })
    .from(View)
    .where(
      and(
        isNull(View.verificationSyncedAt),
        isNotNull(View.dataRoomId),
        after
          ? or(
              gt(View.viewedAt, after.viewedAt),
              and(eq(View.viewedAt, after.viewedAt), gt(View.id, after.id)),
            )
          : undefined,
      ),
    )
    .orderBy(asc(View.viewedAt), asc(View.id))
    .limit(BATCH_SIZE);
}

export type ReconcileSummary = {
  scanned: number;
  granted: number;
  settled: number;
};

/** Grant writes are idempotent; losing one makes "verified only" quietly return fewer rows. */
export async function reconcileVerificationGrants(
  options: {
    maxBatches?: number | undefined;
    shouldContinue?: (() => boolean) | undefined;
  } = {},
): Promise<ReconcileSummary> {
  const maxBatches = options.maxBatches ?? 20;
  const shouldContinue = options.shouldContinue ?? (() => true);
  let cursor: { viewedAt: Date; id: string } | null = null;
  let scanned = 0;
  let granted = 0;
  let settled = 0;

  for (let batch = 0; batch < maxBatches; batch++) {
    if (!shouldContinue()) break;
    const rows = await owedVisits(cursor);
    if (rows.length === 0) break;
    scanned += rows.length;

    // One pass: `includes` inside a filter would make the split quadratic in
    // the batch size.
    const toGrant: typeof rows = [];
    const toSettle: typeof rows = [];
    for (const row of rows) {
      const grantable =
        row.proven && row.dataroomId !== null && row.organizationId !== null;
      (grantable ? toGrant : toSettle).push(row);
    }

    if (toGrant.length > 0) {
      const written = await writeVerificationGrants(
        toGrant.map((row) => ({
          viewId: row.viewId,
          organizationId: row.organizationId as string,
          dataroomId: row.dataroomId as string,
          viewedAt: row.viewedAt,
        })),
      );
      if (written) granted += toGrant.length;
    }
    if (toSettle.length > 0) {
      await settleVerification(toSettle.map((row) => row.viewId));
      settled += toSettle.length;
    }

    const last = rows.at(-1);
    if (!last) break;
    cursor = { viewedAt: last.viewedAt, id: last.viewId };
  }

  return { scanned, granted, settled };
}
