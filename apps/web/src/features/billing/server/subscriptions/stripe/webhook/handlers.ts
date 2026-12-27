/* @license Enterprise */

import "server-only";

import type Stripe from "stripe";

import { db } from "@hvelv/db";
import {
  asPlanKey,
  checkoutCanSync,
  checkoutOverrides,
  checkoutSubId,
  hashedIdempotencyKey,
  invoiceSubId,
  isActiveSchedule,
  isStripeCardError,
  isStripeResourceMissing,
  refId,
  retrieveSubscription,
} from "@hvelv/stripe";

import { trySyncEntitlements } from "@/features/billing/server/license";
import { getStripeClient } from "@/features/billing/server/subscriptions/stripe/billing/client";
import { cancelDuplicateLiveSubscriptions } from "@/features/billing/server/subscriptions/stripe/billing/duplicateSubGuard";
import {
  findOrganizationIdByStripeCustomerId,
  syncFromStripe,
} from "@/features/billing/server/subscriptions/stripe/billing/syncSubscription";
import { persistPaymentMethod } from "@/features/billing/server/subscriptions/stripe/customers/persistPaymentMethod";

import { resolveSetupSubscriptionId } from "./setupIntentResolver.ts";

export async function handleCheckoutCompleted(
  session: Stripe.Checkout.Session,
  eventCreatedAt: number,
  eventId?: string | undefined,
): Promise<void> {
  if (!checkoutCanSync(session)) return;

  const subscriptionId = checkoutSubId(session);
  if (!subscriptionId) return;

  const stripe = getStripeClient();
  const subscription = await retrieveSubscription(stripe, subscriptionId);
  const overrides = checkoutOverrides(session);
  const planKey = asPlanKey(overrides.planKey);
  const eventAt = new Date(eventCreatedAt * 1000);

  await syncFromStripe(subscription, {
    organizationId: overrides.organizationId,
    planKey: planKey ?? undefined,
    eventCreatedAt: eventAt,
    eventId,
    force: true,
  });
  const customerId = refId(subscription.customer);
  const organizationId =
    overrides.organizationId ?? subscription.metadata["organizationId"];
  if (overrides.organizationId && customerId) {
    await cancelDuplicateLiveSubscriptions({
      organizationId: overrides.organizationId,
      stripeCustomerId: customerId,
      keepSubId: subscription.id,
    });
  }
  if (organizationId && customerId) {
    await trySyncEntitlements(stripe, {
      organizationId,
      stripeCustomerId: customerId,
    });
  }
}

/** Full payload (not an {id}-only ref) usable as the fallback snapshot. */
function isFullSubscription(
  sub: Partial<Stripe.Subscription>,
): sub is Stripe.Subscription {
  return sub.object === "subscription";
}

/** Applies Stripe's current subscription, not the event payload, so out-of-order events converge. */
export async function handleSubscriptionEvent(
  subscription: Pick<Stripe.Subscription, "id"> & Partial<Stripe.Subscription>,
  eventCreatedAt: number,
  eventId?: string | undefined,
): Promise<void> {
  const stripe = getStripeClient();
  let latest: Stripe.Subscription;
  try {
    // Expand once: later branches read the customer, payment method and schedule.
    latest = await stripe.subscriptions.retrieve(subscription.id, {
      expand: ["default_payment_method", "customer", "schedule"],
    });
  } catch (error) {
    // Transient failures retry; only a truly missing subscription falls back
    // to the payload, and only when it already carries the final state.
    if (!isStripeResourceMissing(error)) throw error;
    if (!isFullSubscription(subscription)) {
      // No usable snapshot: throw so Stripe redelivers instead of acking
      // a sync that never happened.
      throw new Error(
        `Subscription ${subscription.id} vanished before sync (status ${subscription.status})`,
        { cause: error },
      );
    }
    latest = subscription;
  }

  await syncFromStripe(latest, {
    eventCreatedAt: new Date(eventCreatedAt * 1000),
    eventId,
  });

  // Cancellation must not wait for the summary webhook to revoke entitlements.
  const customerId = refId(latest.customer);
  const organizationId = customerId
    ? await findOrganizationIdByStripeCustomerId(customerId)
    : null;
  if (organizationId && customerId) {
    await trySyncEntitlements(stripe, {
      organizationId,
      stripeCustomerId: customerId,
    });
  }
}

async function resolveOrgIdByCustomer(
  customerId: string | null,
): Promise<string | null> {
  if (!customerId) return null;
  return findOrganizationIdByStripeCustomerId(customerId);
}

function invoiceCustomerId(invoice: Stripe.Invoice): string | null {
  return refId(invoice.customer);
}

/** Open charge-automatically invoices, oldest first (Stripe lists newest first). */
async function listOpenSubscriptionInvoices(
  stripe: Stripe,
  subscriptionId: string,
): Promise<Stripe.Invoice[]> {
  const openInvoices: Stripe.Invoice[] = [];
  for await (const invoice of stripe.invoices.list({
    subscription: subscriptionId,
    status: "open",
    collection_method: "charge_automatically",
    limit: 100,
  })) {
    openInvoices.push(invoice);
  }
  return openInvoices.reverse();
}

/** An invoice changes payment state: re-apply its subscription as Stripe has it now. */
export async function syncSubscriptionFromInvoice(
  invoice: Stripe.Invoice,
  eventCreatedAt: number,
  eventId?: string | undefined,
): Promise<void> {
  const subscriptionId = invoiceSubId(invoice);
  if (!subscriptionId) return;
  await handleSubscriptionEvent(
    { id: subscriptionId },
    eventCreatedAt,
    eventId,
  );
}

/** Disputes and early fraud warnings page ops; refunding is a human decision. */
export async function handleRiskEvent(
  event:
    | Stripe.ChargeDisputeCreatedEvent
    | Stripe.RadarEarlyFraudWarningCreatedEvent,
): Promise<void> {
  const object = event.data.object;
  const chargeId =
    typeof object.charge === "string" ? object.charge : object.charge.id;
  let charge: Stripe.Charge;
  try {
    charge = await getStripeClient().charges.retrieve(chargeId);
  } catch (error) {
    if (!isStripeResourceMissing(error)) throw error;
    console.error(
      `[stripe-risk] ${event.type} for missing charge; nothing attributable`,
      { eventId: event.id, chargeId },
    );
    return;
  }
  const customerId =
    typeof charge.customer === "string"
      ? charge.customer
      : (charge.customer?.id ?? null);
  const organizationId = customerId
    ? await findOrganizationIdByStripeCustomerId(customerId)
    : null;
  console.error(`[stripe-risk] ${event.type}`, {
    eventId: event.id,
    chargeId,
    customerId,
    organizationId,
  });
}

/** Schedule events re-sync expanded so stored phases mirror Stripe. */
export async function handleSubscriptionScheduleEvent(
  schedule: Stripe.SubscriptionSchedule,
  eventCreatedAt: number,
  eventId?: string | undefined,
): Promise<void> {
  const subscriptionId = refId(schedule.subscription ?? null);
  if (!subscriptionId) return;

  const stripe = getStripeClient();
  const sub = await stripe.subscriptions.retrieve(subscriptionId, {
    expand: ["schedule"],
  });
  const organizationId =
    schedule.metadata?.["organizationId"] ?? sub.metadata["organizationId"];
  if (!organizationId || sub.metadata["organizationId"] !== organizationId)
    return;

  await syncFromStripe(sub, {
    organizationId,
    eventCreatedAt: new Date(eventCreatedAt * 1000),
    eventId,
  });

  if (!isActiveSchedule(schedule)) {
    const { queueSeatQuantitySync } =
      await import("@/lib/trigger/queueSeatQuantitySync");
    await queueSeatQuantitySync(organizationId, "5m");
  }
}

/** Saved card retries open invoices: set it default first, then pay only when the live
 * subscription is past_due/unpaid (persisted status can lag). */
export async function handleSetupIntentSucceeded(
  intent: Stripe.SetupIntent,
): Promise<void> {
  if (intent.status !== "succeeded") return;
  const customerId = refId(intent.customer);
  const paymentMethodId = refId(intent.payment_method);
  if (!customerId || !paymentMethodId) return;

  const row = await db.query.OrgSubscription.findFirst({
    columns: { organizationId: true, stripeSubId: true },
    where: { stripeCustomerId: customerId },
  });
  if (row) {
    await persistPaymentMethod({
      organizationId: row.organizationId,
      stripeCustomerId: customerId,
      hasPaymentMethod: true,
    });
  }

  const stripe = getStripeClient();

  // The Stripe event can land before finishCard persists the subscription.
  const subs = row?.stripeSubId
    ? { data: [] }
    : await stripe.subscriptions.list({
        customer: customerId,
        status: "all",
        limit: 100,
      });
  const subscriptionId = resolveSetupSubscriptionId(
    row?.stripeSubId,
    subs.data,
  );
  if (!subscriptionId) throw new Error("Card setup subscription not found yet");

  await stripe.customers.update(
    customerId,
    {
      invoice_settings: { default_payment_method: paymentMethodId },
    },
    {
      idempotencyKey: hashedIdempotencyKey(
        "setup-intent-default-pm-customer",
        [intent.id, customerId],
        "stable",
      ),
    },
  );
  const updated = await stripe.subscriptions.update(
    subscriptionId,
    {
      default_payment_method: paymentMethodId,
    },
    {
      idempotencyKey: hashedIdempotencyKey(
        "setup-intent-default-pm-sub",
        [intent.id, subscriptionId],
        "stable",
      ),
    },
  );

  if (updated.status !== "past_due" && updated.status !== "unpaid") return;

  const invoices = await listOpenSubscriptionInvoices(stripe, subscriptionId);

  for (const invoice of invoices) {
    const idempotencyKey = hashedIdempotencyKey(
      "setup-intent-pay",
      [intent.id, invoice.id],
      "stable",
    );
    try {
      await stripe.invoices.pay(
        invoice.id,
        { payment_method: paymentMethodId },
        { idempotencyKey },
      );
    } catch (error) {
      // A decline is final for this webhook; Stripe dunning retries on its
      // own schedule. Anything else retries only while the invoice is open.
      if (isStripeCardError(error)) {
        console.warn("[webhook] setup intent invoice declined", {
          invoiceId: invoice.id,
          organizationId: row?.organizationId ?? null,
          error,
        });
        continue;
      }
      const refreshed = await stripe.invoices.retrieve(invoice.id);
      if (refreshed.status === "open") throw error;
    }
  }
}

/** Invoice finalization failed: payment state unchanged; retry cannot fix it. */
export async function handleInvoiceFinalizationFailed(
  invoice: Stripe.Invoice,
  eventId?: string | undefined,
): Promise<void> {
  const organizationId = await resolveOrgIdByCustomer(
    invoiceCustomerId(invoice),
  );
  console.error("[stripe-billing] invoice finalization failed", {
    eventId,
    invoiceId: invoice.id,
    organizationId: organizationId ?? null,
    code: invoice.last_finalization_error?.code ?? null,
    message: invoice.last_finalization_error?.message ?? null,
  });
}
