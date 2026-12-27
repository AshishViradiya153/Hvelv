import "server-only";

import { and, db, desc, eq, inArray, isNull, sql } from "@hvelv/db";
import { WebhookDelivery, WebhookOutbox } from "@hvelv/db/schema";

import { type ApiActor } from "@/features/auth/server";
import { assertFeatureAllowed } from "@/features/billing/server";
import { ApiError } from "@/lib/api/errors";
import {
  auditWebhookDeadLetterRequeued,
  auditWebhookDeliveryReplayed,
} from "@/lib/audit/webhookAudit";
import { workspaceFromOutbox } from "@/lib/webhooks/deliver";

import { findWebhook } from "./webhooksCrud";
import {
  assertEndpointEnabled,
  claimAndDispatchFailedDelivery,
} from "./webhooksDeliveries";
import {
  assertOrgScope,
  assertWebhookManager,
  orgContext,
} from "./webhooksShared";

/** Dead-lettered outbox rows for inspection (relay exhausted its attempts). */
export async function listDeadLetters(
  actor: ApiActor,
  limit = 50,
): Promise<
  Array<{
    outboxId: string;
    eventName: string;
    attempts: number;
    createdAt: Date;
  }>
> {
  assertOrgScope(actor);
  assertWebhookManager(actor);
  const rows = await db
    .select({
      outboxId: WebhookOutbox.id,
      eventName: WebhookOutbox.eventName,
      attempts: WebhookOutbox.attempts,
      createdAt: WebhookOutbox.createdAt,
    })
    .from(WebhookOutbox)
    .where(
      and(
        eq(WebhookOutbox.organizationId, actor.organizationId),
        sql`${WebhookOutbox.deadLetteredAt} IS NOT NULL`,
      ),
    )
    .orderBy(desc(WebhookOutbox.createdAt), desc(WebhookOutbox.id))
    .limit(Math.min(Math.max(limit, 1), 100));
  return rows;
}

/** Requeue a dead-lettered outbox row for another relay pass. */
export async function requeueDeadLetter(
  actor: ApiActor,
  outboxId: string,
): Promise<{ requeued: true }> {
  assertOrgScope(actor);
  assertWebhookManager(actor);
  await assertFeatureAllowed(
    actor.organizationId,
    "webhooks",
    "Webhooks require the Business+ plan. Upgrade to manage webhooks.",
  );
  const [row] = await db.transaction(async (tx) => {
    const updated = await tx
      .update(WebhookOutbox)
      .set({
        deadLetteredAt: null,
        claimedBy: null,
        claimedUntil: null,
        relayedAt: null,
        attempts: 0,
      })
      .where(
        and(
          eq(WebhookOutbox.id, outboxId),
          eq(WebhookOutbox.organizationId, actor.organizationId),
          sql`${WebhookOutbox.deadLetteredAt} IS NOT NULL`,
        ),
      )
      .returning({
        id: WebhookOutbox.id,
        eventId: WebhookOutbox.eventId,
        eventName: WebhookOutbox.eventName,
      });
    const [first] = updated;
    if (first) {
      // Reset failed pending rows or relay can never re-send. Attempts
      // stay monotonic: ledger attemptNo uniqueness depends on it.
      await tx
        .update(WebhookDelivery)
        .set({
          status: "pending",
          lastError: null,
          lastHttpStatus: null,
          lastAttemptAt: null,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(WebhookDelivery.eventId, first.eventId),
            eq(WebhookDelivery.organizationId, actor.organizationId),
            eq(WebhookDelivery.status, "failed"),
            isNull(WebhookDelivery.clearedAt),
          ),
        );
    }
    return updated;
  });
  if (!row) {
    throw new ApiError({ code: "not_found", message: "Dead letter not found" });
  }
  const { enqueueWebhooks } = await import("@/lib/webhooks/enqueue");
  enqueueWebhooks(actor.organizationId, {
    outboxId: row.id,
    eventName: row.eventName,
  });
  void auditWebhookDeadLetterRequeued({
    organizationId: actor.organizationId,
    actor,
    outboxId: row.id,
  });
  return { requeued: true as const };
}

/** Replay: re-dispatch failed deliveries in a window (deterministic ids; worker re-runs
 * non-succeeded rows only). */
export async function replayFailedDeliveries(
  actor: ApiActor,
  webhookId: string,
  range: { from: Date; to: Date; types?: string[] | undefined },
): Promise<{ replayed: number }> {
  assertOrgScope(actor);
  assertWebhookManager(actor);
  await assertFeatureAllowed(
    actor.organizationId,
    "webhooks",
    "Webhooks require the Business+ plan. Upgrade to manage webhooks.",
  );
  // Bound the scan: one replay covers at most 90 days (and 500 rows below).
  if (range.to.getTime() - range.from.getTime() > 90 * 24 * 60 * 60 * 1000) {
    throw new ApiError({
      code: "bad_request",
      message: "Replay window must be 90 days or less",
    });
  }
  const endpoint = await findWebhook(actor, webhookId);
  if (!endpoint) {
    throw new ApiError({ code: "not_found", message: "Webhook not found" });
  }
  const failed = await db
    .select({
      deliveryId: WebhookDelivery.deliveryId,
      eventId: WebhookDelivery.eventId,
      eventName: WebhookDelivery.eventName,
      occurredAt: WebhookOutbox.occurredAt,
      record: WebhookOutbox.record,
      userId: WebhookOutbox.userId,
      updatedFields: WebhookOutbox.updatedFields,
      workspaceSlug: WebhookOutbox.workspaceSlug,
      workspaceName: WebhookOutbox.workspaceName,
    })
    .from(WebhookDelivery)
    .innerJoin(
      WebhookOutbox,
      and(
        eq(WebhookDelivery.eventId, WebhookOutbox.eventId),
        eq(WebhookOutbox.organizationId, actor.organizationId),
      ),
    )
    .where(
      and(
        eq(WebhookDelivery.webhookId, webhookId),
        eq(WebhookDelivery.organizationId, actor.organizationId),
        eq(WebhookDelivery.status, "failed"),
        isNull(WebhookDelivery.clearedAt),
        sql`${WebhookDelivery.createdAt} >= ${range.from} AND ${WebhookDelivery.createdAt} <= ${range.to}`,
        range.types?.length
          ? inArray(WebhookDelivery.eventName, range.types)
          : undefined,
      ),
    )
    .orderBy(WebhookDelivery.createdAt)
    .limit(500);
  if (failed.length === 0) return { replayed: 0 };

  assertEndpointEnabled(endpoint);
  const { region, slug, name } = await orgContext(actor.organizationId);
  const nonce = `replay:${Date.now()}`;
  let replayed = 0;
  for (const row of failed) {
    // CAS inside the helper: rows claimed by concurrent runners are skipped.
    const claimedOk = await claimAndDispatchFailedDelivery({
      organizationId: actor.organizationId,
      endpoint: { id: webhookId, targetUrl: endpoint.targetUrl },
      deliveryId: row.deliveryId,
      dispatchNonce: nonce,
      event: {
        eventId: row.eventId,
        eventName: row.eventName,
        occurredAt: row.occurredAt,
        record: row.record,
        workspace: workspaceFromOutbox(
          row,
          slug && name ? { slug, name } : null,
        ),
        userId: row.userId ?? undefined,
        updatedFields: row.updatedFields ?? undefined,
      },
      region,
    });
    if (!claimedOk) continue;
    replayed += 1;
  }
  if (replayed > 0) {
    void auditWebhookDeliveryReplayed({
      organizationId: actor.organizationId,
      actor,
      webhookId,
      count: replayed,
    });
  }
  return { replayed };
}
