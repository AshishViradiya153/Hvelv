/* @license Enterprise */

import type Stripe from "stripe";

import {
  getPriceId,
  resolvePlanPriceIds,
  type Currency,
  type Interval,
  type PlanKey,
} from "../catalog/data.js";
import {
  MAX_EXTRA_SEATS,
  STRIPE_ADJUSTABLE_QTY_MAX,
} from "../catalog/limits.js";
import { isStripeResourceMissing } from "../client/errors.js";
import { hashedIdempotencyKey } from "../subscription/idempotencyKey.js";

type CheckoutPlan = {
  planKey: PlanKey;
  currency: Currency;
  interval: Interval;
};

function checkoutLineItems({
  planKey,
  currency,
  interval,
}: CheckoutPlan): Stripe.Checkout.SessionCreateParams.LineItem[] {
  const prices = resolvePlanPriceIds(planKey, currency, interval, 0);

  if (!prices) {
    throw new Error(
      `Missing plan price for ${planKey}/${currency}/${interval}`,
    );
  }

  return [{ price: prices.planPriceId, quantity: 1 }];
}

function seatCheckoutAddon(
  planKey: PlanKey,
  currency: Currency,
  interval: Interval,
): Stripe.Checkout.SessionCreateParams.OptionalItem | null {
  const seatPriceId = getPriceId({
    planKey,
    currency,
    interval,
    kind: "extraUser",
  });

  if (!seatPriceId) return null;

  // The product cap also applies in hosted Checkout, otherwise a customer can
  // dial seats past the server-enforced plan limit before paying.
  const maximum = Math.min(STRIPE_ADJUSTABLE_QTY_MAX, MAX_EXTRA_SEATS);

  return {
    price: seatPriceId,
    quantity: 1,
    adjustable_quantity: {
      enabled: true,
      minimum: 0,
      maximum,
    },
  };
}

/** Expire open subscription checkouts so no stale tab can still be paid. */
export async function expireOpenCheckouts(
  stripe: Stripe,
  customerId: string,
  maxPages = Number.POSITIVE_INFINITY,
): Promise<void> {
  let startingAfter: string | undefined;
  for (let page = 0; page < maxPages; page += 1) {
    const list = await stripe.checkout.sessions.list({
      customer: customerId,
      status: "open",
      limit: 100,
      ...(startingAfter ? { starting_after: startingAfter } : {}),
    });
    for (const session of list.data) {
      if (session.mode !== "subscription") continue;
      // Expire every actor's open sessions: two admins completing
      // concurrent checkouts would otherwise create two billed
      // subscriptions on one customer.
      try {
        await stripe.checkout.sessions.expire(session.id);
      } catch (error) {
        let current;
        try {
          current = await stripe.checkout.sessions.retrieve(session.id);
        } catch (retrieveError) {
          if (isStripeResourceMissing(retrieveError)) continue;
          console.error("[stripe] Failed to expire or re-check open checkout", {
            sessionId: session.id,
            error,
            retrieveError,
          });
          continue;
        }
        if (current.status === "open") throw error;
      }
    }
    if (!list.has_more) return;
    startingAfter = list.data.at(-1)?.id;
    if (!startingAfter) return;
  }
}

/** Statuses that bill now or can start billing without a new checkout. */
const LIVE_SUB_STATUSES: ReadonlySet<Stripe.Subscription.Status> = new Set([
  "active",
  "trialing",
  "past_due",
  "unpaid",
  "paused",
  "incomplete",
]);

export async function listLiveSubscriptions(
  stripe: Stripe,
  customerId: string,
  maxPages = Number.POSITIVE_INFINITY,
): Promise<Stripe.Subscription[]> {
  const live: Stripe.Subscription[] = [];
  let startingAfter: string | undefined;
  for (let page = 0; page < maxPages; page += 1) {
    const list = await stripe.subscriptions.list({
      customer: customerId,
      status: "all",
      limit: 100,
      ...(startingAfter ? { starting_after: startingAfter } : {}),
    });
    for (const sub of list.data) {
      if (LIVE_SUB_STATUSES.has(sub.status)) live.push(sub);
    }
    if (!list.has_more) return live;
    startingAfter = list.data.at(-1)?.id;
    if (!startingAfter) return live;
  }
  return live;
}

type CheckoutInput = CheckoutPlan & {
  customerId: string;
  successUrl: string;
  cancelUrl: string;
  metadata: Record<string, string>;
  trialPeriodDays?: number;
};

type CardSubscription = CheckoutPlan & {
  customerId: string;
  metadata: Record<string, string>;
  /** Absent/0 = paid subscription, no trial (trial-limit reached). */
  trialPeriodDays?: number | undefined;
  actorUserId: string;
};

export async function createCardSetupSubscription(
  stripe: Stripe,
  input: CardSubscription,
): Promise<Stripe.Subscription> {
  const prices = resolvePlanPriceIds(
    input.planKey,
    input.currency,
    input.interval,
    0,
  );
  if (!prices) {
    throw new Error(
      `Missing plan price for ${input.planKey}/${input.currency}/${input.interval}`,
    );
  }

  const idempotencyKey = hashedIdempotencyKey("card-setup-subscription", [
    input.metadata["organizationId"] ?? "",
    input.actorUserId,
    input.customerId,
    input.planKey,
    input.currency,
    input.interval,
    input.trialPeriodDays ?? 0,
  ]);

  return stripe.subscriptions.create(
    {
      customer: input.customerId,
      items: [{ price: prices.planPriceId, quantity: 1 }],
      metadata: { ...input.metadata, actorUserId: input.actorUserId },
      payment_behavior: "default_incomplete",
      payment_settings: { save_default_payment_method: "on_subscription" },
      automatic_tax: { enabled: false },
      ...(input.trialPeriodDays && input.trialPeriodDays > 0
        ? {
            trial_period_days: input.trialPeriodDays,
            trial_settings: {
              end_behavior: {
                missing_payment_method: "create_invoice" as const,
              },
            },
          }
        : {}),
      expand: ["pending_setup_intent", "latest_invoice.confirmation_secret"],
    },
    { idempotencyKey },
  );
}

export function subscriptionClientSecret(subscription: Stripe.Subscription): {
  clientSecret: string;
  intentType: "setup" | "payment";
  amountDueNow: number;
} | null {
  const setupIntent = subscription.pending_setup_intent;
  if (
    setupIntent &&
    typeof setupIntent !== "string" &&
    setupIntent.client_secret &&
    setupIntent.status !== "succeeded" &&
    setupIntent.status !== "canceled"
  ) {
    return {
      clientSecret: setupIntent.client_secret,
      intentType: "setup",
      amountDueNow: 0,
    };
  }
  const invoice = subscription.latest_invoice;
  if (!invoice || typeof invoice === "string" || invoice.status !== "open") {
    return null;
  }
  const confirmation = invoice.confirmation_secret;
  if (!confirmation?.client_secret) return null;
  return {
    clientSecret: confirmation.client_secret,
    intentType: "payment",
    amountDueNow: invoice.amount_remaining,
  };
}

export async function createCheckout(
  stripe: Stripe,
  input: CheckoutInput,
): Promise<Stripe.Checkout.Session> {
  const lineItems = checkoutLineItems(input);
  const extraUserAddon = seatCheckoutAddon(
    input.planKey,
    input.currency,
    input.interval,
  );

  const withTrial =
    typeof input.trialPeriodDays === "number" && input.trialPeriodDays > 0;
  // Fresh key per attempt: open sessions are expired under the start lock, so
  // a reused key would replay an already-expired Checkout Session.
  const idempotencyKey = hashedIdempotencyKey("checkout-session", [
    input.metadata["organizationId"] ?? "",
    input.customerId,
    input.planKey,
    input.currency,
    input.interval,
    input.successUrl,
    input.cancelUrl,
    input.trialPeriodDays ?? 0,
  ]);

  return stripe.checkout.sessions.create(
    {
      mode: "subscription",
      customer: input.customerId,
      currency: input.currency,
      line_items: lineItems,
      ...(extraUserAddon ? { optional_items: [extraUserAddon] } : {}),
      success_url: input.successUrl,
      cancel_url: input.cancelUrl,
      metadata: input.metadata,
      customer_update: { address: "auto", name: "auto" },
      automatic_tax: { enabled: false },
      saved_payment_method_options: {
        allow_redisplay_filters: ["always", "limited", "unspecified"],
      },
      subscription_data: {
        metadata: input.metadata,
        ...(withTrial
          ? {
              trial_period_days: input.trialPeriodDays,
              trial_settings: {
                end_behavior: {
                  missing_payment_method: "create_invoice" as const,
                },
              },
            }
          : {}),
      },
      ...(withTrial
        ? {
            payment_method_collection: "always" as const,
          }
        : {}),
      allow_promotion_codes: true,
    },
    { idempotencyKey },
  );
}
