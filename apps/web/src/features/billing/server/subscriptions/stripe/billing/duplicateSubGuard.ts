/* @license Enterprise */

import "server-only";

import { db } from "@hvelv/db";
import { hashedIdempotencyKey, listLiveSubscriptions } from "@hvelv/stripe";

import { getStripeClient } from "./client";

/** Concurrent checkouts can leave two live subs on one customer: keep the just-completed, cancel the rest. */
export async function cancelDuplicateLiveSubscriptions(input: {
  organizationId: string;
  stripeCustomerId: string;
  keepSubId: string;
}): Promise<void> {
  // A replayed/stale checkout names a sub that is no longer tracked; keeping
  // it would cancel the org's current live subscription. Only guard when the
  // kept sub is the tracked one.
  const tracked = await db.query.OrgSubscription.findFirst({
    columns: { stripeSubId: true },
    where: { organizationId: input.organizationId },
  });
  if (!tracked || tracked.stripeSubId !== input.keepSubId) {
    console.warn("[billing] duplicate guard skipped: stale keepSubId", {
      organizationId: input.organizationId,
      keepSubId: input.keepSubId,
      trackedSubId: tracked?.stripeSubId ?? null,
    });
    return;
  }
  const stripe = getStripeClient();
  const live = await listLiveSubscriptions(stripe, input.stripeCustomerId);
  // The kept sub must still be live: a canceled tracked sub would otherwise
  // make the only paying subscription look like the duplicate.
  if (!live.some((sub) => sub.id === input.keepSubId)) {
    console.warn("[billing] duplicate guard skipped: kept sub is not live", {
      organizationId: input.organizationId,
      keepSubId: input.keepSubId,
      liveSubscriptionIds: live.map((sub) => sub.id),
    });
    return;
  }
  const duplicates = live.filter((sub) => sub.id !== input.keepSubId);
  for (const duplicate of duplicates) {
    // Re-read per duplicate: a concurrent checkout completion may have
    // replaced the tracked sub since the loop started (TOCTOU) — never
    // cancel what is currently tracked.
    const current = await db.query.OrgSubscription.findFirst({
      columns: { stripeSubId: true },
      where: { organizationId: input.organizationId },
    });
    if (!current || current.stripeSubId !== input.keepSubId) {
      console.warn(
        "[billing] duplicate guard skipped mid-loop: tracked changed",
        {
          organizationId: input.organizationId,
          keepSubId: input.keepSubId,
          trackedSubId: current?.stripeSubId ?? null,
          canceledSubscriptionId: duplicate.id,
        },
      );
      continue;
    }
    console.error("[billing] duplicate live subscription canceled", {
      organizationId: input.organizationId,
      keptSubscriptionId: input.keepSubId,
      canceledSubscriptionId: duplicate.id,
      canceledStatus: duplicate.status,
    });
    await stripe.subscriptions.cancel(duplicate.id, undefined, {
      idempotencyKey: hashedIdempotencyKey(
        "cancel-duplicate-sub",
        [duplicate.id, input.keepSubId],
        "stable",
      ),
    });
  }
}
