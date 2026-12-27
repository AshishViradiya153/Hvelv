/* @license Enterprise */

import "server-only";

import type Stripe from "stripe";

import { asPlanKey, getTrialDays, refId, type PlanKey } from "@hvelv/stripe";
import { isPlanInProductPath } from "@hvelv/stripe/catalog";

import { isBillingEnabled } from "@/features/billing/server/billingEnabled";
import { trySyncEntitlements } from "@/features/billing/server/license";
import { getStripeClient } from "@/features/billing/server/subscriptions/stripe/billing/client";
import { cancelDuplicateLiveSubscriptions } from "@/features/billing/server/subscriptions/stripe/billing/duplicateSubGuard";
import { syncFromStripe } from "@/features/billing/server/subscriptions/stripe/billing/syncSubscription";
import { persistPaymentMethod } from "@/features/billing/server/subscriptions/stripe/customers/persistPaymentMethod";
import { finalizeTrial } from "@/features/billing/server/subscriptions/stripe/plans/finalizeTrial";
import { ApiError } from "@/lib/api/errors";

type FinishCardResult = {
  planKey: PlanKey;
  trialEndsAt: string;
  trialDays: number;
  /** False for trial-limit-reached paid checkouts (no trial was granted). */
  trial: boolean;
};

async function waitForSubscription(
  stripe: ReturnType<typeof getStripeClient>,
  subscriptionId: string,
): Promise<Stripe.Subscription | null> {
  for (let i = 0; i < 8; i++) {
    const sub = await stripe.subscriptions.retrieve(subscriptionId);
    if (sub.status === "trialing" || sub.status === "active") return sub;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return null;
}

async function markCardPresent(
  organizationId: string,
  subscription: Stripe.Subscription,
): Promise<string | null> {
  const customerId = refId(subscription.customer);
  if (!customerId) return null;
  await persistPaymentMethod({
    organizationId,
    stripeCustomerId: customerId,
    hasPaymentMethod: true,
  });
  return customerId;
}

export async function finishCardSession(input: {
  organizationId: string;
  subscriptionId: string;
  /** Requested product path, validated before any mutation below. */
  productPath?: "document" | "dataroom" | undefined;
}): Promise<FinishCardResult> {
  if (!isBillingEnabled()) {
    throw new ApiError({
      code: "internal_server_error",
      message: "Billing is not enabled",
    });
  }

  const stripe = getStripeClient();
  const pending = await stripe.subscriptions.retrieve(input.subscriptionId);

  if (pending.metadata["organizationId"] !== input.organizationId) {
    throw new ApiError({
      code: "forbidden",
      message: "Subscription does not belong to this organization",
    });
  }

  const isTrialSession = pending.metadata["trialWithCard"] === "true";
  const planKey = asPlanKey(pending.metadata["planKey"]);
  if (!planKey) {
    throw new ApiError({
      code: "bad_request",
      message: "Subscription has invalid plan metadata",
    });
  }
  if (input.productPath && !isPlanInProductPath(planKey, input.productPath)) {
    throw new ApiError({
      code: "bad_request",
      message: "Plan is not available for this product path",
    });
  }
  const trialDays = isTrialSession ? getTrialDays(true) : 0;

  const stripeSub = await waitForSubscription(stripe, input.subscriptionId);
  if (!stripeSub) {
    throw new ApiError({
      code: "trial_not_ready",
      message: "Trial subscription is not ready yet. Please try again.",
    });
  }

  // Paid (limit-reached) session: sync generically, report non-trial finish.
  if (!isTrialSession) {
    await syncFromStripe(stripeSub, {
      organizationId: input.organizationId,
      planKey,
      force: true,
    });
    const paidCustomerId = await markCardPresent(
      input.organizationId,
      stripeSub,
    );
    if (paidCustomerId) {
      await trySyncEntitlements(stripe, {
        organizationId: input.organizationId,
        stripeCustomerId: paidCustomerId,
      });
    }
    const periodEnd = stripeSub.items.data[0]?.current_period_end;
    return {
      planKey,
      trial: false,
      trialEndsAt: new Date(
        (stripeSub.trial_end ?? periodEnd ?? stripeSub.created) * 1000,
      ).toISOString(),
      trialDays: 0,
    };
  }

  const actorUserId = pending.metadata["actorUserId"];
  if (!actorUserId) {
    throw new ApiError({
      code: "bad_request",
      message: "Subscription has invalid actor metadata",
    });
  }
  const endsAt = await finalizeTrial({
    organizationId: input.organizationId,
    planKey,
    stripeSub,
    actorUserId,
  });

  const customerId = await markCardPresent(input.organizationId, stripeSub);
  try {
    if (customerId) {
      await cancelDuplicateLiveSubscriptions({
        organizationId: input.organizationId,
        stripeCustomerId: customerId,
        keepSubId: input.subscriptionId,
      });
    }
  } catch (error) {
    console.error(
      "[billing] duplicate-subscription guard failed on card setup",
      {
        organizationId: input.organizationId,
        error,
      },
    );
  }

  // finalizeTrial may have stripped the trial at completion (trial
  // limit reached): report what was actually granted, not the nominal days.
  const grantedTrialDays =
    endsAt.getTime() > Date.now() + 60 * 60 * 1000 ? trialDays : 0;
  return {
    planKey,
    trial: grantedTrialDays > 0,
    trialEndsAt: endsAt.toISOString(),
    trialDays: grantedTrialDays,
  };
}
