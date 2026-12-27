/* @license Enterprise */

import "server-only";

import type Stripe from "stripe";

import { and, db, eq, lte } from "@hvelv/db";
import { OrgSubscription } from "@hvelv/db/schema";
import {
  cancelTrialSubscription,
  endTrialNow,
  hasPaymentMethod,
  hasScheduledCancel,
} from "@hvelv/stripe";

import { isBillingEnabled } from "@/features/billing/server/billingEnabled";
import { invalidateOrgPlanKey } from "@/features/billing/server/plans/planCache";
import { getStripeClient } from "@/features/billing/server/subscriptions/stripe/billing/client";
import { syncFromStripe } from "@/features/billing/server/subscriptions/stripe/billing/syncSubscription";
import { retentionEndsAtFrom } from "@/features/billing/server/subscriptions/trial/constants";
import {
  loadTrialCtx,
  type TrialCtx,
} from "@/features/billing/server/subscriptions/trial/context";
import { mailEnded } from "@/features/billing/server/subscriptions/trial/mail";
import {
  recordTrialSyncFailure,
  recordTrialSyncSuccess,
} from "@/features/billing/server/subscriptions/trial/syncHealth";

type TrialExpiry =
  | { action: "skipped"; reason: string }
  | { action: "expired"; ctx: TrialCtx }
  | { action: "converted" };

function shouldCancelTrial(
  stripeSub: Stripe.Subscription,
  cancelAtEnd: boolean,
): boolean {
  // A cardless trial ends with an open invoice (Stripe
  // missing_payment_method=create_invoice); the org can still recover by
  // adding a card. Only explicit cancellations cancel the subscription.
  return hasScheduledCancel(stripeSub) || cancelAtEnd;
}

async function syncNonTrialing(
  organizationId: string,
  stripeSub: Stripe.Subscription,
  priorLocalStatus: string,
): Promise<TrialExpiry> {
  await syncFromStripe(stripeSub);
  if (stripeSub.status === "active") {
    return { action: "converted" };
  }
  if (stripeSub.status === "canceled") {
    if (priorLocalStatus === "trialing") {
      const ctx = await loadTrialCtx(organizationId);
      if (ctx) return { action: "expired", ctx };
    }
    return { action: "skipped", reason: "stripe_already_canceled" };
  }
  return { action: "skipped", reason: `stripe_${stripeSub.status}` };
}

async function cancelStripeTrial(
  organizationId: string,
  stripeSubId: string,
): Promise<TrialExpiry> {
  const canceled = await cancelTrialSubscription(
    getStripeClient(),
    stripeSubId,
  );
  await syncFromStripe(canceled);
  const ctx = await loadTrialCtx(organizationId);
  return ctx
    ? { action: "expired", ctx }
    : { action: "skipped", reason: "missing_context" };
}

async function expireLocalTrial(organizationId: string): Promise<TrialExpiry> {
  const ctx = await loadTrialCtx(organizationId);
  if (!ctx) return { action: "skipped", reason: "missing_context" };
  if (ctx.status !== "trialing") {
    return { action: "skipped", reason: ctx.status };
  }
  if (ctx.endsAt > new Date()) {
    return { action: "skipped", reason: "trial_not_ended" };
  }

  const now = new Date();
  const updated = await db
    .update(OrgSubscription)
    .set({
      status: "canceled",
      canceledAt: now,
      retentionEndsAt: retentionEndsAtFrom(now),
      updatedAt: now,
    })
    .where(
      and(
        eq(OrgSubscription.organizationId, organizationId),
        eq(OrgSubscription.status, "trialing"),
        lte(OrgSubscription.trialEndsAt, now),
      ),
    )
    .returning({ id: OrgSubscription.id });

  if (updated.length > 0) await invalidateOrgPlanKey(organizationId);
  await recordTrialSyncSuccess(organizationId);

  if (updated.length === 0) {
    const current = await db.query.OrgSubscription.findFirst({
      columns: { status: true },
      where: { organizationId },
    });
    if (current?.status === "canceled") {
      return { action: "skipped", reason: "already_canceled" };
    }
    if (current?.status === "active") {
      return { action: "skipped", reason: "already_active" };
    }
    return { action: "skipped", reason: "status_changed" };
  }

  try {
    await mailEnded(ctx);
  } catch (error) {
    // The status is already committed; a retry would skip this transition.
    console.error("[expireTrialNow] trial-ended mail failed", {
      organizationId,
      error: error instanceof Error ? error.message : String(error),
    });
  }
  return { action: "expired", ctx };
}

export async function expireTrialNow(
  organizationId: string,
): Promise<TrialExpiry> {
  const sub = await db.query.OrgSubscription.findFirst({
    columns: {
      status: true,
      trialEndsAt: true,
      stripeSubId: true,
      cancelAtEnd: true,
    },
    where: { organizationId },
  });

  if (!sub || sub.status !== "trialing" || !sub.trialEndsAt) {
    return { action: "skipped", reason: sub?.status ?? "missing_subscription" };
  }

  // A Stripe-backed trial must only be ended through Stripe; a disabled or
  // broken billing config must not cancel it locally.
  if (sub.stripeSubId && !isBillingEnabled()) {
    return { action: "skipped", reason: "billing_disabled" };
  }

  if (sub.stripeSubId) {
    try {
      const stripe = getStripeClient();
      const stripeSub = await stripe.subscriptions.retrieve(sub.stripeSubId, {
        expand: ["default_payment_method", "customer"],
      });

      if (stripeSub.status !== "trialing") {
        return syncNonTrialing(organizationId, stripeSub, sub.status);
      }

      // Guard: never end a trial Stripe says is still running (extended, or local clock ahead) —
      // ending early converts a live trial into a paid invoice. Same check on the local-only path.
      if (
        stripeSub.trial_end &&
        new Date(stripeSub.trial_end * 1000) > new Date()
      ) {
        await syncFromStripe(stripeSub);
        return { action: "skipped", reason: "trial_not_ended" };
      }

      if (shouldCancelTrial(stripeSub, sub.cancelAtEnd)) {
        try {
          return await cancelStripeTrial(organizationId, sub.stripeSubId);
        } catch (cancelError) {
          console.error(
            "[expireTrialNow] Stripe cancel failed; will retry next sweep:",
            { organizationId, error: cancelError },
          );
          await recordTrialSyncFailure(organizationId, "stripe_cancel_failed");
          return { action: "skipped", reason: "stripe_cancel_failed" };
        }
      }

      // Stripe refuses manual trial-end without a payment method; cardless
      // trials end on their own at trial_end and sync next sweep.
      const customer: Stripe.Customer | null =
        typeof stripeSub.customer === "object" &&
        !("deleted" in stripeSub.customer)
          ? stripeSub.customer
          : null;
      if (!hasPaymentMethod(stripeSub, customer)) {
        return {
          action: "skipped",
          reason: "cardless_awaiting_stripe_trial_end",
        };
      }

      const updated = await endTrialNow(stripe, sub.stripeSubId);
      await syncFromStripe(updated);
      return { action: "converted" };
    } catch (error) {
      console.error("[expireTrialNow] Stripe trial end failed:", {
        organizationId,
        error,
      });
      await recordTrialSyncFailure(organizationId, "stripe_end_failed");
      return { action: "skipped", reason: "stripe_end_failed" };
    }
  }

  return expireLocalTrial(organizationId);
}
