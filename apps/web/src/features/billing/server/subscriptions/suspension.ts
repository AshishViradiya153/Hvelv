import "server-only";

import type Stripe from "stripe";

const SUSPEND_WINDOW_SEC = 60 * 60 * 24;

type SubscriptionSuspension = Pick<
  Stripe.Subscription,
  "status" | "trial_end" | "cancel_at_period_end" | "canceled_at"
>;

/** Suspension window after trial end, applied on subscription webhook sync. */
function shouldSuspend(
  subscription: SubscriptionSuspension,
  nowMs = Date.now(),
): boolean {
  if (subscription.status === "canceled" || subscription.status === "unpaid") {
    return true;
  }

  const timeSinceTrialEnd = nowMs / 1000 - (subscription.trial_end ?? 0);
  const hasTrialJustEnded =
    timeSinceTrialEnd > 0 && timeSinceTrialEnd < SUSPEND_WINDOW_SEC;
  const canceledDuringTrial =
    subscription.cancel_at_period_end &&
    subscription.canceled_at != null &&
    subscription.trial_end != null &&
    subscription.canceled_at <= subscription.trial_end;

  return (
    hasTrialJustEnded &&
    (subscription.status === "past_due" || canceledDuringTrial)
  );
}

function shouldReactivate(
  subscription: Pick<Stripe.Subscription, "status">,
): boolean {
  return subscription.status === "active" || subscription.status === "trialing";
}

/** Persisted suspension: set inside the trial-end window, cleared on reactivation. */
export function resolveSuspendedAt(
  subscription: SubscriptionSuspension,
  suspendedAt: Date | null,
  now = new Date(),
): Date | null {
  if (shouldSuspend(subscription, now.getTime())) {
    return suspendedAt ?? now;
  }
  if (shouldReactivate(subscription)) return null;
  return suspendedAt;
}
