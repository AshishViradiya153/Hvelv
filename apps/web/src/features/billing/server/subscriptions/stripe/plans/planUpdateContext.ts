/* @license Enterprise */

import "server-only";

import type Stripe from "stripe";

import { db } from "@hvelv/db";
import {
  asCurrency,
  getSchedulePhases,
  hasPendingUpdate,
  MAX_EXTRA_SEATS,
  resolvePhaseState,
  resolvePlanPriceIds,
  type Currency,
  type Interval,
  type PlanKey,
} from "@hvelv/stripe";

import { getStripeClient } from "@/features/billing/server/subscriptions/stripe/billing/client";
import {
  canUpdatePlan,
  isSamePlan,
} from "@/features/billing/shared/subscriptions/subscriptionView.ts";
import type { UpdatableSubStatus } from "@/features/billing/shared/types";
import { ApiError } from "@/lib/api/errors";

import { planSeatQty, seatBaselineFromStripe } from "./planSeatQty";

export type PlanUpdate = {
  organizationId: string;
  planKey: PlanKey;
  interval: Interval;
  currency: Currency;
  idempotencyKey?: string | undefined;
};

type PlanUpdateCtx = {
  stripeSubId: string;
  seatQty: number;
  status: UpdatableSubStatus;
  stripeSub: Stripe.Subscription;
};

export async function resolvePlanUpdate(
  input: PlanUpdate,
): Promise<PlanUpdateCtx> {
  const sub = await db.query.OrgSubscription.findFirst({
    columns: {
      status: true,
      stripeSubId: true,
      plan: true,
      interval: true,
      currency: true,
      cancelAtEnd: true,
    },
    where: { organizationId: input.organizationId },
  });

  if (!canUpdatePlan(sub ?? null)) {
    throw new ApiError({
      code: "bad_request",
      message: sub?.cancelAtEnd
        ? "Continue your plan before changing it"
        : "Plan updates are not available for the current subscription state",
    });
  }

  if (!sub?.stripeSubId) {
    throw new ApiError({
      code: "bad_request",
      message: "No subscription to update",
    });
  }

  if (!sub.plan) {
    throw new ApiError({
      code: "bad_request",
      message: "No plan on the current subscription",
    });
  }

  const stripeSubId = sub.stripeSubId;

  const current = {
    planKey: sub.plan,
    interval: sub.interval,
    currency: asCurrency(sub.currency),
  };

  if (current.currency !== input.currency) {
    throw new ApiError({
      code: "billing.currency_change",
      message: "Currency change is not supported",
    });
  }

  const stripe = getStripeClient();
  const stripeSub = await stripe.subscriptions.retrieve(stripeSubId, {
    expand: ["schedule"],
  });

  // Same-as-current may still need to converge and release a pending schedule.
  const schedule =
    typeof stripeSub.schedule === "object" && stripeSub.schedule
      ? stripeSub.schedule
      : null;
  const nextState = schedule
    ? resolvePhaseState(getSchedulePhases(schedule).nextPhase?.items ?? [])
    : null;
  const upcoming = {
    planKey: nextState?.planKey ?? current.planKey,
    interval: nextState?.interval ?? current.interval,
    currency: current.currency,
  };
  if (isSamePlan(upcoming, input.planKey, input.interval)) {
    // Pending schedule already targets this state: deferred no-op for duplicates.
    if (schedule && nextState) {
      throw new ApiError({
        code: "billing.already_scheduled",
        message: "Selected plan matches the upcoming subscription state",
      });
    }
    throw new ApiError({
      code: "bad_request",
      message: "Selected plan matches the upcoming subscription state",
    });
  }

  if (stripeSub.metadata["organizationId"] !== input.organizationId) {
    throw new ApiError({
      code: "forbidden",
      message: "Subscription does not belong to this organization",
    });
  }

  if (hasPendingUpdate(stripeSub)) {
    throw new ApiError({
      code: "billing.pending_update",
      message: "Complete the pending plan change before starting another",
    });
  }

  const status = stripeSub.status;
  if (status !== "trialing" && status !== "active") {
    throw new ApiError({
      code: "bad_request",
      message:
        "Plan updates are not available for the current subscription state",
    });
  }

  const seatQty = await planSeatQty(
    input.organizationId,
    input.planKey,
    seatBaselineFromStripe(stripeSub),
  );

  const prices = resolvePlanPriceIds(
    input.planKey,
    input.currency,
    input.interval,
    seatQty,
  );

  if (!prices || seatQty > MAX_EXTRA_SEATS) {
    throw new ApiError({
      code: "billing.seat_count_invalid",
      message: "Selected plan is not available for this billing period",
    });
  }

  return {
    stripeSubId,
    seatQty,
    status: status === "trialing" ? "trialing" : "active",
    stripeSub,
  };
}
