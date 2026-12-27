/* @license Enterprise */

import type Stripe from "stripe";

import { getPlanCatalog } from "../catalog/data.js";
import type { PlanUpdatePreview } from "../catalog/planUpdatePreview.js";
import { isAddonItem } from "./subscription.js";
import { subCurrency, subCustomerId } from "./subscriptionMeta.js";
import {
  subUpdateItems,
  subUpdateTerms,
  type SubPlanUpdate,
} from "./subscriptionUpdate.js";

export type { PlanUpdatePreview } from "../catalog/planUpdatePreview.js";

function toPreviewItems(
  items: Stripe.SubscriptionUpdateParams.Item[],
): Stripe.InvoiceCreatePreviewParams.SubscriptionDetails.Item[] {
  return items.map((item) => ({
    ...(item.id ? { id: item.id } : {}),
    ...(item.price ? { price: item.price } : {}),
    ...(item.quantity != null ? { quantity: item.quantity } : {}),
    ...(item.deleted ? { deleted: true } : {}),
  }));
}

export async function previewPlanUpdate(
  stripe: Stripe,
  input: SubPlanUpdate,
  preloaded?: Stripe.Subscription,
): Promise<PlanUpdatePreview> {
  const sub =
    preloaded ?? (await stripe.subscriptions.retrieve(input.subscriptionId));

  const currency = subCurrency(sub);
  if (currency !== input.currency) {
    throw new Error(
      `Currency mismatch: subscription is ${currency}, requested ${input.currency}`,
    );
  }

  const items = subUpdateItems(sub, input);
  const customerId = subCustomerId(sub);

  const terms = subUpdateTerms(sub, input);
  // Include add-on lines so previews don't look like removals.
  const unchangedAddons = sub.items.data
    .filter(
      (item) =>
        isAddonItem(item) !== null &&
        !items.some((update) => update.id === item.id),
    )
    .map((item) => ({
      id: item.id,
      price: item.price.id,
      quantity: item.quantity ?? 1,
    }));

  const invoice = await stripe.invoices.createPreview({
    customer: customerId,
    subscription: input.subscriptionId,
    subscription_details: {
      items: toPreviewItems([...items, ...unchangedAddons]),
      ...(terms.billing_cycle_anchor
        ? { billing_cycle_anchor: terms.billing_cycle_anchor }
        : {}),
      proration_behavior: terms.proration_behavior,
    },
  });

  return {
    amountDue: invoice.amount_due,
    currency,
    extraSeatQty: input.extraSeatQty,
    includedSeats: getPlanCatalog(input.planKey).includedSeats,
  };
}
