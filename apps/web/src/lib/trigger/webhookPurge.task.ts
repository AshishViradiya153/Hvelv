import "server-only";

import { logger, schedules } from "@trigger.dev/sdk/v3";

import { and, asc, db, inArray, isNotNull, lt } from "@hvelv/db";
import {
  StripeEvent,
  WebhookDelivery,
  WebhookEndpoint,
  WebhookOutbox,
} from "@hvelv/db/schema";

import { WEBHOOK_SECRET_OVERLAP_MS } from "@/lib/webhooks/signingKeys";

import { purgeInBatches } from "./utils/keysetSweep";

const PURGE_MAX_DURATION_SEC = 10 * 60;
const DELIVERY_RETENTION_MS = 90 * 24 * 60 * 60 * 1000;
// Payloads live as long as their deliveries, so Retry always works.
const RELAYED_RETENTION_MS = DELIVERY_RETENTION_MS;
// Must be purged here: the sweep never touches dead-lettered rows.
const DEAD_LETTERED_RETENTION_MS = DELIVERY_RETENTION_MS;
const STRIPE_EVENT_RETENTION_MS = 90 * 24 * 60 * 60 * 1000;
const PURGE_BATCH_SIZE = 500;

// Cron expressions run in UTC (Trigger.dev default).
export const webhookPurge = schedules.task({
  id: "webhook-purge",
  maxDuration: PURGE_MAX_DURATION_SEC,
  cron: "0 4 * * *",
  run: async () => {
    const startedAt = Date.now();
    const withinBudget = () =>
      Date.now() - startedAt < (PURGE_MAX_DURATION_SEC - 30) * 1000;
    const purgeArgs = { batchSize: PURGE_BATCH_SIZE, withinBudget };

    const purged = await purgeInBatches({
      ...purgeArgs,
      selectIds: async () =>
        (
          await db
            .select({ id: WebhookOutbox.id })
            .from(WebhookOutbox)
            .where(
              lt(
                WebhookOutbox.relayedAt,
                new Date(Date.now() - RELAYED_RETENTION_MS),
              ),
            )
            .orderBy(asc(WebhookOutbox.relayedAt))
            .limit(PURGE_BATCH_SIZE)
        ).map((row) => row.id),
      deleteIds: async (ids) =>
        (
          await db
            .delete(WebhookOutbox)
            .where(
              and(
                inArray(WebhookOutbox.id, ids),
                // Re-check the select predicate: relayedAt is set once at relay
                // time and never changes afterwards.
                lt(
                  WebhookOutbox.relayedAt,
                  new Date(Date.now() - RELAYED_RETENTION_MS),
                ),
              ),
            )
            .returning({ id: WebhookOutbox.id })
        ).length,
    });

    const purgedDeadLettered = await purgeInBatches({
      ...purgeArgs,
      selectIds: async () =>
        (
          await db
            .select({ id: WebhookOutbox.id })
            .from(WebhookOutbox)
            .where(
              lt(
                WebhookOutbox.deadLetteredAt,
                new Date(Date.now() - DEAD_LETTERED_RETENTION_MS),
              ),
            )
            .orderBy(asc(WebhookOutbox.deadLetteredAt))
            .limit(PURGE_BATCH_SIZE)
        ).map((row) => row.id),
      deleteIds: async (ids) =>
        (
          await db
            .delete(WebhookOutbox)
            .where(
              and(
                inArray(WebhookOutbox.id, ids),
                lt(
                  WebhookOutbox.deadLetteredAt,
                  new Date(Date.now() - DEAD_LETTERED_RETENTION_MS),
                ),
              ),
            )
            .returning({ id: WebhookOutbox.id })
        ).length,
    });

    const purgedDeliveries = await purgeInBatches({
      ...purgeArgs,
      selectIds: async () =>
        (
          await db
            .select({ id: WebhookDelivery.id })
            .from(WebhookDelivery)
            .where(
              and(
                lt(
                  WebhookDelivery.createdAt,
                  new Date(Date.now() - DELIVERY_RETENTION_MS),
                ),
                inArray(WebhookDelivery.status, ["succeeded", "failed"]),
              ),
            )
            .orderBy(asc(WebhookDelivery.createdAt))
            .limit(PURGE_BATCH_SIZE)
        ).map((row) => row.id),
      deleteIds: async (ids) =>
        (
          await db
            .delete(WebhookDelivery)
            .where(
              and(
                inArray(WebhookDelivery.id, ids),
                inArray(WebhookDelivery.status, ["succeeded", "failed"]),
              ),
            )
            .returning({ id: WebhookDelivery.id })
        ).length,
    });

    const purgedStripeEvents = await purgeInBatches({
      ...purgeArgs,
      selectIds: async () =>
        (
          await db
            .select({ id: StripeEvent.id })
            .from(StripeEvent)
            .where(
              and(
                isNotNull(StripeEvent.handledAt),
                lt(
                  StripeEvent.handledAt,
                  new Date(Date.now() - STRIPE_EVENT_RETENTION_MS),
                ),
              ),
            )
            .orderBy(asc(StripeEvent.handledAt))
            .limit(PURGE_BATCH_SIZE)
        ).map((row) => row.id),
      deleteIds: async (ids) =>
        (
          await db
            .delete(StripeEvent)
            .where(inArray(StripeEvent.id, ids))
            .returning({ id: StripeEvent.id })
        ).length,
    });

    // The old secret is unused once the rotation overlap ends. Batched and
    // budget-gated like the deletes above (was one unbounded UPDATE).
    const clearedSecrets = await purgeInBatches({
      ...purgeArgs,
      selectIds: async () =>
        (
          await db
            .select({ id: WebhookEndpoint.id })
            .from(WebhookEndpoint)
            .where(
              and(
                isNotNull(WebhookEndpoint.previousSecret),
                lt(
                  WebhookEndpoint.secretRotatedAt,
                  // Keep a margin so a cron tick cannot clear the previous secret
                  // microseconds before a delivery still inside the overlap window.
                  new Date(Date.now() - WEBHOOK_SECRET_OVERLAP_MS - 5 * 60_000),
                ),
              ),
            )
            .limit(PURGE_BATCH_SIZE)
        ).map((row) => row.id),
      deleteIds: async (ids) =>
        (
          await db
            .update(WebhookEndpoint)
            .set({ previousSecret: null })
            .where(
              and(
                inArray(WebhookEndpoint.id, ids),
                isNotNull(WebhookEndpoint.previousSecret),
                // Re-check the overlap predicate: a rotation landing
                // between select and update must keep its fresh secret.
                lt(
                  WebhookEndpoint.secretRotatedAt,
                  new Date(Date.now() - WEBHOOK_SECRET_OVERLAP_MS - 5 * 60_000),
                ),
              ),
            )
            .returning({ id: WebhookEndpoint.id })
        ).length,
    });

    logger.info("[webhook-purge] done", {
      clearedSecrets,
      purged,
      purgedDeadLettered,
      purgedDeliveries,
      purgedStripeEvents,
    });
    return {
      clearedSecrets,
      purged,
      purgedDeadLettered,
      purgedDeliveries,
      purgedStripeEvents,
    };
  },
});
