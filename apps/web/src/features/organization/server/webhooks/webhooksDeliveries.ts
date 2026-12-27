import "server-only";

import { and, db, desc, eq, inArray, isNull, sql } from "@hvelv/db";
import {
  WebhookDelivery,
  WebhookDeliveryAttempt,
  WebhookOutbox,
} from "@hvelv/db/schema";
import { clampListPerPage } from "@hvelv/shared/lib/listParams";
import { eventNamesMatching } from "@hvelv/shared/webhooks/events";

import { type ApiActor } from "@/features/auth/server";
import { assertFeatureAllowed } from "@/features/billing/server";
import { keysetCondition, type CursorPosition } from "@/lib/api/cursorPage";
import { ApiError } from "@/lib/api/errors";
import { enforceRateLimit } from "@/lib/api/rateLimit";
import {
  auditWebhookDeliveriesCleared,
  auditWebhookDeliveryRetried,
  auditWebhookTestSent,
} from "@/lib/audit/webhookAudit";
import { andAll } from "@/lib/db/sqlPredicates";
import { defined } from "@/lib/defined";
import {
  dispatchDeliveries,
  workspaceFromOutbox,
} from "@/lib/webhooks/deliver";
import { toDelivery, type Delivery } from "@/lib/webhooks/delivery";
import { newEventId } from "@/lib/webhooks/eventIdentity";

import { deliveryColumns, MAX_CLEAR_IDS, TEST_SENDS_PER_HOUR } from "./shared";
import { findWebhook } from "./webhooksCrud";
import {
  assertOrgScope,
  assertWebhookManager,
  orgContext,
  type Webhook,
} from "./webhooksShared";

export type WebhookDeliveries = {
  webhook: Webhook;
  deliveries: Delivery[];
  hasMore: boolean;
  /** Keyset position after the last row (v1 cursors encode this). */
  next: CursorPosition | null;
};

/** Newest first, keyset-only: `after` continues from a cursor position. */
export async function listWebhookDeliveries(
  actor: ApiActor,
  webhookId: string,
  filters: {
    perPage?: number | undefined;
    type?: string | undefined;
    after?: CursorPosition | undefined;
  } = {},
): Promise<WebhookDeliveries | null> {
  assertOrgScope(actor);
  assertWebhookManager(actor);
  const endpoint = await findWebhook(actor, webhookId);
  if (!endpoint) return null;

  const perPage = clampListPerPage(filters.perPage, {
    defaultPerPage: 25,
    maxPerPage: 100,
  });
  const rows = await db
    .select({ ...deliveryColumns, rowId: WebhookDelivery.id })
    .from(WebhookDelivery)
    .where(
      andAll(
        eq(WebhookDelivery.organizationId, actor.organizationId),
        eq(WebhookDelivery.webhookId, endpoint.id),
        isNull(WebhookDelivery.clearedAt),
        ...(filters.type !== undefined
          ? [eq(WebhookDelivery.eventName, filters.type)]
          : []),
        ...(filters.after
          ? [
              keysetCondition(
                WebhookDelivery.createdAt,
                WebhookDelivery.id,
                filters.after,
                "desc",
              ),
            ]
          : []),
      ),
    )
    .orderBy(desc(WebhookDelivery.createdAt), desc(WebhookDelivery.id))
    .limit(perPage + 1);

  const hasMore = rows.length > perPage;
  const pageRows = hasMore ? rows.slice(0, perPage) : rows;
  const last = pageRows.at(-1);
  return {
    webhook: endpoint,
    deliveries: pageRows.map(toDelivery),
    hasMore,
    next: hasMore && last ? { at: last.createdAt, id: last.rowId } : null,
  };
}

/** Dashboard filter options: what the endpoint subscribes to. */
export function deliveryEventTypes(webhook: Webhook): string[] {
  return eventNamesMatching(webhook.operations);
}

export async function getWebhookDelivery(
  actor: ApiActor,
  webhookId: string,
  deliveryId: string,
): Promise<
  | (Delivery & {
      attempts: Array<{
        attemptNo: number;
        httpStatus: number | null;
        error: string | null;
        latencyMs: number | null;
        startedAt: string;
        finishedAt: string | null;
        requestBodyPreview: string | null;
        responsePreview: string | null;
      }>;
    })
  | null
> {
  assertOrgScope(actor);
  assertWebhookManager(actor);
  const endpoint = await findWebhook(actor, webhookId);
  if (!endpoint) return null;
  const [row] = await db
    .select(deliveryColumns)
    .from(WebhookDelivery)
    .where(
      and(
        eq(WebhookDelivery.organizationId, actor.organizationId),
        eq(WebhookDelivery.webhookId, endpoint.id),
        eq(WebhookDelivery.deliveryId, deliveryId),
        isNull(WebhookDelivery.clearedAt),
      ),
    )
    .limit(1);
  if (!row) return null;
  const { openDeliveryPreview } = await import("@/lib/webhooks/delivery");
  const attemptRows = await db
    .select({
      attemptNo: WebhookDeliveryAttempt.attemptNo,
      httpStatus: WebhookDeliveryAttempt.httpStatus,
      error: WebhookDeliveryAttempt.error,
      latencyMs: WebhookDeliveryAttempt.latencyMs,
      startedAt: WebhookDeliveryAttempt.startedAt,
      finishedAt: WebhookDeliveryAttempt.finishedAt,
      requestBodyPreview: WebhookDeliveryAttempt.requestBodyPreview,
      responsePreview: WebhookDeliveryAttempt.responsePreview,
    })
    .from(WebhookDeliveryAttempt)
    .where(eq(WebhookDeliveryAttempt.deliveryId, row.id))
    .orderBy(WebhookDeliveryAttempt.attemptNo);
  return {
    ...toDelivery(row),
    attempts: attemptRows.map((a) => ({
      attemptNo: a.attemptNo,
      httpStatus: a.httpStatus,
      error: a.error,
      latencyMs: a.latencyMs,
      startedAt: a.startedAt.toISOString(),
      finishedAt: a.finishedAt?.toISOString() ?? null,
      requestBodyPreview: openDeliveryPreview(a.requestBodyPreview),
      responsePreview: openDeliveryPreview(a.responsePreview),
    })),
  };
}

/** Tombstones terminal history (or only deliveryIds) until retention purge; audited, never non-terminal. */
export async function clearWebhookDeliveries(
  actor: ApiActor,
  webhookId: string,
  deliveryIds: string[] | null = null,
): Promise<number | null> {
  assertOrgScope(actor);
  assertWebhookManager(actor);
  if (deliveryIds?.length === 0) {
    throw new ApiError({
      code: "bad_request",
      message: "ids must contain at least one delivery id.",
    });
  }
  if (deliveryIds && deliveryIds.length > MAX_CLEAR_IDS) {
    throw new ApiError({
      code: "bad_request",
      message: `Too many deliveries. Maximum is ${MAX_CLEAR_IDS}.`,
    });
  }
  const endpoint = await findWebhook(actor, webhookId);
  if (!endpoint) return null;

  // Tombstone, not DELETE: attempt history survives until the retention
  // purge; list/get filter clearedAt so cleared rows disappear from UI.
  const deleted = await db
    .update(WebhookDelivery)
    .set({ clearedAt: new Date(), updatedAt: new Date() })
    .where(
      and(
        eq(WebhookDelivery.organizationId, actor.organizationId),
        eq(WebhookDelivery.webhookId, endpoint.id),
        inArray(WebhookDelivery.status, ["succeeded", "failed"]),
        isNull(WebhookDelivery.clearedAt),
        ...(deliveryIds
          ? [inArray(WebhookDelivery.deliveryId, deliveryIds)]
          : []),
      ),
    )
    .returning({ id: WebhookDelivery.id });
  if (deleted.length > 0) {
    void auditWebhookDeliveriesCleared({
      organizationId: actor.organizationId,
      actor,
      webhookId: endpoint.id,
      count: deleted.length,
    });
  }
  return deleted.length;
}

export function assertEndpointEnabled(endpoint: {
  disabledAt: Date | null;
}): void {
  if (endpoint.disabledAt) {
    throw new ApiError({
      code: "conflict",
      message: "Endpoint is disabled. Save the webhook to re-enable it.",
    });
  }
}

/** CAS failed->pending then dispatch. Attempts never reset (ledger
 * uniqueness); resurrect clears the DL flag in the same tx. */
export async function claimAndDispatchFailedDelivery(args: {
  organizationId: string;
  endpoint: { id: string; targetUrl: string };
  deliveryId: string;
  event: Parameters<typeof dispatchDeliveries>[0]["event"];
  region: Parameters<typeof dispatchDeliveries>[0]["region"];
  dispatchNonce: string;
}): Promise<boolean> {
  const claimed = await db.transaction(async (tx) => {
    const rows = await tx
      .update(WebhookDelivery)
      .set({
        status: "pending",
        lastError: null,
        lastHttpStatus: null,
      })
      .where(
        and(
          eq(WebhookDelivery.organizationId, args.organizationId),
          eq(WebhookDelivery.webhookId, args.endpoint.id),
          eq(WebhookDelivery.deliveryId, args.deliveryId),
          eq(WebhookDelivery.status, "failed"),
          isNull(WebhookDelivery.clearedAt),
        ),
      )
      .returning({ id: WebhookDelivery.id });
    if (rows.length > 0) {
      await tx
        .update(WebhookOutbox)
        .set({ deadLetteredAt: null })
        .where(
          and(
            eq(WebhookOutbox.eventId, args.event.eventId),
            eq(WebhookOutbox.organizationId, args.organizationId),
            sql`${WebhookOutbox.deadLetteredAt} IS NOT NULL`,
          ),
        );
    }
    return rows;
  });
  if (claimed.length === 0) return false;
  await dispatchDeliveries({
    organizationId: args.organizationId,
    endpoints: [args.endpoint],
    dispatchNonce: args.dispatchNonce,
    event: args.event,
    region: args.region,
  });
  return true;
}

/** Re-queue from the retained outbox so receivers see the same event and idempotency key. */
export async function retryDelivery(
  actor: ApiActor,
  webhookId: string,
  deliveryId: string,
): Promise<{ deliveryId: string }> {
  assertOrgScope(actor);
  assertWebhookManager(actor);
  await assertFeatureAllowed(
    actor.organizationId,
    "webhooks",
    "Webhooks require the Business+ plan. Upgrade to manage webhooks.",
  );
  const endpoint = await findWebhook(actor, webhookId);
  if (!endpoint) {
    throw new ApiError({ code: "not_found", message: "Webhook not found" });
  }
  assertEndpointEnabled(endpoint);

  const [delivery] = await db
    .select()
    .from(WebhookDelivery)
    .where(
      andAll(
        eq(WebhookDelivery.organizationId, actor.organizationId),
        eq(WebhookDelivery.webhookId, endpoint.id),
        eq(WebhookDelivery.deliveryId, deliveryId),
        isNull(WebhookDelivery.clearedAt),
      ),
    )
    .limit(1);
  if (!delivery) {
    throw new ApiError({ code: "not_found", message: "Delivery not found" });
  }
  if (delivery.status !== "failed") {
    throw new ApiError({
      code: "conflict",
      message:
        delivery.status === "succeeded"
          ? "Delivery already succeeded"
          : delivery.status === "retrying"
            ? "Delivery is retrying automatically; retry it once it has failed"
            : "Delivery is already pending",
    });
  }
  const outbox = await db.query.WebhookOutbox.findFirst({
    where: {
      organizationId: actor.organizationId,
      eventId: delivery.eventId,
    },
  });
  if (!outbox) {
    throw new ApiError({
      code: "not_found",
      message: "Event payload expired",
    });
  }

  const { region, slug, name } = await orgContext(actor.organizationId);
  const claimedOk = await claimAndDispatchFailedDelivery({
    organizationId: actor.organizationId,
    endpoint: { id: endpoint.id, targetUrl: endpoint.targetUrl },
    deliveryId: delivery.deliveryId,
    dispatchNonce: `retry-${Date.now()}`,
    event: {
      eventId: outbox.eventId,
      eventName: outbox.eventName,
      occurredAt: outbox.occurredAt,
      record: outbox.record,
      // Same fallback as the relay, so a retry sends the same body.
      workspace: workspaceFromOutbox(
        outbox,
        slug && name ? { slug, name } : null,
      ),
      userId: outbox.userId ?? undefined,
      updatedFields: outbox.updatedFields ?? undefined,
    },
    region,
  });
  if (!claimedOk) {
    throw new ApiError({
      code: "conflict",
      message: "Delivery is no longer retryable",
    });
  }
  void auditWebhookDeliveryRetried({
    organizationId: actor.organizationId,
    actor,
    webhookId: endpoint.id,
    deliveryId: delivery.deliveryId,
  });
  return { deliveryId: delivery.deliveryId };
}

/** Synthetic `test.ping` through the real pipeline; touches no real data. */
export async function sendTestEvent(
  actor: ApiActor,
  webhookId: string,
): Promise<{ deliveryId: string; eventId: string }> {
  assertOrgScope(actor);
  assertWebhookManager(actor);
  await assertFeatureAllowed(
    actor.organizationId,
    "webhooks",
    "Webhooks require the Business+ plan. Upgrade to manage webhooks.",
  );
  const endpoint = await findWebhook(actor, webhookId);
  if (!endpoint) {
    throw new ApiError({ code: "not_found", message: "Webhook not found" });
  }
  assertEndpointEnabled(endpoint);

  // Redis, so clearing history cannot reset it. Keyed per org+actor (not
  // endpoint id): delete+recreate must not reset the test-oracle budget.
  await enforceRateLimit({
    namespace: "internal",
    identifier: `webhook-test:${actor.organizationId}:${actor.userId}`,
    bucket: "webhook-test",
    limit: TEST_SENDS_PER_HOUR,
    windowSeconds: 60 * 60,
  });

  const { region, slug, name } = await orgContext(actor.organizationId);
  const occurredAt = new Date();
  const eventId = newEventId(occurredAt);
  const record = {
    organization_id: actor.organizationId,
    test: { webhook_id: endpoint.id, requested_by: actor.userId },
  };
  const [outbox] = await db
    .insert(WebhookOutbox)
    .values({
      organizationId: actor.organizationId,
      eventId,
      eventName: "test.ping",
      objectName: "test",
      action: "ping",
      record,
      userId: actor.userId,
      workspaceSlug: slug,
      workspaceName: name,
      occurredAt,
      relayedAt: occurredAt,
    })
    .returning({ id: WebhookOutbox.id });
  if (!outbox) {
    throw new ApiError({ code: "bad_request", message: "Test send failed" });
  }

  const [deliveryId] = await dispatchDeliveries({
    organizationId: actor.organizationId,
    endpoints: [{ id: endpoint.id, targetUrl: endpoint.targetUrl }],
    event: {
      eventId,
      eventName: "test.ping",
      occurredAt,
      record,
      workspace: slug && name ? { slug, name } : undefined,
      userId: actor.userId,
    },
    region,
  });
  void auditWebhookTestSent({
    organizationId: actor.organizationId,
    actor,
    webhookId: endpoint.id,
    targetUrl: endpoint.targetUrl,
  });
  return { deliveryId: defined(deliveryId), eventId };
}
