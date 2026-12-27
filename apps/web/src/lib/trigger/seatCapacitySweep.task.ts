import { seatCountsBatchTx } from "@/features/billing/server/subscriptions/seatCounts";
import { computeTargetExtraSeats } from "@/features/billing/shared/subscriptions/seatTarget";
import { notifySeatLimit } from "@/features/notifications/server/emitters/org/billing";
import { emit } from "@/features/notifications/server/emitters/run";

import "server-only";

import { logger, schedules } from "@trigger.dev/sdk/v3";

import { db } from "@hvelv/db";

import { withinSweepBudget } from "@/lib/trigger/utils/sweepDeadline";

import { queueSeatQuantitySync } from "./queueSeatQuantitySync";

const CRON_MAX_DURATION_SEC = 5 * 60;
const BATCH_SIZE = 200;
const MAX_RECONCILES_PER_RUN = 50;
export const seatCapacitySweep = schedules.task({
  id: "seat-capacity-sweep",
  maxDuration: CRON_MAX_DURATION_SEC,
  cron: "0 9 * * *",
  run: async () => {
    const startedAt = Date.now();
    const withinBudget = () =>
      withinSweepBudget(startedAt, CRON_MAX_DURATION_SEC);
    let warned = 0;
    let reconciled = 0;
    let scanned = 0;
    let cursor: string | undefined;
    // Rotate scan direction daily so the reconcile cap cannot starve the
    // tail org ids forever; cursor advances per processed item.
    const descending = new Date().getUTCDate() % 2 === 0;
    // Keyset pagination: an unordered slice would revisit the same rows.
    for (;;) {
      if (!withinBudget()) break;
      const subs = await db.query.OrgSubscription.findMany({
        columns: {
          organizationId: true,
          included: true,
          cancelAtEnd: true,
        },
        limit: BATCH_SIZE,
        orderBy: { organizationId: descending ? "desc" : "asc" },
        ...(cursor
          ? {
              where: {
                organizationId: descending ? { lt: cursor } : { gt: cursor },
              },
            }
          : {}),
      });
      if (subs.length === 0) break;
      const countsByOrg = await seatCountsBatchTx(
        db,
        subs.map((s) => s.organizationId),
      );
      for (const sub of subs) {
        if (!withinBudget()) break;
        cursor = sub.organizationId;
        scanned += 1;
        const counts = countsByOrg.get(sub.organizationId);
        if (
          !counts ||
          (counts.status !== "active" && counts.status !== "trialing") ||
          sub.cancelAtEnd
        ) {
          continue;
        }
        // Heal under-provisioned quantities left by a lost member-add
        // enqueue. Surplus is never reclaimed here: it is indistinguishable
        // from a deliberate AddSeats purchase, and reductions only credit.
        const targetExtra = computeTargetExtraSeats({
          included: sub.included,
          members: counts.members,
          pendingInvites: counts.pendingInvites,
        });
        if (
          counts.seats < sub.included + targetExtra &&
          reconciled < MAX_RECONCILES_PER_RUN
        ) {
          await queueSeatQuantitySync(sub.organizationId);
          reconciled += 1;
        }
        if (counts.members < counts.seats) continue;
        const ok = await emit(`seat:limit:${sub.organizationId}`, () =>
          notifySeatLimit(sub.organizationId, {
            seats: counts.seats,
            used: counts.members,
          }),
        );
        if (ok) warned += 1;
      }
      if (subs.length < BATCH_SIZE) break;
    }
    logger.info("[seat-capacity-sweep] Completed", {
      warned,
      reconciled,
      scanned,
    });
    return { warned, reconciled, scanned };
  },
});
