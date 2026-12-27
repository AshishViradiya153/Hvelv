import "server-only";

import type Stripe from "stripe";

import { db, eq } from "@hvelv/db";
import { BillingCustomer } from "@hvelv/db/schema";
import { parseOrganizationId } from "@hvelv/shared/lib/ids";
import { hashedIdempotencyKey, refId } from "@hvelv/stripe";

import { getStripeClient } from "@/features/billing/server/subscriptions/stripe/billing/client";

type CustomerWebhookEvent =
  | Stripe.CustomerCreatedEvent
  | Stripe.CustomerUpdatedEvent
  | Stripe.PaymentMethodAttachedEvent
  | Stripe.PaymentMethodDetachedEvent;

/** PMs attached outside the SetupIntent flow (Portal, Checkout) don't fire
 * `setup_intent.succeeded`; guarantee an invoice default for auto-charge retries. */
async function ensureDefaultPaymentMethod(
  stripeCustomerId: string,
  paymentMethodId: string,
): Promise<void> {
  try {
    const stripe = getStripeClient();
    const customer = await stripe.customers.retrieve(stripeCustomerId);
    if (customer.deleted) return;
    if (customer.invoice_settings.default_payment_method) return;
    await stripe.customers.update(
      stripeCustomerId,
      {
        invoice_settings: { default_payment_method: paymentMethodId },
      },
      {
        idempotencyKey: hashedIdempotencyKey(
          "pm-attached-default",
          [paymentMethodId, stripeCustomerId],
          "stable",
        ),
      },
    );
  } catch (error) {
    console.warn("[webhook] failed to ensure default payment method", {
      stripeCustomerId,
      paymentMethodId,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

export async function handleCustomerEvent(
  event: CustomerWebhookEvent,
): Promise<void> {
  switch (event.type) {
    case "customer.created": {
      const { id, email, metadata } = event.data.object;
      const organizationId = parseOrganizationId(
        metadata["organizationId"] ?? "",
      );
      if (!organizationId) {
        throw new Error(
          `Stripe customer ${id} is missing organization metadata`,
        );
      }
      await db
        .insert(BillingCustomer)
        .values({
          organizationId,
          stripeCustomerId: id,
          stripeCustomerEmail: email,
        })
        .onConflictDoUpdate({
          target: BillingCustomer.organizationId,
          set: {
            stripeCustomerId: id,
            stripeCustomerEmail: email,
            updatedAt: new Date(),
          },
        });
      return;
    }
    case "customer.updated": {
      if (
        !event.data.previous_attributes ||
        !("email" in event.data.previous_attributes)
      ) {
        return;
      }
      const { id, email } = event.data.object;
      await db
        .update(BillingCustomer)
        .set({ stripeCustomerEmail: email, updatedAt: new Date() })
        .where(eq(BillingCustomer.stripeCustomerId, id));
      return;
    }
    case "payment_method.attached": {
      const stripeCustomerId = refId(event.data.object.customer);
      if (!stripeCustomerId) return;
      await db
        .update(BillingCustomer)
        .set({ hasPaymentMethod: true, updatedAt: new Date() })
        .where(eq(BillingCustomer.stripeCustomerId, stripeCustomerId));
      await ensureDefaultPaymentMethod(stripeCustomerId, event.data.object.id);
      return;
    }
    case "payment_method.detached": {
      const stripeCustomerId = refId(event.data.previous_attributes?.customer);
      if (!stripeCustomerId) return;
      const billingCustomer = await db.query.BillingCustomer.findFirst({
        columns: { organizationId: true },
        where: { stripeCustomerId },
      });
      if (!billingCustomer) return;
      const paymentMethods =
        await getStripeClient().customers.listPaymentMethods(stripeCustomerId, {
          limit: 1,
        });
      await db
        .update(BillingCustomer)
        .set({
          hasPaymentMethod: paymentMethods.data.length > 0,
          updatedAt: new Date(),
        })
        .where(eq(BillingCustomer.stripeCustomerId, stripeCustomerId));
      return;
    }
  }
}
