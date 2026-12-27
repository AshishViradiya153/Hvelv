/* @license Enterprise */

"use server";

import { db } from "@hvelv/db";
import {
  isPlanInProductPath,
  pathForPlan,
  type PlanKey,
} from "@hvelv/stripe/catalog";

import {
  withActionAuthAndOrg,
  type ActionContext,
  type ActionOutcome,
} from "@/features/auth/server/flows/actionMiddleware";
import { isBillingEnabled } from "@/features/billing/server/billingEnabled";
import {
  finishCardSchema,
  startTrialSchema,
  type FinishCard,
  type StartTrial,
} from "@/features/billing/server/plans/schemas";
import { finishCardSession } from "@/features/billing/server/subscriptions/stripe/checkout/finishCardSession";
import { startStripeTrial } from "@/features/billing/server/subscriptions/stripe/plans/startStripeTrial";
import { loadTrialProbe } from "@/features/billing/server/subscriptions/subscription";
import { canStartTrial } from "@/features/billing/shared/access";
import { finishCardError } from "@/lib/actions/billingErrors.ts";

async function startTrialHandler(
  context: ActionContext,
  params: StartTrial,
): Promise<ActionOutcome<{ planKey: PlanKey; trialEndsAt: string }>> {
  const parsed = startTrialSchema.safeParse(params);
  if (!parsed.success) {
    return { success: false, error: "Invalid request" };
  }

  const {
    organizationId,
    planKey,
    productPath,
    interval,
    currency,
    idempotencyKey,
  } = parsed.data;

  if (!isPlanInProductPath(planKey, productPath)) {
    return {
      success: false,
      error: "Plan is not available for this product path",
    };
  }

  const existing = await db.query.OrgSubscription.findFirst({
    columns: {
      status: true,
      stripeSubId: true,
      plan: true,
      included: true,
      seats: true,
      interval: true,
      currency: true,
      trialEndsAt: true,
    },
    where: { organizationId },
  });

  if (!canStartTrial(existing ?? null)) {
    return {
      success: false,
      error: "Organization already has an active or paid subscription",
    };
  }

  if (isBillingEnabled()) {
    try {
      const stripeTrial = await startStripeTrial({
        organizationId,
        userId: context.user.id,
        userEmail: context.user.email,
        planKey,
        interval,
        currency,
        idempotencyKey,
      });
      if (!stripeTrial) {
        return {
          success: false,
          error: "Could not start trial. Please try again.",
        };
      }
      return { success: true, data: stripeTrial };
    } catch (error) {
      console.error("[startTrial] Stripe trial failed:", {
        organizationId,
        error,
      });
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "billing.trial_limit_reached"
      ) {
        return {
          success: false,
          error:
            "You have reached the free trial limit. Add a card to subscribe without a trial.",
        };
      }
      if (
        typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === "billing.trial_requires_card"
      ) {
        return {
          success: false,
          error:
            "You already have a trial running. Add a card to start another trial.",
        };
      }
      return {
        success: false,
        error: "Could not start trial. Please try again.",
      };
    }
  }

  return {
    success: false,
    error: "Billing is temporarily unavailable. Please try again later.",
  };
}

export const startTrial = withActionAuthAndOrg<
  StartTrial,
  { planKey: PlanKey; trialEndsAt: string }
>(startTrialHandler, {
  minRole: "admin",
  allowLapsedOrg: true,
  actionId: "billing.startTrial",
  organizationIdParam: "organizationId",
});

async function finishCardHandler(
  _context: ActionContext,
  params: FinishCard,
): Promise<
  ActionOutcome<{
    planKey: PlanKey;
    productPath: "document" | "dataroom";
    trialEndsAt: string;
    trialDays: number;
    trial: boolean;
  }>
> {
  const parsed = finishCardSchema.safeParse(params);
  if (!parsed.success) {
    return { success: false, error: "Invalid request" };
  }

  const { organizationId, subscriptionId } = parsed.data;

  if (!isBillingEnabled()) {
    return {
      success: false,
      error: "Billing is not enabled",
    };
  }

  try {
    const stripeTrial = await finishCardSession({
      organizationId,
      subscriptionId,
      productPath: parsed.data.productPath,
    });
    const productPath =
      parsed.data.productPath ?? pathForPlan(stripeTrial.planKey);
    return {
      success: true,
      data: { ...stripeTrial, productPath },
    };
  } catch (error) {
    console.error("[finishCard] Failed:", {
      organizationId,
      subscriptionId,
      error,
    });
    return { success: false, ...finishCardError(error) };
  }
}

export const finishCard = withActionAuthAndOrg<
  FinishCard,
  {
    planKey: PlanKey;
    productPath: "document" | "dataroom";
    trialEndsAt: string;
    trialDays: number;
    trial: boolean;
  }
>(finishCardHandler, {
  minRole: "admin",
  allowLapsedOrg: true,
  actionId: "billing.finishCard",
  organizationIdParam: "organizationId",
});

async function getTrialHandler(
  _context: ActionContext,
  params: { organizationId: string },
): Promise<ActionOutcome<{ planKey: PlanKey; trialEndsAt: string } | null>> {
  const organizationId = params.organizationId.trim();
  if (!organizationId) {
    return { success: false, error: "Invalid request" };
  }

  return { success: true, data: await loadTrialProbe(organizationId) };
}

export const getTrial = withActionAuthAndOrg<
  { organizationId: string },
  { planKey: PlanKey; trialEndsAt: string } | null
>(getTrialHandler, {
  minRole: "admin",
  allowLapsedOrg: true,
  actionId: "billing.getTrial",
  organizationIdParam: "organizationId",
});
