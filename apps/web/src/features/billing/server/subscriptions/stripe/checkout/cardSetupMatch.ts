import type Stripe from "stripe";

import { catalogPriceForPriceId } from "@hvelv/stripe/catalog";

import {
  cardSetupPriceMatches,
  type CardSetupIdentity,
} from "./cardSetupPrice.ts";

export function cardSetupMatches(
  sub: Stripe.Subscription,
  input: CardSetupIdentity,
): boolean {
  if (sub.metadata["organizationId"] !== input.organizationId) return false;
  if (sub.metadata["planKey"] !== input.planKey) return false;
  const ref = catalogPriceForPriceId(sub.items.data[0]?.price.id ?? "");
  return cardSetupPriceMatches(ref, input);
}
