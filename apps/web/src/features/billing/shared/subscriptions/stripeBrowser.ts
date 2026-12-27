/* @license Enterprise */

import type { Stripe } from "@stripe/stripe-js";
import { loadStripe } from "@stripe/stripe-js/pure";

let stripePromise: Promise<Stripe> | null = null;

export function getStripe(): Promise<Stripe> {
  if (typeof window === "undefined") {
    return Promise.reject(
      new Error("Stripe.js is only available in the browser"),
    );
  }

  const key = process.env["NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY"]?.["trim"]();
  if (!key) {
    return Promise.reject(
      new Error("Missing NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY"),
    );
  }

  if (!stripePromise) {
    stripePromise = loadStripe(key)
      .then((stripe) => {
        if (!stripe) {
          stripePromise = null;
          throw new Error("Failed to load Stripe.js");
        }
        return stripe;
      })
      .catch((error: unknown) => {
        stripePromise = null;
        throw error instanceof Error
          ? error
          : new Error("Failed to load Stripe.js");
      });
  }

  return stripePromise;
}
