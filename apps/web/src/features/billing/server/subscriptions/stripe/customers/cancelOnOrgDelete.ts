/* @license Enterprise */

import "server-only";

import type Stripe from "stripe";

import type { SubStatus } from "@hvelv/db/enums";
import {
  expireOpenCheckouts,
  hashedIdempotencyKey,
  isStripeResourceMissing,
  listLiveSubscriptions,
} from "@hvelv/stripe";

import { isBillingEnabled } from "@/features/billing/server/billingEnabled";
import { getStripeClient } from "@/features/billing/server/subscriptions/stripe/billing/client";
import { withSubscriptionStartLock } from "@/features/billing/server/subscriptions/stripe/billing/locks";

type OrgDeleteCancel =
  "skipped" | "canceled" | "already_canceled" | "live_subscription";

const TERMINAL_STATUSES = new Set<SubStatus>([
  "canceled",
  "incomplete_expired",
]);

async function cancelOne(
  stripe: Stripe,
  organizationId: string,
  sub: Stripe.Subscription,
): Promise<void> {
  const owner = sub.metadata["organizationId"];
  if (owner && owner !== organizationId) {
    throw new Error(
      `Stripe subscription ${sub.id} belongs to org ${owner}, expected ${organizationId}`,
    );
  }
  try {
    await stripe.subscriptions.cancel(
      sub.id,
      {
        prorate: false,
        invoice_now: false,
      },
      {
        idempotencyKey: hashedIdempotencyKey(
          "cancel-sub-org-delete",
          [sub.id, organizationId],
          "stable",
        ),
      },
    );
  } catch (error) {
    if (isStripeResourceMissing(error)) return;
    const again = await stripe.subscriptions.retrieve(sub.id);
    if (!TERMINAL_STATUSES.has(again.status as SubStatus)) throw error;
  }
}

/** Stops all billing on the org's customer; the start lock keeps a checkout from landing after. */
export async function cancelOnOrgDelete(
  organizationId: string,
  stripeCustomerId: string | null,
  options: {
    /** Retention purge: a live subscription means someone recovered; abort. */
    abortIfLive?: boolean | undefined;
  } = {},
): Promise<OrgDeleteCancel> {
  if (!isBillingEnabled() || !stripeCustomerId) return "skipped";

  return withSubscriptionStartLock(organizationId, async () => {
    const stripe = getStripeClient();
    await expireOpenCheckouts(stripe, stripeCustomerId);
    const live = await listLiveSubscriptions(stripe, stripeCustomerId);
    if (options.abortIfLive && live.length > 0) return "live_subscription";
    for (const sub of live) {
      await cancelOne(stripe, organizationId, sub);
    }
    return live.length > 0 ? "canceled" : "already_canceled";
  });
}
