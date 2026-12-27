/* @license Enterprise */

import type Stripe from "stripe";

import {
  getAddonPriceId,
  getPriceId,
  resolvePlanPriceIds,
  type AddonKey,
  type Currency,
  type Interval,
  type PlanKey,
} from "../catalog/data.js";
import { hashedIdempotencyKey } from "./idempotencyKey.js";
import { PRORATED_PAYMENT_BEHAVIOR } from "./proratedUpdate.js";
import {
  getSubscriptionPlanKey,
  isAddonItem,
  isExtraUserItem,
} from "./subscription.js";
import {
  subCurrency,
  subInterval,
  SubscriptionDataError,
} from "./subscriptionMeta.js";

export type SubPlanUpdate = {
  subscriptionId: string;
  planKey: PlanKey;
  interval: Interval;
  currency: Currency;
  extraSeatQty: number;
  organizationId: string;
  idempotencyKey?: string | null;
};

function locateSubscriptionItems(
  sub: Stripe.Subscription,
  currentPlanKey: PlanKey,
  target?: {
    planKey: PlanKey;
    currency: Currency;
    interval: Interval;
  },
): {
  planItemId: string;
  seatItemId: string | null;
  addonItems: Array<{ id: string; addonKey: AddonKey }>;
} {
  const currency = subCurrency(sub);
  const interval = subInterval(sub);
  const expectedPlanPriceId = getPriceId({
    planKey: currentPlanKey,
    currency,
    interval,
    kind: "plan",
  });
  const targetSeatPriceId = target
    ? getPriceId({
        planKey: target.planKey,
        currency: target.currency,
        interval: target.interval,
        kind: "extraUser",
      })
    : null;

  let planItemId: string | null = null;
  const seatItemIds: string[] = [];
  const addonItems: Array<{ id: string; addonKey: AddonKey }> = [];

  for (const item of sub.items.data) {
    const itemPriceId = item.price.id;
    if (!itemPriceId) continue;

    if (itemPriceId === expectedPlanPriceId) {
      planItemId = item.id;
      continue;
    }

    if (
      isExtraUserItem(item, currentPlanKey, currency, interval) ||
      (targetSeatPriceId !== null && itemPriceId === targetSeatPriceId)
    ) {
      seatItemIds.push(item.id);
      continue;
    }

    const addonKey = isAddonItem(item);
    if (addonKey) {
      addonItems.push({ id: item.id, addonKey });
    }
  }

  // Never guess which line is the plan when several items are present: a
  // misidentified item would move the seat price onto the plan line.
  if (!planItemId) {
    const only = sub.items.data[0];
    if (sub.items.data.length === 1 && only?.id) {
      planItemId = only.id;
    } else {
      throw new SubscriptionDataError(
        `Subscription ${sub.id} has no catalog plan line item`,
      );
    }
  }

  if (seatItemIds.length > 1) {
    throw new SubscriptionDataError(
      `Subscription ${sub.id} has ambiguous seat line items`,
    );
  }
  const seatItemId = seatItemIds[0] ?? null;

  // No seat-line guessing: an unmatched sole item may be a legacy add-on,
  // and repricing/deleting it would destroy an unrelated line. Missing seat
  // item simply means subUpdateItems adds a fresh seat line when needed.
  if (!seatItemId) {
    const addonIds = new Set(addonItems.map((item) => item.id));
    const others = sub.items.data.filter(
      (item) => item.id !== planItemId && !addonIds.has(item.id),
    );
    if (others.length > 1) {
      throw new SubscriptionDataError(
        `Subscription ${sub.id} has ambiguous seat line items`,
      );
    }
  }

  return { planItemId, seatItemId, addonItems };
}

export function subUpdateItems(
  sub: Stripe.Subscription,
  input: Omit<SubPlanUpdate, "subscriptionId">,
): Stripe.SubscriptionUpdateParams.Item[] {
  const currentPlanKey = getSubscriptionPlanKey(sub);
  const { planItemId, seatItemId, addonItems } = locateSubscriptionItems(
    sub,
    currentPlanKey,
    {
      planKey: input.planKey,
      currency: input.currency,
      interval: input.interval,
    },
  );

  const prices = resolvePlanPriceIds(
    input.planKey,
    input.currency,
    input.interval,
    input.extraSeatQty,
  );

  if (!prices) {
    const missingKind = getPriceId({
      planKey: input.planKey,
      currency: input.currency,
      interval: input.interval,
      kind: "plan",
    })
      ? "extra-user price"
      : "plan price";
    throw new Error(
      `Missing ${missingKind} for ${input.planKey}/${input.currency}/${input.interval}`,
    );
  }

  const items: Stripe.SubscriptionUpdateParams.Item[] = [
    { id: planItemId, price: prices.planPriceId },
  ];

  if (input.extraSeatQty > 0) {
    // resolvePlanPriceIds returns null above when this is missing, so this
    // guard is unreachable in practice; it narrows the type without `!`.
    const seatPriceId = prices.seatPriceId;
    if (!seatPriceId) {
      throw new Error(
        `Missing extra-user price for ${input.planKey}/${input.currency}/${input.interval}`,
      );
    }
    items.push({
      ...(seatItemId ? { id: seatItemId } : {}),
      price: seatPriceId,
      quantity: input.extraSeatQty,
    });
  } else if (seatItemId) {
    items.push({ id: seatItemId, deleted: true });
  }

  // Align add-on interval/currency with the plan.
  for (const addon of addonItems) {
    const current = sub.items.data.find((item) => item.id === addon.id);
    const targetPriceId = getAddonPriceId({
      addonKey: addon.addonKey,
      currency: input.currency,
      interval: input.interval,
    });
    if (targetPriceId && current?.price.id !== targetPriceId) {
      items.push({ id: addon.id, price: targetPriceId, quantity: 1 });
    }
  }

  return items;
}

/* Single source for update terms (preview/dispatch cannot drift): seats
 * follow setSeatQty; trial plan switches free; interval re-anchors to now;
 * plan changes invoice prorations to period end (no anchor). */
export function subUpdateTerms(
  sub: Stripe.Subscription,
  input: { planKey: PlanKey; interval: Interval; extraSeatQty: number },
): {
  proration_behavior: Stripe.SubscriptionUpdateParams.ProrationBehavior;
  billing_cycle_anchor?: { type: "now" } | undefined;
} {
  const planChanged = getSubscriptionPlanKey(sub) !== input.planKey;
  const intervalChanged = subInterval(sub) !== input.interval;
  if (!planChanged && !intervalChanged) {
    const { seatItemId } = locateSubscriptionItems(
      sub,
      getSubscriptionPlanKey(sub),
    );
    const currentExtra =
      sub.items.data.find((item) => item.id === seatItemId)?.quantity ?? 0;
    return {
      proration_behavior:
        input.extraSeatQty < currentExtra
          ? "create_prorations"
          : "always_invoice",
    };
  }
  if (sub.status === "trialing") {
    return { proration_behavior: "none" };
  }
  if (!planChanged) {
    return {
      proration_behavior: "create_prorations",
      billing_cycle_anchor: { type: "now" },
    };
  }
  return { proration_behavior: "always_invoice" };
}

function planUpdateKey(input: SubPlanUpdate, scope: "plan" | "trial"): string {
  return hashedIdempotencyKey(
    `${scope}-update`,
    [
      input.subscriptionId,
      input.planKey,
      input.interval,
      input.currency,
      input.extraSeatQty,
    ],
    input.idempotencyKey,
  );
}

export async function updatePaidPlan(
  stripe: Stripe,
  input: SubPlanUpdate,
  preloaded?: Stripe.Subscription,
): Promise<Stripe.Subscription> {
  const sub =
    preloaded ?? (await stripe.subscriptions.retrieve(input.subscriptionId));
  assertCurrency(sub, input.currency);
  const items = subUpdateItems(sub, input);

  const terms = subUpdateTerms(sub, input);
  return stripe.subscriptions.update(
    input.subscriptionId,
    {
      items,
      proration_behavior: terms.proration_behavior,
      ...(terms.billing_cycle_anchor
        ? { billing_cycle_anchor: terms.billing_cycle_anchor }
        : {}),
      payment_behavior: PRORATED_PAYMENT_BEHAVIOR,
      metadata: planMetadata(sub, input),
    },
    { idempotencyKey: planUpdateKey(input, "plan") },
  );
}

export async function updateTrialPlan(
  stripe: Stripe,
  input: SubPlanUpdate,
  preloaded?: Stripe.Subscription,
): Promise<Stripe.Subscription> {
  const sub =
    preloaded ?? (await stripe.subscriptions.retrieve(input.subscriptionId));

  if (sub.status !== "trialing") {
    throw new Error(`Subscription ${sub.id} is not trialing`);
  }

  assertCurrency(sub, input.currency);
  const items = subUpdateItems(sub, input);

  const terms = subUpdateTerms(sub, input);
  return stripe.subscriptions.update(
    input.subscriptionId,
    {
      items,
      proration_behavior: terms.proration_behavior,
      ...(terms.billing_cycle_anchor
        ? { billing_cycle_anchor: terms.billing_cycle_anchor }
        : {}),
      metadata: planMetadata(sub, input),
    },
    { idempotencyKey: planUpdateKey(input, "trial") },
  );
}

/** Interval-only switch: prorated without an immediate invoice, re-anchored to now; free while trialing. */
export async function updateSubInterval(
  stripe: Stripe,
  input: Omit<SubPlanUpdate, "planKey"> & { planKey?: PlanKey },
  preloaded?: Stripe.Subscription,
): Promise<Stripe.Subscription> {
  const sub =
    preloaded ?? (await stripe.subscriptions.retrieve(input.subscriptionId));
  assertCurrency(sub, input.currency);
  const planKey = input.planKey ?? getSubscriptionPlanKey(sub);
  const items = subUpdateItems(sub, { ...input, planKey });

  const terms = subUpdateTerms(sub, { ...input, planKey });
  const params: Stripe.SubscriptionUpdateParams = {
    items,
    proration_behavior: terms.proration_behavior,
    ...(terms.billing_cycle_anchor
      ? { billing_cycle_anchor: terms.billing_cycle_anchor }
      : {}),
    metadata: planMetadata(sub, { ...input, planKey }),
  };

  return stripe.subscriptions.update(input.subscriptionId, params, {
    idempotencyKey: planUpdateKey({ ...input, planKey }, "plan"),
  });
}

function assertCurrency(sub: Stripe.Subscription, currency: Currency): void {
  const currentCurrency = subCurrency(sub);
  if (currentCurrency !== currency) {
    throw new Error(
      `Currency mismatch: subscription is ${currentCurrency}, requested ${currency}`,
    );
  }
}

function planMetadata(
  sub: Stripe.Subscription,
  input: SubPlanUpdate,
): Record<string, string> {
  return {
    ...sub.metadata,
    organizationId: input.organizationId,
    planKey: input.planKey,
  };
}
