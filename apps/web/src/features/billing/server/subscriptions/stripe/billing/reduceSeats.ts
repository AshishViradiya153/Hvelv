/* @license Enterprise */

import "server-only";

import { db } from "@hvelv/db";
import {
  getSubscriptionPlanKey,
  hasPendingUpdate,
  resolvePlanPriceIds,
  subExtraQty,
  subInterval,
  toSubSnapshot,
} from "@hvelv/stripe";
import { asCurrency } from "@hvelv/stripe/catalog";

import { seatCounts } from "@/features/billing/server/subscriptions/seatCounts";
import type { SeatQtyOutcome } from "@/features/billing/server/types";
import { minExtraSeats } from "@/features/billing/shared/subscriptions/subscriptionView.ts";
import { ApiError } from "@/lib/api/errors";

import { applySubscriptionUpdate } from "./applySubscriptionUpdate";
import { getStripeClient } from "./client";
import { withBillingWriteLock } from "./locks";

/** Immediate quantity reduction (credits next invoice); never schedules. */
export async function reduceSeats(
  organizationId: string,
  extraSeatQty: number,
  idempotencyKey?: string,
): Promise<SeatQtyOutcome> {
  return withBillingWriteLock(organizationId, async () => {
    const sub = await db.query.OrgSubscription.findFirst({
      columns: {
        status: true,
        plan: true,
        currency: true,
        interval: true,
        stripeSubId: true,
        cancelAtEnd: true,
      },
      where: { organizationId },
    });
    if (
      !sub?.stripeSubId ||
      (sub.status !== "active" && sub.status !== "trialing") ||
      sub.cancelAtEnd
    ) {
      throw new ApiError({
        code: "billing.seat_requires_active",
        message: "An active subscription is required to change seats",
      });
    }

    const stripe = getStripeClient();
    const stripeSub = await stripe.subscriptions.retrieve(sub.stripeSubId, {
      expand: ["schedule"],
    });
    if (stripeSub.metadata["organizationId"] !== organizationId) {
      throw new ApiError({
        code: "forbidden",
        message: "Subscription does not belong to this organization",
      });
    }
    if (hasPendingUpdate(stripeSub)) {
      throw new ApiError({
        code: "billing.payment_action_required",
        message: "Complete the pending payment before changing seats",
      });
    }

    const included = toSubSnapshot(stripeSub).included;
    const current = subExtraQty(stripeSub);
    const target = extraSeatQty;
    if (!Number.isInteger(target) || target < 0 || target > current) {
      throw new ApiError({
        code: "billing.seat_count_invalid",
        message: "Choose a lower extra seat count",
      });
    }
    // Already at target (retry after a lost response): no-op success,
    // mirroring addSeat's absolute-quantity equality path.
    if (target === current) {
      return {
        success: true,
        paymentRequired: false,
        extraSeatQty: target,
        seats: included + target,
        pendingUpdate: false,
      };
    }
    const counts = await seatCounts(organizationId);
    const minExtra = minExtraSeats({
      included,
      members: counts?.members ?? 0,
    });
    if (target < minExtra) {
      throw new ApiError({
        code: "billing.seat_count_invalid",
        message: "Cannot reduce below the seats currently in use",
      });
    }

    const planKey = getSubscriptionPlanKey(stripeSub);
    const currency = asCurrency(sub.currency);
    const interval = subInterval(stripeSub);
    if (!resolvePlanPriceIds(planKey, currency, interval, target)) {
      throw new ApiError({
        code: "billing.seat_unavailable",
        message:
          "Reducing seats is unavailable for this plan. Please contact support.",
      });
    }

    const outcome = await applySubscriptionUpdate({
      organizationId,
      stripeSubId: sub.stripeSubId,
      stripe,
      idempotencyKey: idempotencyKey ?? null,
      update: { kind: "quantities", currency, extraSeatQty: target },
    });

    return {
      success: true,
      paymentRequired: outcome.paymentRequired,
      extraSeatQty: target,
      seats: included + target,
      pendingUpdate: outcome.pendingUpdate,
    };
  });
}
