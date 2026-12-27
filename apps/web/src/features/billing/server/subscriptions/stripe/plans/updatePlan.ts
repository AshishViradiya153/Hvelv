/* @license Enterprise */

import "server-only";

import { MAX_EXTRA_SEATS } from "@hvelv/stripe";
import { resolvePlanPriceIds } from "@hvelv/stripe/catalog";

import { applySubscriptionUpdate } from "@/features/billing/server/subscriptions/stripe/billing/applySubscriptionUpdate";
import { getStripeClient } from "@/features/billing/server/subscriptions/stripe/billing/client";
import { withBillingWriteLock } from "@/features/billing/server/subscriptions/stripe/billing/locks";
import type { UpdatePlanOutcome } from "@/features/billing/server/types";
import { ApiError } from "@/lib/api/errors";
import { queueSeatQuantitySync } from "@/lib/trigger/queueSeatQuantitySync";

import { planSeatQty, seatBaselineFromStripe } from "./planSeatQty";
import { resolvePlanUpdate, type PlanUpdate } from "./planUpdateContext";

export async function updatePlan(
  input: PlanUpdate,
): Promise<UpdatePlanOutcome> {
  // Resolve under the lock so concurrent downgrades cannot both pass as immediate.
  return withBillingWriteLock(input.organizationId, async () => {
    let resolved: Awaited<ReturnType<typeof resolvePlanUpdate>>;
    try {
      resolved = await resolvePlanUpdate(input);
    } catch (error) {
      if (
        error instanceof ApiError &&
        error.code === "billing.already_scheduled"
      ) {
        return { success: true, deferred: true, paymentRequired: false };
      }
      throw error;
    }
    const { stripeSubId, stripeSub } = resolved;
    // Re-derive under the lock; a seat sync may have changed the quantity.
    const effectiveSeatQty = await planSeatQty(
      input.organizationId,
      input.planKey,
      seatBaselineFromStripe(stripeSub),
    );
    if (
      effectiveSeatQty > MAX_EXTRA_SEATS ||
      !resolvePlanPriceIds(
        input.planKey,
        input.currency,
        input.interval,
        effectiveSeatQty,
      )
    ) {
      throw new ApiError({
        code: "billing.seat_count_invalid",
        message: "Current seat quantity is not available for this plan",
      });
    }

    const outcome = await applySubscriptionUpdate({
      organizationId: input.organizationId,
      stripeSubId,
      stripe: getStripeClient(),
      idempotencyKey: input.idempotencyKey ?? null,
      update: {
        kind: "plan",
        planKey: input.planKey,
        interval: input.interval,
        currency: input.currency,
        extraSeatQty: effectiveSeatQty,
      },
    });

    if (!outcome.deferred) {
      await queueSeatQuantitySync(input.organizationId);
    }
    return {
      success: true,
      paymentRequired: outcome.paymentRequired,
      ...(outcome.deferred ? { deferred: true } : {}),
    };
  });
}
