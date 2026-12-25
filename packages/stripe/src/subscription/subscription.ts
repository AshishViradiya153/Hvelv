/* @license Enterprise */

import type Stripe from "stripe";

import {
  ADDON_KEYS,
  addonPriceForPriceId,
  getAddonProductId,
  getPlanCatalog,
  getPriceId,
  planKeyForPriceId,
  type AddonKey,
  type Currency,
  type Interval,
  type PlanKey,
} from "../catalog/data.js";
import {
  subCurrency,
  subCustomerId,
  subInterval,
  SubscriptionDataError,
} from "./subscriptionMeta.js";
import { hasScheduledCancel } from "./subscriptionResume.js";

type SubSnapshot = {
  planKey: PlanKey;
  status: Stripe.Subscription.Status;
  stripeCustomerId: string;
  stripeSubId: string;
  priceId: string | null;
  seatPriceId: string | null;
  periodStart: Date | null;
  periodEnd: Date | null;
  cancelAtEnd: boolean;
  canceledAt: Date | null;
  trialEndsAt: Date | null;
  /** Card was on file when the trial was created (Stripe metadata). */
  trialWithCard: boolean;
  currency: Currency;
  interval: Interval;
  seats: number;
  included: number;
};

/** Trust the price, not metadata: pending/stale metadata grants wrong entitlements. */
export function getSubscriptionPlanKey(sub: Stripe.Subscription): PlanKey {
  const currency = subCurrency(sub);
  const interval = subInterval(sub);
  for (const item of sub.items.data) {
    const priceId = item.price.id;
    if (!priceId) continue;
    const fromPrice = planKeyForPriceId(priceId, currency, interval);
    if (fromPrice) return fromPrice;
  }
  // Non-catalog price (legacy/dashboard-created): fail loudly instead of
  // entitling by metadata, which pending/stale writes can make wrong.
  throw new SubscriptionDataError(
    `Subscription ${sub.id} has no catalog price (currency=${currency}, interval=${interval})`,
  );
}

function priceProductId(item: Stripe.SubscriptionItem): string | null {
  const product = item.price.product;
  return typeof product === "string" ? product : product.id;
}

/** Catalog or dashboard-created add-on line. */
export function isAddonItem(item: Stripe.SubscriptionItem): AddonKey | null {
  const fromPrice = addonPriceForPriceId(item.price.id);
  if (fromPrice) return fromPrice.addonKey;
  const product = item.price.product;
  const productId = typeof product === "string" ? product : product.id;
  for (const key of ADDON_KEYS) {
    if (productId === getAddonProductId(key)) return key;
  }
  return null;
}

/** Unique add-on line, or null; fails on duplicates. */
export function subAddonItem(
  sub: Stripe.Subscription,
): Stripe.SubscriptionItem | null {
  const items = sub.items.data.filter((item) => isAddonItem(item) !== null);
  if (items.length > 1) {
    throw new SubscriptionDataError(
      `Subscription ${sub.id} has ambiguous add-on line items`,
    );
  }
  return items[0] ?? null;
}

/** Extra-user line: catalog seat price or extra-user product (legacy prices). */
export function isExtraUserItem(
  item: Stripe.SubscriptionItem,
  planKey: PlanKey,
  currency: Currency,
  interval: Interval,
): boolean {
  const itemPriceId = item.price.id;
  if (!itemPriceId) return false;
  const expectedSeatPriceId = getPriceId({
    planKey,
    currency,
    interval,
    kind: "extraUser",
  });
  if (expectedSeatPriceId && itemPriceId === expectedSeatPriceId) return true;
  return priceProductId(item) === getPlanCatalog(planKey).products.extraUser;
}

function findPriceIds(
  planKey: PlanKey,
  currency: Currency,
  interval: Interval,
  items: Stripe.SubscriptionItem[],
): {
  priceId: string | null;
  seatPriceId: string | null;
  extraSeatQty: number;
} {
  const expectedPlanPriceId = getPriceId({
    planKey,
    currency,
    interval,
    kind: "plan",
  });

  let priceId: string | null = null;
  let seatPriceId: string | null = null;
  let extraSeatQty = 0;

  for (const item of items) {
    const itemPriceId = item.price.id;
    if (!itemPriceId) continue;

    if (itemPriceId === expectedPlanPriceId) {
      priceId = itemPriceId;
      continue;
    }

    if (isExtraUserItem(item, planKey, currency, interval)) {
      seatPriceId = itemPriceId;
      extraSeatQty = item.quantity ?? 0;
    }
  }

  return { priceId, seatPriceId, extraSeatQty };
}

export function subExtraQty(sub: Stripe.Subscription): number {
  const planKey = getSubscriptionPlanKey(sub);
  const currency = subCurrency(sub);
  const interval = subInterval(sub);
  return findPriceIds(planKey, currency, interval, sub.items.data).extraSeatQty;
}

/** Latest period end across all items. */
export function subscriptionPeriodEnd(sub: Stripe.Subscription): number | null {
  const ends = sub.items.data
    .map((item) => item.current_period_end)
    .filter((end) => typeof end === "number");
  return ends.length > 0 ? Math.max(...ends) : null;
}

function resolveSubscriptionPeriod(sub: Stripe.Subscription): {
  periodStart: Date | null;
  periodEnd: Date | null;
} {
  const items = sub.items.data;
  const periodStarts = items.map((item) => item.current_period_start);
  const periodEnd = subscriptionPeriodEnd(sub);

  if (periodStarts.length === 0 || periodEnd === null) {
    return { periodStart: null, periodEnd: null };
  }

  return {
    periodStart: new Date(Math.min(...periodStarts) * 1000),
    periodEnd: new Date(periodEnd * 1000),
  };
}

export async function retrieveSubscription(
  stripe: Stripe,
  subscriptionId: string,
): Promise<Stripe.Subscription> {
  return stripe.subscriptions.retrieve(subscriptionId);
}

export function toSubSnapshot(sub: Stripe.Subscription): SubSnapshot {
  const planKey = getSubscriptionPlanKey(sub);
  const currency = subCurrency(sub);
  const interval = subInterval(sub);
  const catalog = getPlanCatalog(planKey);
  const { priceId, seatPriceId, extraSeatQty } = findPriceIds(
    planKey,
    currency,
    interval,
    sub.items.data,
  );

  const resolvedSeatPriceId = extraSeatQty > 0 ? seatPriceId : null;

  const customerId = subCustomerId(sub);

  const { periodStart, periodEnd } = resolveSubscriptionPeriod(sub);
  const canceledAt = sub.canceled_at ? new Date(sub.canceled_at * 1000) : null;
  const trialEndsAt = sub.trial_end ? new Date(sub.trial_end * 1000) : null;

  return {
    planKey,
    status: sub.status,
    stripeCustomerId: customerId,
    stripeSubId: sub.id,
    priceId,
    seatPriceId: resolvedSeatPriceId,
    periodStart,
    periodEnd,
    cancelAtEnd: hasScheduledCancel(sub),
    canceledAt,
    trialEndsAt,
    trialWithCard: sub.metadata["trialWithCard"] === "true",
    currency,
    interval,
    seats: catalog.includedSeats + extraSeatQty,
    included: catalog.includedSeats,
  };
}
