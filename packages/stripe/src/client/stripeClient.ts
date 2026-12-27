/* @license Enterprise */

import Stripe from "stripe";

export const STRIPE_API_VERSION =
  "2026-11-18.endive" as const satisfies Stripe.LatestApiVersion;

type StripeOptions = {
  apiKey: string;
  timeout?: number;
  maxNetworkRetries?: number;
};

export function createStripeClient(opts: StripeOptions): Stripe {
  return new Stripe(opts.apiKey, {
    apiVersion: STRIPE_API_VERSION,
    typescript: true,
    maxNetworkRetries: opts.maxNetworkRetries ?? 2,
    timeout: opts.timeout ?? 30_000,
  });
}
