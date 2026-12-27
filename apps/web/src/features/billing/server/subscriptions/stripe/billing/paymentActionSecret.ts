/* @license Enterprise */

import "server-only";

import { db } from "@hvelv/db";

import {
  findSubscriptionClientSecret,
  type SubscriptionPaymentAction,
} from "@/features/billing/shared/subscriptions/card/paymentSecret";

import { getStripeClient } from "./client";

/** Live secret lookup; secret-less subscription → null (never throws). */
export async function getPaymentActionSecret(
  organizationId: string,
  stripe = getStripeClient(),
): Promise<SubscriptionPaymentAction | null> {
  const row = await db.query.OrgSubscription.findFirst({
    columns: {
      stripeCustomerId: true,
      stripeSubId: true,
    },
    where: { organizationId },
  });
  if (!row?.stripeCustomerId || !row.stripeSubId) return null;

  const subscription = await stripe.subscriptions.retrieve(row.stripeSubId, {
    expand: ["pending_setup_intent", "latest_invoice.confirmation_secret"],
  });

  return findSubscriptionClientSecret(subscription, row.stripeCustomerId);
}
