/* @license Enterprise */

import type Stripe from "stripe";

export function refId(
  value: string | { id: string } | null | undefined,
): string | null {
  if (!value) return null;
  return typeof value === "string" ? value : value.id;
}

export function hasPaymentMethod(
  stripeSub: {
    default_payment_method?: string | { id: string } | null;
  },
  customer?: Stripe.Customer | null,
): boolean {
  if (refId(stripeSub.default_payment_method)) return true;
  if (refId(customer?.invoice_settings.default_payment_method)) return true;
  return false;
}
