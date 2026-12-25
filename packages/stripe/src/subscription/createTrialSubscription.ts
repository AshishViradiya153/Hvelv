/* @license Enterprise */

import type Stripe from "stripe";

import {
  getPriceId,
  type Currency,
  type Interval,
  type PlanKey,
} from "../catalog/data.js";
import { hashedIdempotencyKey } from "./idempotencyKey.js";

type TrialInput = {
  customerId: string;
  organizationId: string;
  planKey: PlanKey;
  interval: Interval;
  currency: Currency;
  trialDays: number;
  idempotencyKey?: string | null;
};

function planPriceId(input: TrialInput): string {
  const priceId = getPriceId({
    planKey: input.planKey,
    currency: input.currency,
    interval: input.interval,
    kind: "plan",
  });
  if (!priceId) {
    throw new Error(
      `Missing plan price for ${input.planKey}/${input.currency}/${input.interval}`,
    );
  }
  return priceId;
}

export async function createTrialSubscription(
  stripe: Stripe,
  input: TrialInput,
): Promise<Stripe.Subscription> {
  const priceId = planPriceId(input);

  const idempotencyKey = hashedIdempotencyKey(
    "org-trial",
    [
      input.organizationId,
      input.customerId,
      input.planKey,
      input.currency,
      input.interval,
      input.trialDays,
    ],
    input.idempotencyKey,
  );

  return stripe.subscriptions.create(
    {
      customer: input.customerId,
      items: [{ price: priceId, quantity: 1 }],
      metadata: {
        organizationId: input.organizationId,
        planKey: input.planKey,
      },
      trial_period_days: input.trialDays,
      trial_settings: {
        end_behavior: {
          missing_payment_method: "create_invoice",
        },
      },
      automatic_tax: { enabled: false },
      collection_method: "charge_automatically",
      payment_settings: {
        save_default_payment_method: "on_subscription",
      },
    },
    {
      idempotencyKey,
    },
  );
}

export async function cancelTrialSubscription(
  stripe: Stripe,
  subscriptionId: string,
  idempotencyKey?: string | null,
): Promise<Stripe.Subscription> {
  return stripe.subscriptions.cancel(
    subscriptionId,
    {
      prorate: false,
      invoice_now: false,
    },
    {
      idempotencyKey: hashedIdempotencyKey(
        "trial-cancel",
        [subscriptionId],
        idempotencyKey ?? "stable",
      ),
    },
  );
}

export async function endTrialNow(
  stripe: Stripe,
  subscriptionId: string,
  idempotencyKey?: string | null,
): Promise<Stripe.Subscription> {
  return stripe.subscriptions.update(
    subscriptionId,
    {
      trial_end: "now",
    },
    {
      idempotencyKey: hashedIdempotencyKey(
        "trial-end",
        [subscriptionId],
        idempotencyKey ?? "stable",
      ),
    },
  );
}
