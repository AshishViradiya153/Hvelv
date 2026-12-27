/* @license Enterprise */

import "server-only";

import type Stripe from "stripe";

import { db } from "@hvelv/db";
import {
  getSchedulePhases,
  getSubscriptionPlanKey,
  hasPendingUpdate,
  resolvePhaseState,
  shouldScheduleAtPeriodEnd,
  subInterval,
  SubscriptionDataError,
  type PlanKey,
} from "@hvelv/stripe";
import { asCurrency, type Interval } from "@hvelv/stripe/catalog";

import type { UpdatableSubStatus } from "@/features/billing/shared/types";
import { ApiError } from "@/lib/api/errors";

import { getStripeClient } from "../billing/client";
import { planSeatQty, seatBaselineFromStripe } from "./planSeatQty";
import type { PlanUpdate } from "./planUpdateContext";

export type PlanPreviewCtx = {
  stripeSubId: string;
  stripeSub: Awaited<
    ReturnType<ReturnType<typeof getStripeClient>["subscriptions"]["retrieve"]>
  >;
  seatQty: number;
  status: UpdatableSubStatus;
  deferred: boolean;
  currency: ReturnType<typeof asCurrency>;
};

/** Read-only fallback to DB projection when Stripe price is off-catalog. */
function fallbackState(row: {
  plan: PlanKey;
  interval: string;
  seats: number;
  included: number;
}): {
  planKey: PlanKey;
  interval: Interval;
  baseline: { included: number; extra: number };
} {
  const interval: Interval = row.interval === "year" ? "year" : "month";
  return {
    planKey: row.plan,
    interval,
    baseline: {
      included: row.included,
      extra: Math.max(0, row.seats - row.included),
    },
  };
}

/** Read-only: tolerates same-plan/existing schedule so an estimate is always returned. */
export async function resolvePlanPreview(
  input: PlanUpdate,
  stripeClient?: Stripe,
): Promise<PlanPreviewCtx> {
  const row = await db.query.OrgSubscription.findFirst({
    columns: {
      status: true,
      stripeSubId: true,
      plan: true,
      interval: true,
      currency: true,
      seats: true,
      included: true,
    },
    where: { organizationId: input.organizationId },
  });
  if (!row?.stripeSubId || !row.plan) {
    throw new ApiError({
      code: "bad_request",
      message: "No subscription to preview",
    });
  }
  if (row.status !== "active" && row.status !== "trialing") {
    throw new ApiError({
      code: "bad_request",
      message:
        "Plan preview is not available for the current subscription state",
    });
  }

  const stripeSub = await (
    stripeClient ?? getStripeClient()
  ).subscriptions.retrieve(row.stripeSubId, { expand: ["schedule"] });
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

  let currentPlanKey: PlanKey;
  let currentInterval: Interval;
  let baseline: { included: number; extra: number };
  try {
    currentPlanKey = getSubscriptionPlanKey(stripeSub);
    currentInterval = subInterval(stripeSub);
    baseline = seatBaselineFromStripe(stripeSub);
  } catch (error) {
    if (!(error instanceof SubscriptionDataError)) throw error;
    const fallback = fallbackState({
      plan: row.plan,
      interval: row.interval,
      seats: row.seats,
      included: row.included,
    });
    currentPlanKey = fallback.planKey;
    currentInterval = fallback.interval;
    baseline = fallback.baseline;
  }

  // Use the pending phase as base so preview deferral matches apply.
  const schedule =
    typeof stripeSub.schedule === "object" && stripeSub.schedule
      ? stripeSub.schedule
      : null;
  const nextState = schedule
    ? resolvePhaseState(getSchedulePhases(schedule).nextPhase?.items ?? [])
    : null;
  const hasNextState = nextState !== null && nextState.planKey !== null;
  const basePlanKey = nextState?.planKey ?? currentPlanKey;
  const baseInterval = hasNextState
    ? (nextState.interval ?? currentInterval)
    : currentInterval;
  const pendingRewrite =
    hasNextState &&
    stripeSub.status !== "trialing" &&
    !(input.planKey === currentPlanKey && input.interval === currentInterval) &&
    !(
      input.planKey === nextState.planKey &&
      input.interval === nextState.interval
    );
  const deferred =
    pendingRewrite ||
    (hasNextState &&
      input.planKey === nextState.planKey &&
      input.interval === nextState.interval) ||
    shouldScheduleAtPeriodEnd({
      status: stripeSub.status,
      basePlanKey,
      baseInterval,
      targetPlanKey: input.planKey,
      targetInterval: input.interval,
    });

  return {
    stripeSubId: row.stripeSubId,
    stripeSub,
    seatQty: await planSeatQty(input.organizationId, input.planKey, baseline),
    status: row.status,
    deferred,
    currency: asCurrency(row.currency),
  };
}
