/* @license Enterprise */

import "server-only";

import type Stripe from "stripe";

import { hasPaymentMethod } from "@hvelv/stripe";

import { isBillingEnabled } from "@/features/billing/server/billingEnabled";
import { getStripeClient } from "@/features/billing/server/subscriptions/stripe/billing/client";

type CardLookupInput = {
  stripeCustomerId: string | null;
  stripeSubId: string | null;
};

/** A failed Stripe lookup stays visible to retrying callers instead of flattening to "unknown". */
export type HasCardLookupResult =
  { ok: true; value: boolean | null } | { ok: false; error: unknown };

export async function resolveHasCardResult(
  input: CardLookupInput,
): Promise<HasCardLookupResult> {
  if (!isBillingEnabled() || !input.stripeCustomerId) {
    return { ok: true, value: null };
  }

  try {
    const stripe = getStripeClient();

    let known = false;
    if (input.stripeSubId) {
      const sub = await stripe.subscriptions.retrieve(input.stripeSubId, {
        expand: ["default_payment_method", "customer"],
      });
      const customerField: unknown = sub.customer;
      const customer =
        customerField !== null &&
        typeof customerField === "object" &&
        !("deleted" in customerField && customerField.deleted)
          ? (customerField as Stripe.Customer)
          : null;
      known = hasPaymentMethod(sub, customer);
    } else {
      const customer = await stripe.customers.retrieve(input.stripeCustomerId, {
        expand: ["invoice_settings.default_payment_method"],
      });
      if (customer.deleted) return { ok: true, value: false };
      known = hasPaymentMethod({}, customer);
    }
    if (known) return { ok: true, value: true };

    // No default method does not mean no card: a non-default attached card
    // still counts.
    const paymentMethods = await stripe.customers.listPaymentMethods(
      input.stripeCustomerId,
      { limit: 1 },
    );
    return { ok: true, value: paymentMethods.data.length > 0 };
  } catch (error) {
    console.error("[resolveHasCardResult] Failed:", error);
    return { ok: false, error };
  }
}
