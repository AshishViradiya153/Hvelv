/* @license Enterprise */

import "server-only";

import { db } from "@hvelv/db";
import { hasScheduledCancel, resumeSubscription } from "@hvelv/stripe";

import { getStripeClient } from "@/features/billing/server/subscriptions/stripe/billing/client";
import { withBillingWriteLock } from "@/features/billing/server/subscriptions/stripe/billing/locks";
import { syncFromStripe } from "@/features/billing/server/subscriptions/stripe/billing/syncSubscription";
import { ApiError } from "@/lib/api/errors";

export async function continuePlan(
  organizationId: string,
): Promise<{ success: true }> {
  return withBillingWriteLock(organizationId, async () => {
    const sub = await db.query.OrgSubscription.findFirst({
      columns: {
        stripeSubId: true,
        status: true,
        cancelAtEnd: true,
      },
      where: { organizationId },
    });

    if (
      !sub?.stripeSubId ||
      (sub.status !== "active" && sub.status !== "trialing")
    ) {
      throw new ApiError({
        code: "bad_request",
        message: "No scheduled cancellation to continue",
      });
    }

    const stripe = getStripeClient();
    if (!sub.cancelAtEnd) {
      // DB may lag a just-completed continue: verify against live Stripe
      // and treat already-continued as success (retry-safe).
      const live = await stripe.subscriptions.retrieve(sub.stripeSubId);
      if (!hasScheduledCancel(live)) {
        return { success: true };
      }
    }
    const updated = await resumeSubscription(stripe, sub.stripeSubId);
    await syncFromStripe(updated);

    return { success: true };
  });
}
