/* @license Enterprise */

import type Stripe from "stripe";

import type { StoredSchedulePhase } from "@hvelv/shared/lib/schedulePhases";

import {
  addonPriceForPriceId,
  catalogPriceForPriceId,
  getAddonPriceId,
  resolvePlanPriceIds,
  type AddonKey,
  type Currency,
  type Interval,
  type PlanKey,
} from "../catalog/data.js";
import { isDowngradePlan } from "../catalog/plans.js";
import { hashedIdempotencyKey } from "./idempotencyKey.js";
import { refId } from "./paymentMethod.js";

export type {
  StoredSchedulePhase,
  StoredSchedulePhaseItem,
} from "@hvelv/shared/lib/schedulePhases";

/** Whether a schedule is still pending; Stripe may retain a terminal schedule after completion/release. */
export function isActiveSchedule(
  schedule: Stripe.Subscription["schedule"] | undefined,
): boolean {
  if (!schedule) return false;
  if (typeof schedule === "string") return true;
  return !["released", "canceled", "completed", "abandoned"].includes(
    schedule.status,
  );
}

/** Last two phases only (current, next), price ids normalized. */
export function toStoredPhases(
  schedule: Pick<Stripe.SubscriptionSchedule, "phases"> | null | undefined,
): StoredSchedulePhase[] {
  if (!schedule) return [];
  return schedule.phases.slice(-2).map((phase) => ({
    start_date: phase.start_date,
    end_date: phase.end_date,
    items: phase.items.map((item) => ({
      price: typeof item.price === "string" ? item.price : item.price.id,
      ...(item.quantity !== undefined ? { quantity: item.quantity } : {}),
    })),
  }));
}

/** Current = phase containing now; next = earliest future phase. */
export function getSchedulePhases(
  schedule: Pick<Stripe.SubscriptionSchedule, "phases"> | null | undefined,
  nowSec: number = Math.floor(Date.now() / 1000),
): {
  currentPhase: Stripe.SubscriptionSchedule.Phase | undefined;
  nextPhase: Stripe.SubscriptionSchedule.Phase | undefined;
} {
  const phases = schedule?.phases ?? [];
  const currentPhase = phases.find(
    (phase) => phase.start_date <= nowSec && nowSec < phase.end_date,
  );
  const nextPhase = phases
    .filter((phase) => phase.start_date > nowSec)
    .sort((a, b) => a.start_date - b.start_date)[0];
  return { currentPhase, nextPhase };
}

/** Phase → update params; only a future `trial_end` survives. */
export function toPhaseUpdateParams(
  phase: Stripe.SubscriptionSchedule.Phase,
  nowMs: number = Date.now(),
): Stripe.SubscriptionScheduleUpdateParams.Phase {
  return {
    start_date: phase.start_date,
    end_date: phase.end_date,
    items: phase.items.map((item) => ({
      price: typeof item.price === "string" ? item.price : item.price.id,
      ...(item.quantity != null ? { quantity: item.quantity } : {}),
    })),
    ...(phase.billing_thresholds
      ? {
          billing_thresholds: {
            ...(phase.billing_thresholds.amount_gte != null
              ? { amount_gte: phase.billing_thresholds.amount_gte }
              : {}),
            ...(phase.billing_thresholds.reset_billing_cycle_anchor != null
              ? {
                  reset_billing_cycle_anchor:
                    phase.billing_thresholds.reset_billing_cycle_anchor,
                }
              : {}),
          },
        }
      : {}),
    ...(phase.trial_end != null && phase.trial_end * 1000 > nowMs
      ? { trial_end: phase.trial_end }
      : {}),
    proration_behavior: "none",
  };
}

/** Downgrade or year→month schedules; trialing never does. */
export function shouldScheduleAtPeriodEnd(input: {
  status: string;
  basePlanKey: PlanKey;
  baseInterval: Interval;
  targetPlanKey: PlanKey;
  targetInterval: Interval;
}): boolean {
  if (input.status === "trialing") return false;
  const priceChanged =
    input.targetPlanKey !== input.basePlanKey ||
    input.targetInterval !== input.baseInterval;
  if (!priceChanged) return false;
  return (
    (input.targetPlanKey !== input.basePlanKey &&
      isDowngradePlan(input.basePlanKey, input.targetPlanKey)) ||
    (input.baseInterval === "year" && input.targetInterval === "month")
  );
}

/** Quantities re-apply target: pending phase's plan kept, seats rewritten. */
export function resolveQuantitiesPhaseTarget(input: {
  nextState: { planKey: PlanKey | null; interval: Interval | null } | null;
  currency: Currency;
  extraSeatQty: number;
}): PhaseTargetPrices | null {
  if (!input.nextState?.planKey || !input.nextState.interval) return null;
  try {
    return resolvePhaseTargetPrices({
      planKey: input.nextState.planKey,
      interval: input.nextState.interval,
      currency: input.currency,
      extraSeatQty: input.extraSeatQty,
    });
  } catch {
    return null;
  }
}

/** Managed prices a schedule phase is rewritten to (plan + extra-user kinds). */
export type PhaseTargetPrices = {
  planPriceId: string;
  seatPriceId: string | null;
  extraSeatQty: number;
};

export function resolvePhaseTargetPrices(input: {
  planKey: PlanKey;
  interval: Interval;
  currency: Currency;
  extraSeatQty: number;
}): PhaseTargetPrices {
  const prices = resolvePlanPriceIds(
    input.planKey,
    input.currency,
    input.interval,
    input.extraSeatQty,
  );
  if (!prices) {
    throw new Error(
      `Missing price for ${input.planKey}/${input.currency}/${input.interval}`,
    );
  }
  return { ...prices, extraSeatQty: input.extraSeatQty };
}

function phaseItemPriceId(item: {
  price?: string | { id: string } | null | undefined;
}): string {
  return refId(item.price ?? null) ?? "";
}

/** Plan/interval/extra quantity carried by a phase's items. */
export function resolvePhaseState(
  items: readonly {
    price: string | { id: string };
    quantity?: number | undefined;
  }[],
): {
  planKey: PlanKey | null;
  interval: Interval | null;
  extraSeatQty: number;
} {
  let planKey: PlanKey | null = null;
  let interval: Interval | null = null;
  let extraSeatQty = 0;
  for (const item of items) {
    const ref = catalogPriceForPriceId(phaseItemPriceId(item));
    if (ref?.kind === "plan") {
      planKey = ref.planKey;
      interval = ref.interval;
    } else if (ref?.kind === "extraUser") {
      extraSeatQty = item.quantity ?? 0;
    }
  }
  return { planKey, interval, extraSeatQty };
}

/** Phase add-on price aligned to the plan. */
export function addonPriceForPhaseItems(
  items: readonly { price: string | { id: string } }[],
  addonKey: AddonKey,
): string | undefined {
  for (const item of items) {
    const ref = catalogPriceForPriceId(phaseItemPriceId(item));
    if (ref?.kind === "plan") {
      return getAddonPriceId({
        addonKey,
        currency: ref.currency,
        interval: ref.interval,
      });
    }
  }
  return undefined;
}

export type PhaseItemParam = NonNullable<
  Stripe.SubscriptionScheduleUpdateParams.Phase["items"]
>[number];

/** Rewrite managed items; align add-ons; keep unknown items. */
export function buildPhaseItems(
  items: readonly {
    price: string | { id: string };
    quantity?: number | undefined;
  }[],
  target: PhaseTargetPrices,
): PhaseItemParam[] {
  let sawPlan = false;
  const out: PhaseItemParam[] = [];
  for (const item of items) {
    const priceId = phaseItemPriceId(item);
    const ref = catalogPriceForPriceId(priceId);
    if (ref?.kind === "plan") {
      sawPlan = true;
      out.push({ price: target.planPriceId, quantity: 1 });
    } else if (ref?.kind === "extraUser") {
      continue;
    } else {
      const addon = addonPriceForPriceId(priceId);
      const alignedAddonPrice = addon
        ? addonPriceForPhaseItems(
            [{ price: target.planPriceId }],
            addon.addonKey,
          )
        : undefined;
      const price = alignedAddonPrice ?? priceId;
      out.push(
        item.quantity !== undefined
          ? { price, quantity: item.quantity }
          : { price },
      );
    }
  }

  if (!sawPlan) {
    throw new Error("Schedule phase has no catalog plan item");
  }
  if (target.extraSeatQty > 0) {
    if (!target.seatPriceId) {
      throw new Error("Schedule phase target has no extra-user price");
    }
    out.push({ price: target.seatPriceId, quantity: target.extraSeatQty });
  }

  return out;
}

/** Add-on line in a phase, aligned to the given price; never duplicated. */
export function phaseItemsWithAddon(
  items: readonly {
    price?: string | { id: string } | null | undefined;
    quantity?: number | undefined;
  }[],
  addonPriceId: string,
): PhaseItemParam[] {
  let seen = false;
  const out: PhaseItemParam[] = [];
  for (const item of items) {
    const priceId = phaseItemPriceId(item);
    if (addonPriceForPriceId(priceId)) {
      seen = true;
      out.push(
        item.quantity !== undefined
          ? { price: addonPriceId, quantity: item.quantity }
          : { price: addonPriceId },
      );
    } else {
      out.push(
        item.quantity !== undefined
          ? { price: priceId, quantity: item.quantity }
          : { price: priceId },
      );
    }
  }
  if (!seen) out.push({ price: addonPriceId, quantity: 1 });
  return out;
}

/** Remove add-on lines from a phase (period-end removal). */
export function phaseItemsWithoutAddon(
  items: readonly {
    price?: string | { id: string } | null | undefined;
    quantity?: number | undefined;
  }[],
): PhaseItemParam[] {
  return items
    .filter((item) => !addonPriceForPriceId(phaseItemPriceId(item)))
    .map((item) => {
      const priceId = phaseItemPriceId(item);
      return item.quantity !== undefined
        ? { price: priceId, quantity: item.quantity }
        : { price: priceId };
    });
}

/** Sorted `[price, quantity]` JSON equality. */
export function isSamePhaseSignature(
  a: readonly {
    price?: string | { id: string } | null | undefined;
    quantity?: number | undefined;
  }[],
  b: readonly {
    price?: string | { id: string } | null | undefined;
    quantity?: number | undefined;
  }[],
): boolean {
  const signature = (
    items: readonly {
      price?: string | { id: string } | null | undefined;
      quantity?: number | undefined;
    }[],
  ) =>
    JSON.stringify(
      items
        .map((item): [string, number | undefined] => [
          typeof item.price === "string" ? item.price : (item.price?.id ?? ""),
          item.quantity,
        ])
        .sort(([priceA], [priceB]) => priceA.localeCompare(priceB)),
    );
  return signature(a) === signature(b);
}

/** Current preserved to period end; next rebuilt to target. */
export function buildSchedulePhasesUpdate(input: {
  currentPhase: Stripe.SubscriptionSchedule.Phase;
  nextPhase?: Stripe.SubscriptionSchedule.Phase | undefined;
  target: PhaseTargetPrices;
  periodEnd: number;
  nowMs?: number;
}): {
  current: Stripe.SubscriptionScheduleUpdateParams.Phase;
  next: Stripe.SubscriptionScheduleUpdateParams.Phase;
  converged: boolean;
} {
  const current: Stripe.SubscriptionScheduleUpdateParams.Phase = {
    ...toPhaseUpdateParams(input.currentPhase, input.nowMs ?? Date.now()),
    end_date: input.periodEnd,
  };
  const nextItems = buildPhaseItems(
    (input.nextPhase ?? input.currentPhase).items,
    input.target,
  );
  const next: Stripe.SubscriptionScheduleUpdateParams.Phase = {
    start_date: input.periodEnd,
    items: nextItems,
    proration_behavior: "none",
  };
  return {
    current,
    next,
    converged: isSamePhaseSignature(current.items, nextItems),
  };
}

/** Expanded schedule load; a next-less active schedule is released as stale. */
export async function loadSubscriptionSchedule(
  stripe: Stripe,
  subscriptionId: string,
  organizationId: string,
  idempotencyKey?: string | null,
): Promise<{
  subscription: Stripe.Subscription;
  schedule: Stripe.SubscriptionSchedule | null;
  currentPhase: Stripe.SubscriptionSchedule.Phase | undefined;
  nextPhase: Stripe.SubscriptionSchedule.Phase | undefined;
}> {
  const subscription = await stripe.subscriptions.retrieve(subscriptionId, {
    expand: ["schedule"],
  });
  const schedule =
    typeof subscription.schedule === "object" && subscription.schedule
      ? subscription.schedule
      : null;
  if (!schedule) {
    return {
      subscription,
      schedule: null,
      currentPhase: undefined,
      nextPhase: undefined,
    };
  }

  const { currentPhase, nextPhase } = getSchedulePhases(schedule);
  if (!nextPhase) {
    if (isActiveSchedule(schedule)) {
      await stripe.subscriptionSchedules.release(
        schedule.id,
        {},
        {
          idempotencyKey: hashedIdempotencyKey(
            "schedule-release-stale",
            [organizationId, schedule.id, subscriptionId],
            idempotencyKey ?? null,
          ),
        },
      );
    }
    return { subscription, schedule: null, currentPhase, nextPhase: undefined };
  }
  if (!currentPhase) {
    throw new Error(
      `Subscription ${subscriptionId} schedule has no current phase`,
    );
  }
  return { subscription, schedule, currentPhase, nextPhase };
}

export async function createSubscriptionSchedule(
  stripe: Stripe,
  subscriptionId: string,
  organizationId: string,
  target: PhaseTargetPrices,
  periodEnd: number,
  idempotencyKey?: string | null,
): Promise<Stripe.SubscriptionSchedule> {
  return stripe.subscriptionSchedules.create(
    { from_subscription: subscriptionId },
    {
      // Target-scoped: a released schedule recreated for a different
      // change must not replay the first creation response.
      idempotencyKey: hashedIdempotencyKey(
        "schedule-create",
        [
          organizationId,
          subscriptionId,
          periodEnd,
          target.planPriceId,
          target.seatPriceId ?? "",
          target.extraSeatQty,
        ],
        idempotencyKey ?? null,
      ),
    },
  );
}

export async function updateSubscriptionSchedulePhases(
  stripe: Stripe,
  scheduleId: string,
  phases: Stripe.SubscriptionScheduleUpdateParams.Phase[],
  metadata: Record<string, string>,
  organizationId: string,
  idempotencyKey?: string | null,
  endBehavior: "release" | "cancel" = "release",
): Promise<Stripe.SubscriptionSchedule> {
  return stripe.subscriptionSchedules.update(
    scheduleId,
    {
      phases,
      metadata,
      // Preserve end_behavior=cancel when rewriting phases.
      end_behavior: endBehavior,
      proration_behavior: "none",
    },
    {
      idempotencyKey: hashedIdempotencyKey(
        "schedule-update",
        [organizationId, scheduleId, JSON.stringify(phases), endBehavior],
        idempotencyKey ?? null,
      ),
    },
  );
}

export async function releaseSubscriptionScheduleById(
  stripe: Stripe,
  scheduleId: string,
  organizationId: string,
  subscriptionId: string,
  idempotencyKey?: string | null,
): Promise<void> {
  await stripe.subscriptionSchedules.release(
    scheduleId,
    {},
    {
      idempotencyKey: hashedIdempotencyKey(
        "schedule-release",
        [organizationId, scheduleId, subscriptionId],
        idempotencyKey ?? null,
      ),
    },
  );
}
