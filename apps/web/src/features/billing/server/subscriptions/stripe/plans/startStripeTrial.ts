/* @license Enterprise */

import "server-only";

import { db } from "@hvelv/db";
import {
  createTrialSubscription,
  getTrialDays,
  type Currency,
  type Interval,
  type PlanKey,
} from "@hvelv/stripe";
import { catalogPriceForPriceId } from "@hvelv/stripe/catalog";

import { isBillingEnabled } from "@/features/billing/server/billingEnabled";
import { withUserTrialLock } from "@/features/billing/server/subscriptions/stripe/billing/locks";
import {
  liveSubscriptionConflict,
  startSubscriptionExclusive,
} from "@/features/billing/server/subscriptions/stripe/checkout/startExclusive";
import { ensureCustomer } from "@/features/billing/server/subscriptions/stripe/customers/ensureCustomer";
import { finalizeTrial } from "@/features/billing/server/subscriptions/stripe/plans/finalizeTrial";
import { countUserOtherTrials } from "@/features/billing/server/subscriptions/trial/trialLimit";
import { canStartTrial } from "@/features/billing/shared/access.ts";
import {
  hasReachedTrialLimit as limitReachedForCount,
  requiresCardForTrial,
} from "@/features/billing/shared/subscriptions/trialLimitRules";
import { ApiError } from "@/lib/api/errors";

type TrialInput = {
  organizationId: string;
  userId: string;
  userEmail: string;
  planKey: PlanKey;
  interval: Interval;
  currency: Currency;
  /** Stable per logical attempt; retries reuse it end to end. */
  idempotencyKey?: string | undefined;
};

type TrialOutcome = {
  planKey: PlanKey;
  trialEndsAt: string;
};

export async function startStripeTrial(
  input: TrialInput,
): Promise<TrialOutcome | null> {
  if (!isBillingEnabled()) return null;

  return withUserTrialLock(input.userId, async () => {
    const { customerId } = await ensureCustomer(input.organizationId);

    const existing = await db.query.OrgSubscription.findFirst({
      columns: {
        stripeSubId: true,
        status: true,
        trialEndsAt: true,
      },
      where: { organizationId: input.organizationId },
    });

    const otherTrials = await countUserOtherTrials(
      input.userId,
      input.userEmail,
      input.organizationId,
    );

    // No-card trials are never granted past the concurrent limit: these
    // users go to a card-required, trial-less checkout instead (onboarding
    // maps this code to that guidance).
    if (limitReachedForCount(otherTrials)) {
      throw new ApiError({
        code: "billing.trial_limit_reached",
        message:
          "Trial limit reached. Add a card to subscribe without a trial.",
      });
    }
    // Cardless trials are one at a time; a second concurrent trial needs a card.
    if (requiresCardForTrial(otherTrials)) {
      throw new ApiError({
        code: "billing.trial_requires_card",
        message: "Add a card to start another trial while one is running.",
      });
    }

    if (!canStartTrial(existing ?? null)) {
      throw new ApiError({
        code: "bad_request",
        message: "Organization already has an active or paid subscription",
      });
    }

    let reusedTrial = false;
    const stripeSub = await startSubscriptionExclusive(
      input.organizationId,
      customerId,
      ({ stripe, live }) => {
        const [current, ...rest] = live;
        if (current) {
          // A retry of this same start: reuse it. Another plan's trial is a
          // conflict; finalizeTrial would stamp this planKey over its prices.
          const priceRef = catalogPriceForPriceId(
            current.items.data[0]?.price.id ?? "",
          );
          if (
            rest.length === 0 &&
            current.status === "trialing" &&
            current.metadata["planKey"] === input.planKey &&
            priceRef !== null &&
            priceRef.interval === input.interval &&
            priceRef.currency === input.currency
          ) {
            reusedTrial = true;
            return Promise.resolve(current);
          }
          throw liveSubscriptionConflict();
        }
        return createTrialSubscription(stripe, {
          customerId,
          organizationId: input.organizationId,
          planKey: input.planKey,
          interval: input.interval,
          currency: input.currency,
          trialDays: getTrialDays(false),
          idempotencyKey: input.idempotencyKey ?? null,
        });
      },
    );

    const endsAt = await finalizeTrial({
      organizationId: input.organizationId,
      planKey: input.planKey,
      stripeSub,
      welcome: !reusedTrial,
      actorUserId: input.userId,
      // Already inside withUserTrialLock(input.userId) above.
      trialLockHeld: true,
    });

    return {
      planKey: input.planKey,
      trialEndsAt: endsAt.toISOString(),
    };
  });
}
