/* @license Enterprise */

import "server-only";

import type Stripe from "stripe";

import {
  buildSchedulePhasesUpdate,
  createSubscriptionSchedule,
  getPlanCatalog,
  getSchedulePhases,
  getSubscriptionPlanKey,
  hasPendingUpdate,
  loadSubscriptionSchedule,
  MAX_EXTRA_SEATS,
  refId,
  releaseSubscriptionScheduleById,
  resolvePhaseState,
  resolvePhaseTargetPrices,
  resolveQuantitiesPhaseTarget,
  setSeatQty,
  shouldScheduleAtPeriodEnd,
  subExtraQty,
  subInterval,
  subscriptionPeriodEnd,
  updateNeedsPay,
  updatePaidPlan,
  updateSubInterval,
  updateSubscriptionSchedulePhases,
  updateTrialPlan,
  type Currency,
  type Interval,
  type PlanKey,
} from "@hvelv/stripe";

import { trySyncEntitlements } from "@/features/billing/server/license";
import { ApiError } from "@/lib/api/errors";

import { getStripeClient } from "./client";
import { syncFromStripe } from "./syncSubscription";

/** `plan` = full target state (only kind that can schedule); `quantities` = seats only, keeps pending plan. */
export type SubscriptionUpdate =
  | {
      kind: "plan";
      planKey: PlanKey;
      interval: Interval;
      currency: Currency;
      extraSeatQty: number;
    }
  | { kind: "quantities"; currency: Currency; extraSeatQty: number };

export type ApplySubscriptionOutcome = {
  /** A schedule now carries this change to period end. */
  deferred: boolean;
  paymentRequired: boolean;
  pendingUpdate: boolean;
  effectiveAt?: Date | undefined;
};

/** One update pipeline (billing write lock): schedule or immediate, then re-apply. */
export async function applySubscriptionUpdate(input: {
  organizationId: string;
  stripeSubId: string;
  update: SubscriptionUpdate;
  idempotencyKey?: string | null;
  stripe?: Stripe;
}): Promise<ApplySubscriptionOutcome> {
  const stripe = input.stripe ?? getStripeClient();
  const { organizationId, stripeSubId, update } = input;
  const idempotencyKey = input.idempotencyKey ?? null;

  const loaded = await loadSubscriptionSchedule(
    stripe,
    stripeSubId,
    organizationId,
    idempotencyKey,
  );
  const current = loaded.subscription;
  if (current.metadata["organizationId"] !== organizationId) {
    throw new ApiError({
      code: "forbidden",
      message: "Subscription does not belong to this organization",
    });
  }

  const periodEnd = subscriptionPeriodEnd(current);
  if (!periodEnd) {
    throw new Error(`Subscription ${stripeSubId} has no current period end`);
  }

  const currentPlanKey = getSubscriptionPlanKey(current);
  const currentInterval = subInterval(current);
  const currentExtra = subExtraQty(current);

  const targetPlanKey =
    update.kind === "plan" ? update.planKey : currentPlanKey;
  const targetInterval =
    update.kind === "plan" ? update.interval : currentInterval;
  const targetPrices =
    update.kind === "plan"
      ? resolvePhaseTargetPrices(update)
      : resolvePhaseTargetPrices({
          planKey: currentPlanKey,
          interval: currentInterval,
          currency: update.currency,
          extraSeatQty: update.extraSeatQty,
        });

  const nextState = loaded.nextPhase
    ? resolvePhaseState(loaded.nextPhase.items)
    : null;
  const basePlanKey = nextState?.planKey ?? currentPlanKey;
  const baseInterval = nextState?.interval ?? currentInterval;

  // Pending schedule already targets this state: defer instead of applying mid-period.
  if (
    update.kind === "plan" &&
    nextState &&
    targetPlanKey === nextState.planKey &&
    targetInterval === nextState.interval
  ) {
    return {
      deferred: true,
      paymentRequired: false,
      pendingUpdate: false,
      effectiveAt: new Date(periodEnd * 1000),
    };
  }

  // Pending differs from both current and pending: rewrite the schedule.
  const pendingRewrite =
    update.kind === "plan" &&
    nextState !== null &&
    current.status !== "trialing" &&
    !(targetPlanKey === currentPlanKey && targetInterval === currentInterval);

  const shouldSchedule =
    pendingRewrite ||
    (update.kind === "plan" &&
      shouldScheduleAtPeriodEnd({
        status: current.status,
        basePlanKey,
        baseInterval,
        targetPlanKey,
        targetInterval,
      }));

  const syncFresh = async () => {
    // Stamp before retrieve so a newer webhook is not overwritten by this snapshot.
    const stamp = new Date();
    const fresh = await stripe.subscriptions.retrieve(stripeSubId, {
      expand: ["schedule"],
    });
    await syncFromStripe(fresh, {
      organizationId,
      eventCreatedAt: stamp,
      force: true,
    });
    return fresh;
  };

  if (shouldSchedule) {
    let schedule = loaded.schedule;
    let currentPhase = loaded.currentPhase;
    let nextPhase = loaded.nextPhase;

    if (!schedule) {
      schedule = await createSubscriptionSchedule(
        stripe,
        stripeSubId,
        organizationId,
        targetPrices,
        periodEnd,
        idempotencyKey,
      );
      // Reloading now would auto-release this fresh single-phase schedule.
      currentPhase = getSchedulePhases(schedule).currentPhase;
      nextPhase = undefined;
    }
    if (!currentPhase) {
      throw new Error(
        `Subscription ${stripeSubId} schedule has no current phase`,
      );
    }

    const built = buildSchedulePhasesUpdate({
      currentPhase,
      nextPhase,
      target: targetPrices,
      periodEnd,
    });

    if (built.converged) {
      await releaseSubscriptionScheduleById(
        stripe,
        schedule.id,
        organizationId,
        stripeSubId,
        idempotencyKey,
      );
      await syncFresh();
      return { deferred: false, paymentRequired: false, pendingUpdate: false };
    }

    await updateSubscriptionSchedulePhases(
      stripe,
      schedule.id,
      [built.current, built.next],
      { ...(schedule.metadata ?? {}), organizationId },
      organizationId,
      idempotencyKey,
    );
    await syncFresh();
    return {
      deferred: true,
      paymentRequired: false,
      pendingUpdate: false,
      effectiveAt: new Date(periodEnd * 1000),
    };
  }

  // Immediate path.
  const identicalToCurrent =
    targetPlanKey === currentPlanKey &&
    targetInterval === currentInterval &&
    update.extraSeatQty === currentExtra;

  let paymentRequired = false;
  let pendingUpdate = false;

  if (!identicalToCurrent) {
    const params = {
      subscriptionId: stripeSubId,
      planKey: targetPlanKey,
      interval: targetInterval,
      currency: update.currency,
      extraSeatQty: update.extraSeatQty,
      organizationId,
      idempotencyKey,
    };
    const updated =
      update.kind === "plan" && targetPlanKey !== currentPlanKey
        ? current.status === "trialing"
          ? await updateTrialPlan(stripe, params, current)
          : await updatePaidPlan(stripe, params, current)
        : update.kind === "plan" && targetInterval !== currentInterval
          ? await updateSubInterval(stripe, params, current)
          : (
              await setSeatQty(stripe, {
                subscriptionId: stripeSubId,
                organizationId,
                extraSeatQty: update.extraSeatQty,
                allowDecrease: true,
                idempotencyKey,
              })
            ).subscription;
    pendingUpdate = hasPendingUpdate(updated);
    paymentRequired = updateNeedsPay(updated);
  }

  // Re-apply onto the pending phase so it cannot revert this update.
  if (loaded.schedule && loaded.nextPhase) {
    const nextIncluded = nextState?.planKey
      ? getPlanCatalog(nextState.planKey).includedSeats
      : getPlanCatalog(currentPlanKey).includedSeats;
    // Rebase onto the pending plan so total billed seats stay constant.
    const pendingExtraSeatQty = Math.min(
      MAX_EXTRA_SEATS,
      Math.max(
        0,
        getPlanCatalog(currentPlanKey).includedSeats +
          update.extraSeatQty -
          nextIncluded,
      ),
    );
    const reapplyTarget =
      update.kind === "plan"
        ? targetPrices
        : resolveQuantitiesPhaseTarget({
            nextState,
            currency: update.currency,
            extraSeatQty: pendingExtraSeatQty,
          });
    if (reapplyTarget) {
      const refreshed = await loadSubscriptionSchedule(
        stripe,
        stripeSubId,
        organizationId,
        idempotencyKey,
      );
      if (refreshed.schedule && refreshed.currentPhase) {
        const refreshedPeriodEnd =
          subscriptionPeriodEnd(refreshed.subscription) ?? periodEnd;
        const built = buildSchedulePhasesUpdate({
          currentPhase: refreshed.currentPhase,
          nextPhase: loaded.nextPhase,
          target: reapplyTarget,
          periodEnd: refreshedPeriodEnd,
        });
        if (built.converged) {
          await releaseSubscriptionScheduleById(
            stripe,
            refreshed.schedule.id,
            organizationId,
            stripeSubId,
            idempotencyKey,
          );
        } else {
          await updateSubscriptionSchedulePhases(
            stripe,
            refreshed.schedule.id,
            [built.current, built.next],
            { ...(refreshed.schedule.metadata ?? {}), organizationId },
            organizationId,
            idempotencyKey,
          );
        }
      }
    }
  }

  // Pending payment settles via webhook; do not flip local projection yet.
  if (!pendingUpdate) {
    const fresh = await syncFresh();
    if (update.kind === "plan") {
      const customerId = refId(fresh.customer);
      if (customerId) {
        await trySyncEntitlements(stripe, {
          organizationId,
          stripeCustomerId: customerId,
        });
      }
    }
  }

  return { deferred: false, paymentRequired, pendingUpdate };
}
