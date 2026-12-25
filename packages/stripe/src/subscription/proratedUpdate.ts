/* @license Enterprise */

import type Stripe from "stripe";

export const PRORATED_PAYMENT_BEHAVIOR = "pending_if_incomplete" as const;

export function hasPendingUpdate(sub: Stripe.Subscription): boolean {
  return sub.pending_update != null;
}

export function updateNeedsPay(sub: Stripe.Subscription): boolean {
  if (hasPendingUpdate(sub)) return true;
  return (
    sub.status === "past_due" ||
    sub.status === "unpaid" ||
    sub.status === "incomplete"
  );
}
