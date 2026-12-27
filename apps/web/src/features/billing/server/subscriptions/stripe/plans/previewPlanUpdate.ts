/* @license Enterprise */

import "server-only";

import type Stripe from "stripe";

import {
  getPlanCatalog,
  previewPlanUpdate as previewSubPlan,
  SubscriptionDataError,
  type PlanUpdatePreview,
} from "@hvelv/stripe";

import { getStripeClient } from "@/features/billing/server/subscriptions/stripe/billing/client";
import { ApiError } from "@/lib/api/errors";

import type { PlanUpdate } from "./planUpdateContext";
import { resolvePlanPreview } from "./resolvePlanPreview";

export async function previewPlanUpdate(
  input: PlanUpdate,
  stripeClient?: Stripe,
): Promise<PlanUpdatePreview> {
  const ctx = await resolvePlanPreview(input, stripeClient);
  if (input.currency !== ctx.currency) {
    throw new ApiError({
      code: "bad_request",
      message: "Currency must match your current subscription currency",
    });
  }

  if (ctx.deferred) {
    return {
      amountDue: 0,
      currency: input.currency,
      extraSeatQty: ctx.seatQty,
      includedSeats: getPlanCatalog(input.planKey).includedSeats,
      deferred: true,
      trialing: ctx.stripeSub.status === "trialing",
    };
  }

  try {
    const preview = await previewSubPlan(
      stripeClient ?? getStripeClient(),
      {
        subscriptionId: ctx.stripeSubId,
        planKey: input.planKey,
        interval: input.interval,
        currency: input.currency,
        extraSeatQty: ctx.seatQty,
        organizationId: input.organizationId,
      },
      ctx.stripeSub,
    );
    return {
      ...preview,
      trialing: ctx.stripeSub.status === "trialing",
    };
  } catch (error) {
    if (error instanceof SubscriptionDataError) {
      throw new ApiError({
        code: "billing.preview_unavailable",
        message: "Subscription uses a price outside the active billing catalog",
      });
    }
    throw error;
  }
}
