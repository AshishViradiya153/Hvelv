import "server-only";

import { logger, schedules } from "@trigger.dev/sdk/v3";

import { and, asc, db, eq, inArray, lt } from "@hvelv/db";
import { Invitation } from "@hvelv/db/schema";

import { queueSeatQuantitySync } from "@/lib/trigger/queueSeatQuantitySync";
import { withinSweepBudget } from "@/lib/trigger/utils/sweepDeadline";

const CRON_MAX_DURATION_SEC = 5 * 60;
const BATCH_SIZE = 1000;

/** Expire lapsed pending invitations in batches; seat-syncs affected orgs. */
export const invitationExpirySweep = schedules.task({
  id: "invitation-expiry-sweep",
  maxDuration: CRON_MAX_DURATION_SEC,
  cron: "*/30 * * * *",
  run: async () => {
    const startedAt = Date.now();
    const affectedOrgs = new Set<string>();
    let total = 0;

    for (;;) {
      if (!withinSweepBudget(startedAt, CRON_MAX_DURATION_SEC)) break;
      const batch = await db
        .select({
          id: Invitation.id,
          organizationId: Invitation.organizationId,
        })
        .from(Invitation)
        .where(
          and(
            eq(Invitation.status, "pending"),
            lt(Invitation.expiresAt, new Date()),
          ),
        )
        .orderBy(asc(Invitation.expiresAt), asc(Invitation.id))
        .limit(BATCH_SIZE);
      if (batch.length === 0) break;
      await db
        .update(Invitation)
        .set({ status: "expired" })
        .where(
          and(
            inArray(
              Invitation.id,
              batch.map((row) => row.id),
            ),
            eq(Invitation.status, "pending"),
          ),
        );
      for (const row of batch) affectedOrgs.add(row.organizationId);
      total += batch.length;
      if (batch.length < BATCH_SIZE) break;
    }

    for (const organizationId of affectedOrgs) {
      if (!withinSweepBudget(startedAt, CRON_MAX_DURATION_SEC)) break;
      await queueSeatQuantitySync(organizationId).catch((error: unknown) =>
        logger.error("Seat sync after invitation expiry failed", {
          organizationId,
          error: error instanceof Error ? error.message : String(error),
        }),
      );
    }

    if (total > 0) {
      logger.info("Expired pending invitations", {
        count: total,
        organizations: affectedOrgs.size,
      });
    }
    return { expired: total, organizations: affectedOrgs.size };
  },
});
