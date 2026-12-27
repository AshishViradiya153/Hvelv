import "server-only";

import { inArray, type DbOrTx } from "@hvelv/db";
import { WebhookOutbox } from "@hvelv/db/schema";
import type {
  WebhookEventOperation,
  WebhookObjectAction,
  WebhookObjectName,
} from "@hvelv/shared/webhooks/events";
import { webhookOperationMatchKeys } from "@hvelv/shared/webhooks/operation-patterns";

import { featureAllowed } from "@/features/billing/server/assertPlanLimit";
import { chunkArray } from "@/lib/async/mapWithConcurrency";
import { enqueueWebhooks } from "@/lib/webhooks/enqueue";
import { deterministicUuid, newEventId } from "@/lib/webhooks/eventIdentity";
import type { WebhookEventPayloadOf } from "@/lib/webhooks/eventPayloads";

/** Outbox row the relay should be woken for. */
export type Dispatch = {
  outboxId: string;
  eventName: string;
};

export async function buildDispatch<
  O extends WebhookObjectName,
  A extends WebhookObjectAction<O>,
>(args: {
  tx: DbOrTx;
  organizationId: string;
  operation: { object: O; action: A };
  payload: WebhookEventPayloadOf<O, A>;
  userId?: string | null | undefined;
  updatedFields?: string[] | undefined;
  workspace?: { slug: string; name: string } | undefined;
  eventIdSeed?: string | undefined;
}): Promise<Dispatch | null> {
  const [dispatch] = await buildDispatchBatch({
    tx: args.tx,
    organizationId: args.organizationId,
    operation: args.operation,
    payloads: [args.payload],
    userId: args.userId,
    updatedFields: args.updatedFields,
    workspace: args.workspace,
    eventIdSeed: args.eventIdSeed,
  });
  return dispatch ?? null;
}

export type DispatchSnapshot = {
  matchedWebhookIds: string[];
};

/** Cheap exit shared by builders: null when the feature is off or nobody subscribes. */
export async function resolveDispatchSnapshot(
  tx: DbOrTx,
  organizationId: string,
  operation: WebhookEventOperation,
): Promise<DispatchSnapshot | null> {
  // Downgraded orgs stop receiving deliveries (create/update are gated too).
  if (!(await featureAllowed(organizationId, "webhooks"))) return null;

  const matchKeys = webhookOperationMatchKeys(operation);
  if (matchKeys.length === 0) return null;

  // Snapshot matched at mutation time; relay fans out to exactly that set.
  // Disabled endpoints get paused rows (replayable), never dropped.
  const matched = await tx.query.WebhookEndpoint.findMany({
    columns: { id: true },
    where: {
      organizationId,
      operations: { arrayOverlaps: matchKeys },
    },
  });
  const matchedWebhookIds = matched.map((m) => m.id);
  // No subscribers: the snapshot is final, so skip outbox + relay entirely.
  return matchedWebhookIds.length === 0 ? null : { matchedWebhookIds };
}

export async function buildDispatchBatch<
  O extends WebhookObjectName,
  A extends WebhookObjectAction<O>,
>(args: {
  tx: DbOrTx;
  organizationId: string;
  operation: { object: O; action: A };
  payloads: Array<WebhookEventPayloadOf<O, A>>;
  userId?: string | null | undefined;
  updatedFields?: string[] | undefined;
  workspace?: { slug: string; name: string } | undefined;
  eventIdSeed?: string | undefined;
}): Promise<Dispatch[]> {
  if (args.payloads.length === 0) return [];
  const snapshot = await resolveDispatchSnapshot(
    args.tx,
    args.organizationId,
    args.operation as WebhookEventOperation,
  );
  if (!snapshot) return [];
  return buildDispatchBatchFromSnapshot({ ...args, snapshot });
}

export async function buildDispatchBatchFromSnapshot<
  O extends WebhookObjectName,
  A extends WebhookObjectAction<O>,
>(args: {
  tx: DbOrTx;
  organizationId: string;
  operation: { object: O; action: A };
  payloads: Array<WebhookEventPayloadOf<O, A>>;
  snapshot: DispatchSnapshot;
  userId?: string | null | undefined;
  updatedFields?: string[] | undefined;
  workspace?: { slug: string; name: string } | undefined;
  eventIdSeed?: string | undefined;
}): Promise<Dispatch[]> {
  const { tx, organizationId, operation, payloads, eventIdSeed } = args;
  const { matchedWebhookIds } = args.snapshot;

  const eventName = `${operation.object}.${operation.action}`;

  const occurredAt = new Date();
  const rows = payloads.map((payload, index) => ({
    organizationId,
    eventId: eventIdSeed
      ? deterministicUuid(`${eventIdSeed}:${index}`)
      : newEventId(occurredAt),
    eventName,
    objectName: operation.object,
    action: operation.action,
    record: payload,
    userId: args.userId ?? null,
    updatedFields: args.updatedFields ?? null,
    matchedWebhookIds,
    workspaceSlug: args.workspace?.slug ?? null,
    workspaceName: args.workspace?.name ?? null,
    occurredAt,
  }));
  // Chunked inserts: one statement per slice keeps bulk batches bounded.
  const dispatches: Dispatch[] = [];
  for (const slice of chunkArray(rows, 500)) {
    const inserted = await tx
      .insert(WebhookOutbox)
      .values(slice)
      .onConflictDoNothing({ target: WebhookOutbox.eventId })
      .returning({ id: WebhookOutbox.id, eventId: WebhookOutbox.eventId });

    // Deterministic seeds (e.g. Stripe events) can redeliver after a crash
    // between insert and ack: return the existing row instead of poisoning
    // every retry with a unique violation.
    if (inserted.length < slice.length) {
      const existing = await tx.query.WebhookOutbox.findMany({
        columns: { id: true, eventId: true },
        where: {
          // Org-scoped: a cross-org seed collision must surface as missing
          // rows (loud downstream), never silently alias another org's row.
          organizationId,
          RAW: (t) =>
            inArray(
              t.eventId,
              slice.map((row) => row.eventId),
            ),
        },
      });
      const byEventId = new Map(existing.map((row) => [row.eventId, row.id]));
      dispatches.push(
        ...slice.flatMap((row) => {
          const id = byEventId.get(row.eventId);
          return id ? [{ outboxId: id, eventName }] : [];
        }),
      );
    } else {
      dispatches.push(
        ...inserted.map((outbox) => ({
          outboxId: outbox.id,
          eventName,
        })),
      );
    }
  }
  // Wake fused into builder (afterCommit): a crash between mutation
  // commit and a manual enqueue can no longer lose the wake.
  enqueueWebhooks(organizationId, dispatches);
  return dispatches;
}
