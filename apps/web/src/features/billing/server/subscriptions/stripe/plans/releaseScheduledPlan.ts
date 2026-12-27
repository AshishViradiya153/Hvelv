/* @license Enterprise */

import "server-only";

import type Stripe from "stripe";

import { db } from "@hvelv/db";
import {
  getSubscriptionPlanKey,
  loadSubscriptionSchedule,
  releaseSubscriptionScheduleById,
  resolvePhaseState,
  subExtraQty,
  subInterval,
} from "@hvelv/stripe";
import { asCurrency } from "@hvelv/stripe/catalog";

import { ApiError } from "@/lib/api/errors";

import { applySubscriptionUpdate } from "../billing/applySubscriptionUpdate";
import { getStripeClient } from "../billing/client";
import { withBillingWriteLock } from "../billing/locks";
import { syncFromStripe } from "../billing/syncSubscription";

export type CancelSwitchDimension = "plan" | "interval" | "all";

/** Cancel a pending switch by converging on current state, or release all. */
export async function cancelScheduledSwitch(
  organizationId: string,
  dimension: CancelSwitchDimension,
  idempotencyKey?: string,
  stripeClient?: Stripe,
): Promise<boolean> {
  return withBillingWriteLock(organizationId, async () => {
    const row = await db.query.OrgSubscription.findFirst({
      columns: { stripeSubId: true },
      where: { organizationId },
    });
    if (!row?.stripeSubId) return false;

    const stripe = stripeClient ?? getStripeClient();
    const loaded = await loadSubscriptionSchedule(
      stripe,
      row.stripeSubId,
      organizationId,
      idempotencyKey ?? null,
    );
    const sub: Stripe.Subscription = loaded.subscription;
    if (sub.metadata["organizationId"] !== organizationId) {
      throw new ApiError({
        code: "forbidden",
        message: "Subscription does not belong to this organization",
      });
    }

    if (!loaded.schedule || !loaded.nextPhase) {
      // Nothing pending in Stripe; sync so any stale local notice clears.
      await syncFromStripe(sub, { organizationId, force: true });
      return false;
    }

    if (dimension === "all") {
      await releaseSubscriptionScheduleById(
        stripe,
        loaded.schedule.id,
        organizationId,
        row.stripeSubId,
        idempotencyKey ?? null,
      );
      const fresh = await stripe.subscriptions.retrieve(row.stripeSubId, {
        expand: ["schedule"],
      });
      await syncFromStripe(fresh, {
        organizationId,
        eventCreatedAt: new Date(),
        force: true,
      });
      return true;
    }

    const nextState = resolvePhaseState(loaded.nextPhase.items);
    if (!nextState.planKey) return false;

    const currentPlanKey = getSubscriptionPlanKey(sub);
    const currentInterval = subInterval(sub);
    const currency = asCurrency(sub.currency);
    // Keep current seats on convergence; dual-axis interval cancels keep pending seats.
    const currentExtra = subExtraQty(sub);
    const intervalExtra =
      nextState.planKey === currentPlanKey
        ? currentExtra
        : nextState.extraSeatQty;

    const target =
      dimension === "plan"
        ? {
            planKey: currentPlanKey,
            interval: nextState.interval ?? currentInterval,
            currency,
            extraSeatQty: currentExtra,
          }
        : {
            planKey: nextState.planKey,
            interval: currentInterval,
            currency,
            extraSeatQty: intervalExtra,
          };

    await applySubscriptionUpdate({
      organizationId,
      stripeSubId: row.stripeSubId,
      update: { kind: "plan", ...target },
      stripe,
      idempotencyKey: idempotencyKey ?? null,
    });
    // Rewritten or released both cancel this dimension; the caller refreshes.
    return true;
  });
}
