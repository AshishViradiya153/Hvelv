/* @license Enterprise */

import type Stripe from "stripe";

import { refId } from "../subscription/paymentMethod.js";

type CheckoutOverrides = {
  organizationId?: string;
  planKey?: string;
  trialWithCard?: boolean;
  actorUserId?: string;
};

export function checkoutCanSync(session: Stripe.Checkout.Session): boolean {
  if (session.mode !== "subscription") return false;
  return (
    session.payment_status === "paid" ||
    session.payment_status === "no_payment_required"
  );
}

export function checkoutSubId(session: Stripe.Checkout.Session): string | null {
  return refId(session.subscription);
}

export function checkoutOverrides(
  session: Stripe.Checkout.Session,
): CheckoutOverrides {
  const organizationId = session.metadata?.["organizationId"];
  const planKey = session.metadata?.["planKey"];
  return {
    ...(organizationId ? { organizationId } : {}),
    ...(planKey ? { planKey } : {}),
    trialWithCard: session.metadata?.["trialWithCard"] === "true",
    ...(session.metadata?.["actorUserId"]
      ? { actorUserId: session.metadata["actorUserId"] }
      : {}),
  };
}
