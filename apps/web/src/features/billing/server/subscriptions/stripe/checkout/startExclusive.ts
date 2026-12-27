/* @license Enterprise */

import "server-only";

import type Stripe from "stripe";

import {
  expireOpenCheckouts,
  hashedIdempotencyKey,
  isIncompleteStatus,
  listLiveSubscriptions,
} from "@hvelv/stripe";

import { getStripeClient } from "@/features/billing/server/subscriptions/stripe/billing/client";
import { withSubscriptionStartLock } from "@/features/billing/server/subscriptions/stripe/billing/locks";
import { ApiError } from "@/lib/api/errors";

type StartContext = {
  stripe: Stripe;
  /** Blocking live subscriptions in Stripe right now, checked under the lock.
   * Stale `incomplete*` subscriptions are canceled before this is built. */
  live: Stripe.Subscription[];
};

export function liveSubscriptionConflict(): ApiError {
  return new ApiError({
    code: "billing.subscription_exists",
    message:
      "This organization already has a subscription. Refresh the billing page.",
  });
}

/** Idempotent cancel: a retried request cannot mint a second cancellation. */
export async function cancelIncomplete(
  stripe: Stripe,
  subscriptionId: string,
): Promise<Stripe.Subscription> {
  try {
    return await stripe.subscriptions.cancel(subscriptionId, undefined, {
      idempotencyKey: hashedIdempotencyKey(
        "cancel-stale-incomplete-sub",
        [subscriptionId],
        "stable",
      ),
    });
  } catch (error) {
    // A concurrent delivery may have canceled it already: desired state reached.
    const current = await stripe.subscriptions
      .retrieve(subscriptionId)
      .catch(() => null);
    if (
      current &&
      (current.status === "canceled" || current.status === "incomplete_expired")
    ) {
      return current;
    }
    throw error;
  }
}

/** Failed payments and abandoned card setups never block a retry: cancel them under the lock. */
async function cancelStaleIncomplete(
  stripe: Stripe,
  live: Stripe.Subscription[],
  keepIncomplete: ((sub: Stripe.Subscription) => boolean) | undefined,
): Promise<Stripe.Subscription[]> {
  const blocking: Stripe.Subscription[] = [];
  for (const sub of live) {
    const incomplete = isIncompleteStatus(sub.status);
    // A matching incomplete subscription lets a reopened card dialog resume.
    if (incomplete && keepIncomplete?.(sub) === true) {
      blocking.push(sub);
      continue;
    }
    if (incomplete) {
      try {
        await cancelIncomplete(stripe, sub.id);
      } catch (error) {
        console.error(
          "[billing] failed to cancel stale incomplete subscription",
          {
            subscriptionId: sub.id,
            error,
          },
        );
        blocking.push(sub);
      }
      continue;
    }
    blocking.push(sub);
  }
  return blocking;
}

type StartSubscriptionOptions = {
  /** Keep an incomplete card subscription matching this selection. */
  keepIncomplete?: ((sub: Stripe.Subscription) => boolean) | undefined;
};

/** The only way to start a subscription: lock, check Stripe, expire open checkouts, create. */
export async function startSubscriptionExclusive<T>(
  organizationId: string,
  customerId: string,
  create: (ctx: StartContext) => Promise<T>,
  options: StartSubscriptionOptions = {},
): Promise<T> {
  return withSubscriptionStartLock(organizationId, async () => {
    // Short timeout/retries: these calls hold the org's DB advisory lock.
    const stripe = getStripeClient({ timeout: 10_000, maxNetworkRetries: 0 });
    const listed = await listLiveSubscriptions(stripe, customerId);
    const live = await cancelStaleIncomplete(
      stripe,
      listed,
      options.keepIncomplete,
    );
    await expireOpenCheckouts(stripe, customerId);
    return create({ stripe, live });
  });
}
