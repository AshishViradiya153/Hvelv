/* @license Enterprise */

import type Stripe from "stripe";

import { hashedIdempotencyKey } from "./idempotencyKey.js";
import { isActiveSchedule } from "./subscriptionSchedule.js";

export function hasScheduledCancel(sub: Stripe.Subscription): boolean {
  return sub.cancel_at_period_end || sub.cancel_at != null;
}

export async function resumeSubscription(
  stripe: Stripe,
  subscriptionId: string,
  idempotencyKey?: string | null,
): Promise<Stripe.Subscription> {
  // No constant fallback: resume is repeatable (cancel->continue cycles),
  // and a stable key would replay the first response instead of applying
  // the new change. Absent a caller key, hashedIdempotencyKey nonces.
  const keyFor = (field: string) =>
    hashedIdempotencyKey("resume-sub", [subscriptionId, field], idempotencyKey);

  let sub = await stripe.subscriptions.retrieve(subscriptionId, {
    expand: ["schedule"],
  });
  // Stripe forbids direct cancel updates on schedule-managed subs; the
  // schedule must go first (resuming keeps the current plan as-is).
  const schedule =
    typeof sub.schedule === "object" && sub.schedule ? sub.schedule : null;
  if (schedule && isActiveSchedule(schedule)) {
    await stripe.subscriptionSchedules.release(
      schedule.id,
      {},
      { idempotencyKey: keyFor("release-schedule") },
    );
    sub = await stripe.subscriptions.retrieve(subscriptionId);
  }
  // One field per request, re-checked: clearing one may not clear the other.
  if (sub.cancel_at_period_end) {
    sub = await stripe.subscriptions.update(
      subscriptionId,
      {
        cancel_at_period_end: false,
      },
      { idempotencyKey: keyFor("cancel_at_period_end") },
    );
  }
  if (sub.cancel_at != null) {
    sub = await stripe.subscriptions.update(
      subscriptionId,
      { cancel_at: "" },
      { idempotencyKey: keyFor("cancel_at") },
    );
  }
  if (hasScheduledCancel(sub)) {
    throw new Error(
      `Subscription ${subscriptionId} still has a cancellation scheduled`,
    );
  }
  return sub;
}
