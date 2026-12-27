import "server-only";

import { tasks } from "@trigger.dev/sdk/v3";

import { afterCommit } from "@hvelv/db";

import { getOrgMetadata } from "@/lib/api/organizationLookup";
import { chunkArray } from "@/lib/async/mapWithConcurrency";
import { triggerRegionFromOrg } from "@/lib/trigger/utils/status";
import type { webhookRelay } from "@/lib/trigger/webhookRelay.task";
import type { Dispatch } from "@/lib/webhooks/buildDispatch";
import { scheduleAfterResponse } from "@/lib/webhooks/scheduleAfterResponse";

/** Trigger.dev caps a batch request; chunk larger bulk flushes. */
const RELAY_BATCH_SIZE = 500;

type MaybeDispatch = Dispatch | null | undefined;

/** Wakes the relay after commit (dropped on rollback) and after the response.
 *  Never throws: the sweep re-relays anything missed. */
export function enqueueWebhooks(
  organizationId: string,
  dispatches: MaybeDispatch | readonly MaybeDispatch[],
): void {
  const pending = (
    Array.isArray(dispatches) ? dispatches : [dispatches]
  ).filter((dispatch): dispatch is Dispatch => Boolean(dispatch));
  if (pending.length === 0) return;
  afterCommit(() =>
    scheduleAfterResponse(() => triggerRelays(organizationId, pending)),
  );
}

async function relayRegion(organizationId: string) {
  try {
    const organization = await getOrgMetadata(organizationId);
    return triggerRegionFromOrg(organization?.metadata ?? null);
  } catch (error) {
    console.warn("webhook enqueue: org lookup failed, default region", error);
    return triggerRegionFromOrg(null);
  }
}

async function triggerRelays(
  organizationId: string,
  dispatches: readonly Dispatch[],
): Promise<void> {
  const region = await relayRegion(organizationId);
  for (const chunk of chunkArray(dispatches, RELAY_BATCH_SIZE)) {
    try {
      await tasks.batchTrigger<typeof webhookRelay>(
        "webhook-relay",
        chunk.map((dispatch) => ({
          payload: { outboxId: dispatch.outboxId, organizationId },
          options: {
            region,
            // Dedupes racing triggers; the relay claim is the real guard.
            idempotencyKey: `webhook-relay:${dispatch.outboxId}`,
            idempotencyKeyTTL: "15m",
            tags: [
              `webhook-relay:${dispatch.outboxId}`,
              `organization:${organizationId}`,
              `event:${dispatch.eventName}`,
            ],
          },
        })),
      );
    } catch (error) {
      console.warn(
        "webhook enqueue: trigger failed, leaving to sweeper",
        error,
      );
    }
  }
}
