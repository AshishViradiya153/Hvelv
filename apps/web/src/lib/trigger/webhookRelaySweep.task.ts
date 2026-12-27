/* @license Enterprise */

import "server-only";

import { logger, schedules, tasks } from "@trigger.dev/sdk/v3";
import { nanoid } from "nanoid";

import { and, asc, db, inArray, isNull, lt, lte, or } from "@hvelv/db";
import { WebhookOutbox } from "@hvelv/db/schema";

import type { webhookRelay } from "@/lib/trigger/webhookRelay.task";
import { sweepStuckDeliveries } from "@/lib/webhooks/deliver";
import { sweepAutoDisableEndpoints } from "@/lib/webhooks/endpointHealth";

const SWEEP_MAX_DURATION_SEC = 5 * 60;
const SWEEP_MIN_AGE_MS = 90 * 1000;
const SWEEP_BATCH_SIZE = 100;

// Cron expressions run in UTC (Trigger.dev default).
export const webhookRelaySweep = schedules.task({
  id: "webhook-relay-sweep",
  maxDuration: SWEEP_MAX_DURATION_SEC,
  cron: "*/10 * * * *",
  run: async () => {
    const startedAt = Date.now();
    const deadline = startedAt + (SWEEP_MAX_DURATION_SEC - 15) * 1000;
    await sweepAutoDisableEndpoints().catch((error: unknown) => {
      logger.error("webhook auto-disable sweep failed", {
        error: error instanceof Error ? error.message : String(error),
      });
    });
    await sweepStuckDeliveries()
      .then((count) => {
        if (count > 0) {
          logger.info("webhook delivery sweep re-triggered stuck deliveries", {
            count,
          });
        }
      })
      .catch((error: unknown) => {
        logger.error("webhook delivery sweep failed", {
          error: error instanceof Error ? error.message : String(error),
        });
      });
    let candidates = 0;
    let triggered = 0;
    let failed = 0;
    let backlogged = false;

    for (;;) {
      if (Date.now() >= deadline) {
        backlogged = true;
        break;
      }
      const cutoff = new Date(Date.now() - SWEEP_MIN_AGE_MS);
      const eligible = and(
        isNull(WebhookOutbox.relayedAt),
        isNull(WebhookOutbox.deadLetteredAt),
        lt(WebhookOutbox.createdAt, cutoff),
        or(
          isNull(WebhookOutbox.claimedUntil),
          lte(WebhookOutbox.claimedUntil, new Date()),
        ),
      );
      const candidatesRows = await db
        .select({ id: WebhookOutbox.id })
        .from(WebhookOutbox)
        .where(eligible)
        .orderBy(asc(WebhookOutbox.createdAt))
        .limit(SWEEP_BATCH_SIZE);

      if (candidatesRows.length === 0) break;

      // Claim before triggering so the next pass skips these rows and a
      // failed batch leaves them claimed (15m backoff), not re-triggered.
      const claimId = `sweep_${nanoid(12)}`;
      const claimed = await db
        .update(WebhookOutbox)
        .set({
          claimedBy: claimId,
          claimedUntil: new Date(Date.now() + 15 * 60 * 1000),
        })
        .where(
          and(
            inArray(
              WebhookOutbox.id,
              candidatesRows.map((row) => row.id),
            ),
            isNull(WebhookOutbox.relayedAt),
            isNull(WebhookOutbox.deadLetteredAt),
            or(
              isNull(WebhookOutbox.claimedUntil),
              lte(WebhookOutbox.claimedUntil, new Date()),
            ),
          ),
        )
        .returning({
          id: WebhookOutbox.id,
          organizationId: WebhookOutbox.organizationId,
        });

      if (claimed.length === 0) break;
      const rows = claimed;
      candidates += rows.length;

      try {
        await tasks.batchTrigger<typeof webhookRelay>(
          "webhook-relay",
          rows.map((row) => ({
            payload: {
              outboxId: row.id,
              organizationId: row.organizationId,
              sweepClaimId: claimId,
            },
            options: {
              idempotencyKey: `webhook-relay:${row.id}`,
              idempotencyKeyTTL: "15m",
            },
          })),
        );
        triggered += rows.length;
      } catch (error) {
        failed += rows.length;
        logger.error("Webhook relay sweep batch trigger failed", {
          count: rows.length,
          outboxIds: rows.slice(0, 10).map((row) => row.id),
          error: error instanceof Error ? error.message : String(error),
        });
      }

      if (rows.length < SWEEP_BATCH_SIZE) break;
    }

    if (candidates > 0 || backlogged) {
      logger.info("[webhook-relay-sweep] done", {
        candidates,
        triggered,
        failed,
        backlogged,
      });
    }

    return { candidates, triggered, failed, backlogged };
  },
});
