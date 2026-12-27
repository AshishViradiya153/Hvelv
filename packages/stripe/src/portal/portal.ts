/* @license Enterprise */

import type Stripe from "stripe";

export type PortalFlow = "cancel" | "payment_method_update";

type PortalInput = {
  customerId: string;
  returnUrl: string;
  flow?: PortalFlow;
  subscriptionId?: string;
};

export async function createPortal(
  stripe: Stripe,
  input: PortalInput,
): Promise<Stripe.BillingPortal.Session> {
  if (input.flow === "cancel" && input.subscriptionId) {
    return stripe.billingPortal.sessions.create({
      customer: input.customerId,
      return_url: input.returnUrl,
      flow_data: {
        type: "subscription_cancel",
        subscription_cancel: {
          subscription: input.subscriptionId,
        },
        after_completion: {
          type: "redirect",
          redirect: {
            return_url: input.returnUrl,
          },
        },
      },
    });
  }

  if (input.flow === "payment_method_update") {
    return stripe.billingPortal.sessions.create({
      customer: input.customerId,
      return_url: input.returnUrl,
      flow_data: {
        type: "payment_method_update",
        after_completion: {
          type: "redirect",
          redirect: {
            return_url: input.returnUrl,
          },
        },
      },
    });
  }

  return stripe.billingPortal.sessions.create({
    customer: input.customerId,
    return_url: input.returnUrl,
  });
}
