import "server-only";

import type Stripe from "stripe";

import { db } from "@hvelv/db";

import { syncEntitlements } from "@/features/billing/server/license";
import { getStripeClient } from "@/features/billing/server/subscriptions/stripe/billing/client";

export async function handleEntitlementsUpdated(
  summary: Stripe.Entitlements.ActiveEntitlementSummary,
): Promise<void> {
  const billingCustomer = await db.query.BillingCustomer.findFirst({
    columns: { organizationId: true },
    where: { stripeCustomerId: summary.customer },
  });
  if (!billingCustomer) {
    throw new Error(
      `Billing customer not found for Stripe customer ${summary.customer}`,
    );
  }
  // Read the full, current Stripe summary: the event's embedded list can be
  // paginated and an older retry must not overwrite a newer state.
  await syncEntitlements(getStripeClient(), {
    organizationId: billingCustomer.organizationId,
    stripeCustomerId: summary.customer,
  });
}
