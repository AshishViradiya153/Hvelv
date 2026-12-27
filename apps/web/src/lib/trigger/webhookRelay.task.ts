import "server-only";

import { logger, task } from "@trigger.dev/sdk/v3";
import { nanoid } from "nanoid";

import { and, db, eq, sql } from "@hvelv/db";
import { WebhookDelivery, WebhookOutbox } from "@hvelv/db/schema";

import { notifyDeadLettered } from "@/features/notifications/server/emitters/org/system";
import { triggerRegionFromOrg } from "@/lib/trigger/utils/status";
import {
  dispatchDeliveries,
  workspaceFromOutbox,
} from "@/lib/webhooks/deliver";
import { relayClaimableWhere } from "@/lib/webhooks/relayClaim";

const RELAY_CHUNK_SIZE = 20;
const CLAIM_TTL_MS = 5 * 60 * 1000;
const RELAY_MAX_DURATION_SEC = 60;
// Sweep re-triggers × Trigger.dev retries; after this the row is dead-lettered.
const MAX_RELAY_ATTEMPTS = 12;

export function shouldDeadLetterClaim(claimedAttempts: number): boolean {
  return claimedAttempts > MAX_RELAY_ATTEMPTS;
}

export function shouldDeadLetterFailure(claimedAttempts: number): boolean {
  return claimedAttempts >= MAX_RELAY_ATTEMPTS;
}

export type WebhookRelayTaskPayload = {
  outboxId: string;
  organizationId: string;
  /** The sweep's claim on this row, handed over to this run. */
  sweepClaimId?: string | undefined;
};

async function markRelayed(outboxId: string, claimId: string): Promise<void> {
  await db
    .update(WebhookOutbox)
    .set({ relayedAt: new Date(), claimedBy: null, claimedUntil: null })
    .where(
      and(eq(WebhookOutbox.id, outboxId), eq(WebhookOutbox.claimedBy, claimId)),
    );
}

async function releaseClaim(outboxId: string, claimId: string): Promise<void> {
  // Release immediately instead of waiting out the TTL, or our own retry sees our
  // stale claim and bails as already_claimed.
  try {
    await db
      .update(WebhookOutbox)
      .set({ claimedBy: null, claimedUntil: null })
      .where(
        and(
          eq(WebhookOutbox.id, outboxId),
          eq(WebhookOutbox.claimedBy, claimId),
        ),
      );
  } catch (error) {
    logger.error("Webhook relay claim release failed", {
      outboxId,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

/** Poison rows exhaust relay attempts: dead-letter instead of re-triggering
 * every sweeper pass forever, and tell the org once. */
async function deadLetterRow(
  row: {
    id: string;
    organizationId: string;
    eventId: string;
    eventName: string;
  },
  claimId: string,
  attempts: number,
): Promise<void> {
  try {
    await db
      .update(WebhookOutbox)
      .set({
        deadLetteredAt: new Date(),
        claimedBy: null,
        claimedUntil: null,
      })
      .where(
        and(eq(WebhookOutbox.id, row.id), eq(WebhookOutbox.claimedBy, claimId)),
      );
    // Rows inserted before the trigger failed have no run behind them;
    // close them so they show as failed and can be retried by hand.
    await db
      .update(WebhookDelivery)
      .set({ status: "failed", lastError: "Relay gave up on this event" })
      .where(
        and(
          eq(WebhookDelivery.eventId, row.eventId),
          eq(WebhookDelivery.organizationId, row.organizationId),
          eq(WebhookDelivery.status, "pending"),
        ),
      );
    logger.error("Webhook outbox row dead-lettered", {
      outboxId: row.id,
      organizationId: row.organizationId,
      attempts,
    });
    const dayStart = new Date();
    dayStart.setUTCHours(0, 0, 0, 0);
    const countRows = await db
      .select({ value: sql<number>`count(*)::int` })
      .from(WebhookOutbox)
      .where(
        and(
          eq(WebhookOutbox.organizationId, row.organizationId),
          eq(WebhookOutbox.eventName, row.eventName),
          sql`${WebhookOutbox.deadLetteredAt} >= ${dayStart}`,
        ),
      );
    await notifyDeadLettered(row.organizationId, countRows[0]?.value ?? 1, [
      row.eventName,
    ]).catch((notifyError: unknown) => {
      logger.error("Webhook outbox dead-letter notify failed", {
        outboxId: row.id,
        error:
          notifyError instanceof Error
            ? notifyError.message
            : String(notifyError),
      });
    });
  } catch (deadLetterError) {
    logger.error("Webhook outbox dead-letter mark failed", {
      outboxId: row.id,
      error:
        deadLetterError instanceof Error
          ? deadLetterError.message
          : String(deadLetterError),
    });
  }
}

export const webhookRelay = task({
  id: "webhook-relay",
  maxDuration: RELAY_MAX_DURATION_SEC,
  retry: { maxAttempts: 3 },
  run: async (payload: WebhookRelayTaskPayload) => {
    const deadlineMs = Date.now() + (RELAY_MAX_DURATION_SEC - 10) * 1000;
    const row = await db.query.WebhookOutbox.findFirst({
      where: {
        id: payload.outboxId,
        organizationId: payload.organizationId,
      },
    });
    if (!row) {
      logger.warn("Webhook outbox row not found", {
        outboxId: payload.outboxId,
      });
      return { skipped: true as const, reason: "outbox_not_found" as const };
    }
    if (row.relayedAt) {
      return { skipped: true as const, reason: "already_relayed" as const };
    }
    if (row.deadLetteredAt) {
      return { skipped: true as const, reason: "dead_lettered" as const };
    }

    // Crash-safe claim: exactly one relay fans out, direct or via sweeper.
    const claimId = `relay_${nanoid(12)}`;
    const claimedUntil = new Date(Date.now() + CLAIM_TTL_MS);
    const claimed = await db
      .update(WebhookOutbox)
      .set({
        claimedBy: claimId,
        claimedUntil,
        attempts: sql`${WebhookOutbox.attempts} + 1`,
      })
      .where(
        relayClaimableWhere({
          outboxId: row.id,
          now: new Date(),
          sweepClaimId: payload.sweepClaimId,
        }),
      )
      .returning({ id: WebhookOutbox.id, attempts: WebhookOutbox.attempts });
    if (claimed.length === 0) {
      return { skipped: true as const, reason: "already_claimed" as const };
    }
    const claimedAttempts = claimed[0]?.attempts ?? 1;
    // Past the limit, earlier runs died before their catch could dead-letter.
    if (shouldDeadLetterClaim(claimedAttempts)) {
      await deadLetterRow(row, claimId, claimedAttempts);
      return { skipped: true as const, reason: "dead_lettered" as const };
    }

    try {
      const matchedWebhookIds = row.matchedWebhookIds ?? [];
      const endpoints =
        matchedWebhookIds.length === 0
          ? []
          : await db.query.WebhookEndpoint.findMany({
              columns: {
                id: true,
                disabledAt: true,
                targetUrl: true,
                apiVersion: true,
              },
              where: {
                organizationId: row.organizationId,
                id: { in: matchedWebhookIds },
              },
            });
      // Disabled endpoints are kept: dispatchDeliveries parks them as
      // `paused` rows (replayable after re-enable) instead of dropping.

      if (endpoints.length === 0) {
        await markRelayed(row.id, claimId);
        return { skipped: true as const, reason: "no_endpoints" as const };
      }

      const organization = await db.query.Organization.findFirst({
        columns: { metadata: true, slug: true, name: true },
        where: { id: row.organizationId },
      });
      const region = triggerRegionFromOrg(organization?.metadata ?? null);

      const workspace = workspaceFromOutbox(
        row,
        organization
          ? { slug: organization.slug, name: organization.name }
          : null,
      );
      const event = {
        eventId: row.eventId,
        eventName: row.eventName,
        occurredAt: row.occurredAt,
        record: row.record,
        workspace,
        userId: row.userId ?? undefined,
        updatedFields: row.updatedFields ?? undefined,
      };

      for (let i = 0; i < endpoints.length; i += RELAY_CHUNK_SIZE) {
        if (Date.now() >= deadlineMs) {
          await releaseClaim(row.id, claimId);
          return { ok: true as const, deliveries: i, partial: true as const };
        }
        await dispatchDeliveries({
          organizationId: row.organizationId,
          endpoints: endpoints.slice(i, i + RELAY_CHUNK_SIZE),
          event,
          region,
        });
      }

      await markRelayed(row.id, claimId);
      return { ok: true as const, deliveries: endpoints.length };
    } catch (error) {
      if (shouldDeadLetterFailure(claimedAttempts)) {
        await deadLetterRow(row, claimId, claimedAttempts);
      } else {
        await releaseClaim(row.id, claimId);
      }
      throw error;
    }
  },
});
