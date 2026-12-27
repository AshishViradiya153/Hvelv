/* @license Enterprise */

import "server-only";

import type Stripe from "stripe";

import { db } from "@hvelv/db";
import {
  isStripeResourceMissing,
  createCheckout as stripeCheckout,
  type Currency,
  type Interval,
  type PlanKey,
} from "@hvelv/stripe";

import {
  billingSettingsUrl,
  getStripeClient,
} from "@/features/billing/server/subscriptions/stripe/billing/client";
import {
  liveSubscriptionConflict,
  startSubscriptionExclusive,
} from "@/features/billing/server/subscriptions/stripe/checkout/startExclusive";
import {
  clearStripeCustomerRefs,
  ensureCustomer,
  probeStripeCustomer,
} from "@/features/billing/server/subscriptions/stripe/customers/ensureCustomer";
import type { CheckoutUrl } from "@/features/billing/server/types";
import { canStartCheckout } from "@/features/billing/shared/subscriptions/subscriptionView.ts";
import { ApiError } from "@/lib/api/errors";

type CheckoutInput = {
  organizationId: string;
  organizationSlug: string;
  planKey: PlanKey;
  interval: Interval;
  currency: Currency;
};

async function hostedCheckout(
  stripe: Stripe,
  input: CheckoutInput,
  customerId: string,
  successUrl: string,
  cancelUrl: string,
): Promise<{ id: string; url: string }> {
  const session = await stripeCheckout(stripe, {
    customerId,
    planKey: input.planKey,
    currency: input.currency,
    interval: input.interval,
    successUrl,
    cancelUrl,
    metadata: {
      organizationId: input.organizationId,
      planKey: input.planKey,
    },
  });

  if (!session.url) {
    throw new ApiError({
      code: "internal_server_error",
      message: "Failed to create checkout session",
    });
  }

  return { id: session.id, url: session.url };
}

export async function createCheckout(
  input: CheckoutInput,
): Promise<CheckoutUrl> {
  const sub = await db.query.OrgSubscription.findFirst({
    columns: {
      status: true,
      stripeSubId: true,
      stripeCustomerId: true,
      plan: true,
    },
    where: { organizationId: input.organizationId },
  });

  if (sub?.status === "trialing") {
    throw new ApiError({
      code: "billing.trial_checkout_unavailable",
      message:
        "Finish billing on the Billing page - update your trial plan or add a card. Checkout starts after the trial ends.",
    });
  }

  const checkoutUnavailable = () =>
    new ApiError({
      code: "billing.checkout_unavailable",
      message: "Checkout is not available for the current subscription state",
    });

  if (!canStartCheckout(sub ?? null)) {
    // A deleted customer leaves a live-looking row: clear it so checkout can
    // restart instead of failing on a subscription that no longer exists.
    const staleCustomerId = sub?.stripeCustomerId;
    if (
      !staleCustomerId ||
      (await probeStripeCustomer(getStripeClient(), staleCustomerId)) !== "gone"
    ) {
      throw checkoutUnavailable();
    }
    await clearStripeCustomerRefs({
      organizationId: input.organizationId,
      stripeCustomerId: staleCustomerId,
    });
  }

  const { customerId } = await ensureCustomer(input.organizationId);
  const successUrl = billingSettingsUrl(
    input.organizationSlug,
    "checkout=success",
  );
  const cancelUrl = billingSettingsUrl(
    input.organizationSlug,
    "checkout=cancel",
  );

  const runCheckout = (customerForSession: string) =>
    startSubscriptionExclusive(
      input.organizationId,
      customerForSession,
      ({ stripe, live }) => {
        if (live.length > 0) throw liveSubscriptionConflict();
        return hostedCheckout(
          stripe,
          input,
          customerForSession,
          successUrl,
          cancelUrl,
        );
      },
    );

  let session: { id: string; url: string };
  try {
    session = await runCheckout(customerId);
  } catch (error) {
    if (!isStripeResourceMissing(error)) throw error;
    // The customer vanished between ensure and the Stripe call: drop the
    // stale refs, mint a fresh customer and retry once.
    await clearStripeCustomerRefs({
      organizationId: input.organizationId,
      stripeCustomerId: customerId,
    });
    const fresh = await ensureCustomer(input.organizationId);
    session = await runCheckout(fresh.customerId);
  }
  return { url: session.url };
}
