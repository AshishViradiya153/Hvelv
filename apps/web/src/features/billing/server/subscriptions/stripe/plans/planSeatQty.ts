import "server-only";

import type Stripe from "stripe";

import { getSubscriptionPlanKey, subExtraQty } from "@hvelv/stripe";
import { getPlanCatalog, type PlanKey } from "@hvelv/stripe/catalog";

import { seatCounts } from "@/features/billing/server/subscriptions/seatCounts";
import { computePlanChangeExtraSeats } from "@/features/billing/shared/subscriptions/seatTarget";

export type SeatBaseline = {
  /** Included seats of the current subscription. */
  included: number;
  /** Currently billed extra seats (deliberate AddSeats purchases included). */
  extra: number;
};

/** Preserve purchased surplus and cover usage; never reclaim seats automatically. */
export async function planSeatQty(
  organizationId: string,
  planKey: PlanKey,
  baseline?: SeatBaseline | undefined,
): Promise<number> {
  const counts = await seatCounts(organizationId);
  const targetIncluded = getPlanCatalog(planKey).includedSeats;
  const currentIncluded = baseline?.included ?? counts?.included ?? 0;
  const currentExtra =
    baseline?.extra ??
    Math.max(0, (counts?.seats ?? currentIncluded) - currentIncluded);

  return computePlanChangeExtraSeats({
    currentIncluded,
    currentExtra,
    targetIncluded,
    members: counts?.members ?? 0,
    pendingInvites: counts?.pendingInvites ?? 0,
  });
}

/** Live Stripe seat baseline, so preview and update agree even if the DB projection lags. */
export function seatBaselineFromStripe(
  stripeSub: Stripe.Subscription,
): SeatBaseline {
  const currentPlanKey = getSubscriptionPlanKey(stripeSub);
  return {
    included: getPlanCatalog(currentPlanKey).includedSeats,
    extra: subExtraQty(stripeSub),
  };
}
