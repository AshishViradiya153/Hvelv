import "server-only";

import { tasks } from "@trigger.dev/sdk/v3";

import { and, asc, db, eq, gte, inArray, lt, or, sql } from "@hvelv/db";
import { Organization, WebhookDelivery, WebhookOutbox } from "@hvelv/db/schema";

import { drainPausedDeliveries } from "@/lib/async/pausedDeliveryLoop";
import {
  triggerRegionFromOrg,
  type TriggerRegion,
} from "@/lib/trigger/utils/status";
import { deliveryIdForEvent } from "@/lib/webhooks/eventIdentity";
import type { WebhookCallTaskPayload } from "@/lib/webhooks/taskTypes";

export type DeliveryEvent = {
  eventId: string;
  eventName: string;
  occurredAt: Date;
  record: Record<string, unknown>;
  workspace?: { slug: string; name: string } | undefined;
  userId?: string | undefined;
  updatedFields?: string[] | undefined;
};

function buildCallPayload(
  event: DeliveryEvent,
  ids: { organizationId: string; webhookId: string; deliveryId: string },
): WebhookCallTaskPayload {
  return {
    organizationId: ids.organizationId,
    webhookId: ids.webhookId,
    deliveryId: ids.deliveryId,
    eventId: event.eventId,
    eventName: event.eventName,
    eventDateIso: event.occurredAt.toISOString(),
    record: event.record,
    workspace: event.workspace,
    userId: event.userId,
    updatedFields: event.updatedFields,
  } satisfies WebhookCallTaskPayload;
}

type Endpoint = {
  id: string;
  targetUrl: string | null;
  apiVersion?: string | null | undefined;
  disabledAt?: Date | null | undefined;
};

/** Snapshot workspace identity with an optional live-org fallback. */
export function workspaceFromOutbox(
  outbox: {
    workspaceSlug?: string | null | undefined;
    workspaceName?: string | null | undefined;
  },
  fallback?: { slug: string; name: string } | null | undefined,
): { slug: string; name: string } | undefined {
  if (outbox.workspaceSlug && outbox.workspaceName) {
    return { slug: outbox.workspaceSlug, name: outbox.workspaceName };
  }
  return fallback ?? undefined;
}

/** Deterministic ids per (event, endpoint) reuse the row on re-dispatch; manual retries pass a nonce. */
export async function dispatchDeliveries(args: {
  organizationId: string;
  endpoints: readonly Endpoint[];
  event: DeliveryEvent;
  region: TriggerRegion;
  dispatchNonce?: string | undefined;
}): Promise<string[]> {
  const { organizationId, endpoints, event, region } = args;
  if (endpoints.length === 0) return [];
  const deliveries = endpoints.map((endpoint) => ({
    endpoint,
    deliveryId: deliveryIdForEvent(event.eventId, endpoint.id),
  }));
  const deliveryIds = deliveries.map((delivery) => delivery.deliveryId);

  await db
    .insert(WebhookDelivery)
    .values(
      deliveries.map(({ endpoint, deliveryId }) => ({
        organizationId,
        webhookId: endpoint.id,
        eventId: event.eventId,
        eventName: event.eventName,
        deliveryId,
        targetUrl: endpoint.targetUrl,
        apiVersion: endpoint.apiVersion ?? null,
        // Disabled snapshot endpoints park as paused (replayable after
        // re-enable) instead of being dropped at fan-out.
        status: endpoint.disabledAt ? "paused" : "pending",
      })),
    )
    .onConflictDoNothing({ target: WebhookDelivery.deliveryId });

  const runnable = deliveries.filter((d) => !d.endpoint.disabledAt);
  if (runnable.length === 0) return deliveryIds;
  // Untyped: the task module is Enterprise and this path is community; the
  // payload is still checked against the shared WebhookCallTaskPayload.
  // Enqueue failures propagate leaving rows pending for the sweep.
  await tasks.batchTrigger(
    "webhook-call",
    runnable.map(({ endpoint, deliveryId }) => ({
      payload: buildCallPayload(event, {
        organizationId,
        webhookId: endpoint.id,
        deliveryId,
      }),
      options: {
        region,
        idempotencyKey: `webhook-call:${deliveryId}${args.dispatchNonce ? `:${args.dispatchNonce}` : ""}`,
        idempotencyKeyTTL: "1h",
        tags: [
          `webhook-call:${endpoint.id}`,
          `org:${organizationId}`,
          `event:${event.eventName}`,
        ],
      },
    })),
  );
  return deliveryIds;
}

const STALE_RUNNING_MS = 15 * 60_000;
const STUCK_PENDING_MS = 10 * 60_000;
const MAX_SWEEP_ATTEMPTS = 8;
const SWEEP_BATCH_SIZE = 100;

/** Re-trigger deliveries stranded by crashed runs (stale `running`) or failed enqueues;
 * the atomic claim makes duplicates safe. `retrying` rows belong to the
 * Trigger.dev retry schedule and are never re-triggered early here. */
export async function sweepStuckDeliveries(): Promise<number> {
  // Crash-loop poison: outcome was never recorded, so attempts never grew
  // via outcomes — but reclaims re-trigger forever. Terminalize at cap.
  await db
    .update(WebhookDelivery)
    .set({ status: "failed", updatedAt: new Date() })
    .where(
      and(
        eq(WebhookDelivery.status, "running"),
        lt(
          WebhookDelivery.lastAttemptAt,
          new Date(Date.now() - STALE_RUNNING_MS),
        ),
        gte(WebhookDelivery.attempts, MAX_SWEEP_ATTEMPTS),
      ),
    )
    .catch(() => {});
  // Same cap for stranded `pending` rows (e.g. manually re-claimed failed
  // deliveries whose enqueue then failed): terminalize so they surface for
  // manual retry instead of sitting invisible forever.
  await db
    .update(WebhookDelivery)
    .set({ status: "failed", updatedAt: new Date() })
    .where(
      and(
        eq(WebhookDelivery.status, "pending"),
        lt(WebhookDelivery.updatedAt, new Date(Date.now() - STUCK_PENDING_MS)),
        gte(WebhookDelivery.attempts, MAX_SWEEP_ATTEMPTS),
      ),
    )
    .catch(() => {});
  const rows = await db
    .select({
      deliveryId: WebhookDelivery.deliveryId,
      webhookId: WebhookDelivery.webhookId,
      organizationId: WebhookDelivery.organizationId,
      eventId: WebhookOutbox.eventId,
      eventName: WebhookOutbox.eventName,
      occurredAt: WebhookOutbox.occurredAt,
      record: WebhookOutbox.record,
      workspaceSlug: WebhookOutbox.workspaceSlug,
      workspaceName: WebhookOutbox.workspaceName,
      userId: WebhookOutbox.userId,
      updatedFields: WebhookOutbox.updatedFields,
      orgMetadata: Organization.metadata,
      orgSlug: Organization.slug,
      orgName: Organization.name,
    })
    .from(WebhookDelivery)
    .innerJoin(
      WebhookOutbox,
      and(
        eq(WebhookDelivery.eventId, WebhookOutbox.eventId),
        eq(WebhookDelivery.organizationId, WebhookOutbox.organizationId),
        // Dead-lettered events stay dead until an operator resurrects
        // them (replay clears the flag in-tx); the sweep must not
        // re-trigger their deliveries through the back door.
        sql`${WebhookOutbox.deadLetteredAt} IS NULL`,
      ),
    )
    .innerJoin(
      Organization,
      eq(Organization.id, WebhookDelivery.organizationId),
    )
    .where(
      or(
        and(
          eq(WebhookDelivery.status, "running"),
          lt(
            WebhookDelivery.lastAttemptAt,
            new Date(Date.now() - STALE_RUNNING_MS),
          ),
          lt(WebhookDelivery.attempts, MAX_SWEEP_ATTEMPTS),
        ),
        and(
          eq(WebhookDelivery.status, "pending"),
          lt(
            WebhookDelivery.updatedAt,
            new Date(Date.now() - STUCK_PENDING_MS),
          ),
          lt(WebhookDelivery.attempts, MAX_SWEEP_ATTEMPTS),
        ),
      ),
    )
    .orderBy(asc(WebhookDelivery.createdAt))
    .limit(SWEEP_BATCH_SIZE);
  if (rows.length === 0) return 0;

  await tasks.batchTrigger(
    "webhook-call",
    rows.map((row) => ({
      payload: buildCallPayload(
        {
          eventId: row.eventId,
          eventName: row.eventName,
          occurredAt: row.occurredAt,
          record: row.record,
          workspace: workspaceFromOutbox(row, {
            slug: row.orgSlug,
            name: row.orgName,
          }),
          userId: row.userId ?? undefined,
          updatedFields: row.updatedFields ?? undefined,
        },
        {
          organizationId: row.organizationId,
          webhookId: row.webhookId,
          deliveryId: row.deliveryId,
        },
      ),
      options: {
        region: triggerRegionFromOrg(row.orgMetadata),
        idempotencyKey: `webhook-call:${row.deliveryId}:sweep:${Date.now()}`,
        idempotencyKeyTTL: "1h" as const,
        tags: [
          `webhook-call:${row.webhookId}`,
          `org:${row.organizationId}`,
          `event:${row.eventName}`,
        ],
      },
    })),
  );
  return rows.length;
}

/** Re-enable: flip paused deliveries back to pending and dispatch them.
 *  Select → flip (same ids) → trigger repeats until no paused row is left,
 *  so a flip is never stranded pending without a task. Returns rows unpaused. */
export async function unpauseDisabledDeliveries(args: {
  organizationId: string;
  webhookId: string;
}): Promise<number> {
  return drainPausedDeliveries({
    batchSize: SWEEP_BATCH_SIZE,
    select: () => selectPausedDeliveries(args),
    flip: async (deliveryIds) => {
      const flipped = await db
        .update(WebhookDelivery)
        .set({ status: "pending", updatedAt: new Date() })
        .where(
          and(
            eq(WebhookDelivery.organizationId, args.organizationId),
            eq(WebhookDelivery.webhookId, args.webhookId),
            eq(WebhookDelivery.status, "paused"),
            inArray(WebhookDelivery.deliveryId, deliveryIds),
          ),
        )
        .returning({ deliveryId: WebhookDelivery.deliveryId });
      return flipped.map((row) => row.deliveryId);
    },
    trigger: async (rows) => {
      await tasks.batchTrigger(
        "webhook-call",
        rows.map((row) => ({
          payload: buildCallPayload(
            {
              eventId: row.eventId,
              eventName: row.eventName,
              occurredAt: row.occurredAt,
              record: row.record,
              workspace: workspaceFromOutbox(row, {
                slug: row.orgSlug,
                name: row.orgName,
              }),
              userId: row.userId ?? undefined,
              updatedFields: row.updatedFields ?? undefined,
            },
            {
              organizationId: row.organizationId,
              webhookId: row.webhookId,
              deliveryId: row.deliveryId,
            },
          ),
          options: {
            region: triggerRegionFromOrg(row.orgMetadata),
            idempotencyKey: `webhook-call:${row.deliveryId}:unpause:${Date.now()}`,
            idempotencyKeyTTL: "1h" as const,
            tags: [
              `webhook-call:${row.webhookId}`,
              `org:${row.organizationId}`,
              `event:${row.eventName}`,
            ],
          },
        })),
      );
    },
  });
}

export async function selectPausedDeliveries(args: {
  organizationId: string;
  webhookId: string;
}) {
  return db
    .select({
      deliveryId: WebhookDelivery.deliveryId,
      webhookId: WebhookDelivery.webhookId,
      organizationId: WebhookDelivery.organizationId,
      eventId: WebhookOutbox.eventId,
      eventName: WebhookOutbox.eventName,
      occurredAt: WebhookOutbox.occurredAt,
      record: WebhookOutbox.record,
      workspaceSlug: WebhookOutbox.workspaceSlug,
      workspaceName: WebhookOutbox.workspaceName,
      userId: WebhookOutbox.userId,
      updatedFields: WebhookOutbox.updatedFields,
      orgMetadata: Organization.metadata,
      orgSlug: Organization.slug,
      orgName: Organization.name,
    })
    .from(WebhookDelivery)
    .innerJoin(
      WebhookOutbox,
      and(
        eq(WebhookDelivery.eventId, WebhookOutbox.eventId),
        eq(WebhookDelivery.organizationId, WebhookOutbox.organizationId),
        // Re-enabling an endpoint must not resurrect dead-lettered events;
        // only an operator replay clears that flag.
        sql`${WebhookOutbox.deadLetteredAt} IS NULL`,
      ),
    )
    .innerJoin(
      Organization,
      eq(Organization.id, WebhookDelivery.organizationId),
    )
    .where(
      and(
        eq(WebhookDelivery.organizationId, args.organizationId),
        eq(WebhookDelivery.webhookId, args.webhookId),
        eq(WebhookDelivery.status, "paused"),
      ),
    )
    .orderBy(asc(WebhookDelivery.createdAt))
    .limit(SWEEP_BATCH_SIZE);
}
