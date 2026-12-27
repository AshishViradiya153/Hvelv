/* @license Enterprise */

import "server-only";

import type Stripe from "stripe";

import { db } from "@hvelv/db";
import {
  createCardSetupSubscription,
  getTrialDays,
  isIncompleteStatus,
  isStripeResourceMissing,
  subscriptionClientSecret,
  type Currency,
  type Interval,
  type PlanKey,
} from "@hvelv/stripe";

import { isBillingEnabled } from "@/features/billing/server/billingEnabled";
import { withUserTrialLock } from "@/features/billing/server/subscriptions/stripe/billing/locks";
import { cardSetupMatches } from "@/features/billing/server/subscriptions/stripe/checkout/cardSetupMatch.ts";
import {
  cancelIncomplete,
  liveSubscriptionConflict,
  startSubscriptionExclusive,
} from "@/features/billing/server/subscriptions/stripe/checkout/startExclusive";
import { ensureCustomer } from "@/features/billing/server/subscriptions/stripe/customers/ensureCustomer";
import { hasReachedTrialLimit } from "@/features/billing/server/subscriptions/trial/trialLimit";
import { canStartTrial } from "@/features/billing/shared/access.ts";
import { ApiError } from "@/lib/api/errors";

type CardInput = {
  organizationId: string;
  planKey: PlanKey;
  interval: Interval;
  currency: Currency;
  actorUserId: string;
  actorEmail: string;
};

type CardSession = {
  clientSecret: string;
  subscriptionId: string;
  intentType: "setup" | "payment";
  mode: "setup" | "subscription";
  /** Smallest currency unit actually due at confirmation (0 for setup/trial). */
  amount: number;
};

function toCardSession(
  subscriptionId: string,
  payment: NonNullable<ReturnType<typeof subscriptionClientSecret>>,
): CardSession {
  return {
    clientSecret: payment.clientSecret,
    subscriptionId,
    intentType: payment.intentType,
    mode: payment.intentType === "setup" ? "setup" : "subscription",
    amount: payment.amountDueNow,
  };
}

/** Reuse a pending intent when the dialog is reopened instead of creating a second subscription. */
async function findResumableSession(
  stripe: Stripe,
  live: Stripe.Subscription[],
  input: CardInput,
  preferredId: string | null,
): Promise<CardSession | null> {
  // Resume the tracked subscription first so the billing row keeps its id.
  const ordered = [...live].sort(
    (a, b) => Number(b.id === preferredId) - Number(a.id === preferredId),
  );
  for (const sub of ordered) {
    if (!cardSetupMatches(sub, input)) continue;
    let expanded: Stripe.Subscription;
    try {
      expanded = await stripe.subscriptions.retrieve(sub.id, {
        expand: ["pending_setup_intent", "latest_invoice.confirmation_secret"],
      });
    } catch (error) {
      // Canceled between list and retrieve: nothing left to resume.
      if (isStripeResourceMissing(error)) continue;
      throw error;
    }
    const payment = subscriptionClientSecret(expanded);
    if (payment) return toCardSession(expanded.id, payment);
  }
  return null;
}

export async function createCardSession(
  input: CardInput,
): Promise<CardSession> {
  if (!isBillingEnabled()) {
    throw new ApiError({
      code: "internal_server_error",
      message: "Billing is not enabled",
    });
  }

  return withUserTrialLock(input.actorUserId, async () => {
    const existing = await db.query.OrgSubscription.findFirst({
      columns: { status: true, stripeSubId: true, trialEndsAt: true },
      where: { organizationId: input.organizationId },
    });

    // Past the concurrent-trial limit the card checkout runs trial-less:
    // the user subscribes paid instead of being blocked.
    const trialLimitReached = await hasReachedTrialLimit(
      input.actorUserId,
      input.actorEmail,
      input.organizationId,
    );

    const trialDays = trialLimitReached ? undefined : getTrialDays(true);
    const { customerId } = await ensureCustomer(input.organizationId);
    const metadata: Record<string, string> = {
      organizationId: input.organizationId,
      planKey: input.planKey,
      interval: input.interval,
      currency: input.currency,
      ...(trialDays ? { trialWithCard: "true" } : {}),
    };

    const result = await startSubscriptionExclusive(
      input.organizationId,
      customerId,
      async ({ stripe, live }) => {
        // An active subscription always wins over a leftover card setup.
        if (live.some((sub) => !isIncompleteStatus(sub.status))) {
          throw liveSubscriptionConflict();
        }
        const resumable = await findResumableSession(
          stripe,
          live,
          input,
          existing?.stripeSubId ?? null,
        );
        if (resumable) {
          for (const sub of live) {
            if (sub.id !== resumable.subscriptionId) {
              await cancelIncomplete(stripe, sub.id);
            }
          }
          return { resumed: true as const, setup: resumable };
        }
        // No reusable secret: reset the abandoned attempts and start clean.
        for (const sub of live) {
          await cancelIncomplete(stripe, sub.id);
        }
        if (!canStartTrial(existing ?? null)) {
          throw new ApiError({
            code: "bad_request",
            message: "Organization already has an active or paid subscription",
          });
        }
        const subscription = await createCardSetupSubscription(stripe, {
          customerId,
          planKey: input.planKey,
          currency: input.currency,
          interval: input.interval,
          metadata,
          trialPeriodDays: trialDays,
          actorUserId: input.actorUserId,
        });
        return { resumed: false as const, subscription };
      },
      {
        keepIncomplete: (sub) => cardSetupMatches(sub, input),
      },
    );

    if (result.resumed) return result.setup;

    const payment = subscriptionClientSecret(result.subscription);
    if (!payment) {
      throw new ApiError({
        code: "internal_server_error",
        message: "Failed to create card setup intent",
      });
    }

    return toCardSession(result.subscription.id, payment);
  });
}
