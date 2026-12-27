import "server-only";

import type { DbOrTx } from "@hvelv/db";
import type {
  WebhookObjectAction,
  WebhookObjectName,
} from "@hvelv/shared/webhooks/events";

import { buildDispatch } from "@/lib/webhooks/buildDispatch";
import type { WebhookEventPayloadOf } from "@/lib/webhooks/eventPayloads";

/** Shares the mutation's tx so the outbox row commits atomically with the write.
 *  The relay wake is fused into buildDispatch (afterCommit); callers must
 *  pass their mutation tx — passing `db` opts out of atomicity. */
export async function emitWebhook<
  O extends WebhookObjectName,
  A extends WebhookObjectAction<O>,
>(args: {
  tx: DbOrTx;
  organizationId: string;
  workspace?: { slug: string; name: string } | undefined;
  operation: { object: O; action: A };
  record: WebhookEventPayloadOf<O, A>;
  userId?: string | null | undefined;
  eventIdSeed?: string | undefined;
}): Promise<void> {
  await buildDispatch({
    tx: args.tx,
    organizationId: args.organizationId,
    operation: args.operation,
    payload: args.record,
    userId: args.userId,
    workspace: args.workspace,
    eventIdSeed: args.eventIdSeed,
  });
}
