/* @license Enterprise */

import type Stripe from "stripe";

import { MAX_EXTRA_SEATS } from "../catalog/limits.js";
import { hashedIdempotencyKey } from "../subscription/idempotencyKey.js";
import { hasPendingUpdate } from "../subscription/proratedUpdate.js";
import {
  getSubscriptionPlanKey,
  subExtraQty,
} from "../subscription/subscription.js";
import { subCurrency, subInterval } from "../subscription/subscriptionMeta.js";
import { subUpdateItems } from "../subscription/subscriptionUpdate.js";

type SeatQtyInput = {
  subscriptionId: string;
  organizationId: string;
  extraSeatQty: number;
  allowDecrease?: boolean;
  idempotencyKey?: string | null;
};

/** Quantity rules: increases invoice now, decreases credit the next invoice — trial or not. */
function seatProrationBehavior({
  decrease,
}: {
  decrease: boolean;
}): Stripe.SubscriptionUpdateParams.ProrationBehavior {
  if (decrease) return "create_prorations";
  return "always_invoice";
}

function seatUpdateKey(input: SeatQtyInput): string {
  return hashedIdempotencyKey(
    "seat-update",
    [
      input.organizationId,
      input.subscriptionId,
      input.extraSeatQty,
      String(Boolean(input.allowDecrease)),
    ],
    input.idempotencyKey,
  );
}

export async function setSeatQty(
  stripe: Stripe,
  input: SeatQtyInput,
): Promise<{ subscription: Stripe.Subscription; extraSeatQty: number }> {
  if (!Number.isInteger(input.extraSeatQty) || input.extraSeatQty < 0) {
    throw new Error("Extra seat count must be a non-negative integer");
  }
  if (input.extraSeatQty > MAX_EXTRA_SEATS) {
    throw new Error("Extra seat count exceeds the product limit");
  }

  const sub = await stripe.subscriptions.retrieve(input.subscriptionId);
  if (sub.metadata["organizationId"] !== input.organizationId) {
    throw new Error("Subscription does not belong to this organization");
  }
  if (hasPendingUpdate(sub)) {
    throw new Error(
      "Subscription has a pending update; complete payment first",
    );
  }
  const current = subExtraQty(sub);

  if (input.extraSeatQty < current && !input.allowDecrease) {
    throw new Error("Extra seat count must increase");
  }
  if (input.extraSeatQty === current) {
    return { subscription: sub, extraSeatQty: current };
  }

  const planKey = getSubscriptionPlanKey(sub);

  const currency = subCurrency(sub);
  const interval = subInterval(sub);

  const items = subUpdateItems(sub, {
    planKey,
    interval,
    currency,
    extraSeatQty: input.extraSeatQty,
    organizationId: input.organizationId,
  });

  const decrease = input.extraSeatQty < current;
  const prorationBehavior = seatProrationBehavior({ decrease });

  const updated = await stripe.subscriptions.update(
    input.subscriptionId,
    {
      items,
      proration_behavior: prorationBehavior,
    },
    {
      idempotencyKey: seatUpdateKey(input),
    },
  );

  return { subscription: updated, extraSeatQty: input.extraSeatQty };
}
