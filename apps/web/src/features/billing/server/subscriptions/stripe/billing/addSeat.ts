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
import { asCurrency, MAX_EXTRA_SEATS } from "@hvelv/stripe/catalog";

import type { SeatQtyOutcome } from "@/features/billing/server/types";
import { canAddSeat } from "@/features/billing/shared/subscriptions/subscriptionView.ts";
import { ApiError } from "@/lib/api/errors";

import { applySubscriptionUpdate } from "./applySubscriptionUpdate";
import { getStripeClient } from "./client";
import { withBillingWriteLock } from "./locks";
import { syncFromStripe } from "./syncSubscription";

/** Immediate quantity increase; pending schedules are rewritten, not blocking. */
export async function addSeat(
  organizationId: string,
  extraSeatQty: number,
  idempotencyKey?: string,
): Promise<SeatQtyOutcome> {
  return withBillingWriteLock(organizationId, async () => {
    if (extraSeatQty > MAX_EXTRA_SEATS) {
      throw new ApiError({
        code: "billing.seat_count_invalid",
        message: "Extra seat count exceeds the product limit",
      });
    }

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

    if (!canAddSeat(sub) || !sub?.stripeSubId) {
      throw new ApiError({
        code: "billing.seat_requires_active",
        message: sub?.cancelAtEnd
          ? "Continue your plan before adding seats"
          : "Extra seats require an active subscription or a trial",
      });
    }

    const stripe = getStripeClient();
    // Stamp before the retrieve (see reconcile): never overwrite a newer
    // webhook projection with this snapshot.
    const stamp = new Date();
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
        message: "Complete the pending payment before adding seats",
      });
    }

    // Stripe is authoritative; the DB row can lag a webhook by seconds.
    const currentExtra = subExtraQty(stripeSub);
    if (extraSeatQty < currentExtra) {
      throw new ApiError({
        code: "billing.seat_count_invalid",
        message: "Choose a higher extra seat count",
      });
    }

    const included = toSubSnapshot(stripeSub).included;
    if (extraSeatQty === currentExtra) {
      await syncFromStripe(stripeSub, { eventCreatedAt: stamp });
      return {
        success: true,
        paymentRequired: false,
        extraSeatQty,
        seats: included + extraSeatQty,
        pendingUpdate: false,
      };
    }

    const planKey = getSubscriptionPlanKey(stripeSub);
    const currency = asCurrency(sub.currency);
    const interval = subInterval(stripeSub);
    if (!resolvePlanPriceIds(planKey, currency, interval, extraSeatQty)) {
      throw new ApiError({
        code: "billing.seat_unavailable",
        message:
          "Adding seats is unavailable for this plan. Please contact support.",
      });
    }

    const outcome = await applySubscriptionUpdate({
      organizationId,
      stripeSubId: sub.stripeSubId,
      stripe,
      idempotencyKey: idempotencyKey ?? null,
      update: { kind: "quantities", currency, extraSeatQty },
    });

    return {
      success: true,
      paymentRequired: outcome.paymentRequired,
      extraSeatQty,
      seats: included + extraSeatQty,
      pendingUpdate: outcome.pendingUpdate,
    };
  });
}
