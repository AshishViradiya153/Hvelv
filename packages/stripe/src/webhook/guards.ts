/* @license Enterprise */

import type Stripe from "stripe";

import type { SyncStatus } from "../subscription/status.js";

export function isOlderSubEvent(
  existingLastAt: Date | null | undefined,
  eventAt: Date | null | undefined,
): boolean {
  if (!existingLastAt || !eventAt) return false;
  return eventAt.getTime() < existingLastAt.getTime();
}

export function skipStaleSubEvent(
  org: { stripeSubId: string | null } | null,
  eventSubId: string,
  status: SyncStatus,
): boolean {
  if (!org?.stripeSubId) return false;
  if (org.stripeSubId === eventSubId) return false;
  if (status === "active") return false;
  return true;
}

/** Verify with the current or previous secret; rotation does not drop in-flight events. */
export function verifyWebhookEvent(
  stripe: Stripe,
  rawBody: string,
  signature: string,
  secrets: readonly string[],
): Stripe.Event {
  for (const secret of secrets) {
    try {
      return stripe.webhooks.constructEvent(rawBody, signature, secret);
    } catch (error) {
      const type = (error as { type?: unknown } | null)?.type;
      if (type !== "StripeSignatureVerificationError") throw error;
    }
  }
  throw new Error(
    "Stripe webhook signature did not match any configured secret",
  );
}
