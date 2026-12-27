/* @license Enterprise */

import type Stripe from "stripe";

import { asCurrency, type Currency, type Interval } from "../catalog/data.js";
import { refId } from "./paymentMethod.js";

/** Subscription data no retry can fix (catalog drift, missing ownership). */
export class SubscriptionDataError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SubscriptionDataError";
  }
}

export function subCurrency(sub: Stripe.Subscription): Currency {
  return asCurrency(sub.currency);
}

export function subInterval(sub: Stripe.Subscription): Interval {
  // Derive from ALL items: seat-first/mixed lists must not misread the
  // interval, and disagreement is a data error, not a silent default.
  const intervals = new Set(
    sub.items.data
      .map((item) => item.price.recurring?.interval)
      .filter(
        (interval): interval is "month" | "year" =>
          interval === "month" || interval === "year",
      ),
  );
  if (intervals.size === 1) {
    return intervals.has("year") ? "year" : "month";
  }
  throw new SubscriptionDataError(
    `Subscription ${sub.id} has missing or mixed item intervals`,
  );
}

export function subCustomerId(sub: Stripe.Subscription): string {
  const customerId = refId(sub.customer);
  if (!customerId) {
    throw new SubscriptionDataError(
      `Subscription ${sub.id} is missing customer id`,
    );
  }
  return customerId;
}
