/* @license Enterprise */

import "server-only";

import { db } from "@hvelv/db";
import {
  isStripeResourceMissing,
  createPortal as stripePortal,
  type PortalFlow,
} from "@hvelv/stripe";

import {
  billingSettingsUrl,
  getStripeClient,
} from "@/features/billing/server/subscriptions/stripe/billing/client";
import {
  clearStripeCustomerRefs,
  ensureCustomer,
  probeStripeCustomer,
} from "@/features/billing/server/subscriptions/stripe/customers/ensureCustomer";
import type { PortalIntent } from "@/features/billing/server/types";
import { ApiError } from "@/lib/api/errors";

export async function createPortal(
  organizationId: string,
  organizationSlug: string,
  intent: PortalIntent = "payment",
): Promise<{ url: string }> {
  const sub = await db.query.OrgSubscription.findFirst({
    columns: {
      stripeCustomerId: true,
      stripeSubId: true,
      status: true,
      cancelAtEnd: true,
    },
    where: { organizationId },
  });

  if (!sub?.stripeCustomerId) {
    throw new ApiError({
      code: "bad_request",
      message: "No Stripe customer found for this organization",
    });
  }

  const stripe = getStripeClient();
  let customerId = sub.stripeCustomerId;
  let stripeSubId = sub.stripeSubId;
  if ((await probeStripeCustomer(stripe, customerId)) === "gone") {
    // Deleted customer: clear the stale projection and create a fresh one,
    // otherwise the portal fails forever with "No such customer".
    await clearStripeCustomerRefs({
      organizationId,
      stripeCustomerId: customerId,
    });
    customerId = (await ensureCustomer(organizationId)).customerId;
    stripeSubId = null;
  }

  if (intent === "cancel") {
    if (
      !stripeSubId ||
      (sub.status !== "active" && sub.status !== "trialing") ||
      sub.cancelAtEnd
    ) {
      throw new ApiError({
        code: "bad_request",
        message: "No active subscription to cancel",
      });
    }
  }

  const returnUrl = billingSettingsUrl(organizationSlug, "portal=return");
  const flow: PortalFlow | undefined =
    intent === "cancel"
      ? "cancel"
      : intent === "payment_method_update"
        ? "payment_method_update"
        : undefined;

  const openPortal = () =>
    stripePortal(stripe, {
      customerId,
      returnUrl,
      ...(flow ? { flow } : {}),
      ...(flow === "cancel" && stripeSubId
        ? { subscriptionId: stripeSubId }
        : {}),
    });

  let session: Awaited<ReturnType<typeof openPortal>>;
  try {
    session = await openPortal();
  } catch (error) {
    if (!isStripeResourceMissing(error)) throw error;
    // Confirmed gone mid-flight: clear so the next open starts clean.
    await clearStripeCustomerRefs({
      organizationId,
      stripeCustomerId: customerId,
    });
    throw new ApiError({
      code: "bad_request",
      message: "Your billing profile was reset. Please refresh and try again.",
    });
  }

  if (!session.url) {
    throw new ApiError({
      code: "internal_server_error",
      message: "Failed to create billing portal session",
    });
  }

  return { url: session.url };
}
