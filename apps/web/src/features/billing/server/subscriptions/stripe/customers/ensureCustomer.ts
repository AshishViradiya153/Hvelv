/* @license Enterprise */

import "server-only";

import type Stripe from "stripe";

import { and, db, eq, sql } from "@hvelv/db";
import { BillingCustomer, OrgSubscription } from "@hvelv/db/schema";
import { createCustomer, isStripeResourceMissing } from "@hvelv/stripe";

import { invalidateOrgPlanKey } from "@/features/billing/server/plans/planCache";
import { getStripeClient } from "@/features/billing/server/subscriptions/stripe/billing/client";

type Customer = {
  customerId: string;
};

/** "unknown" is a transient lookup failure: never treat it as deleted. */
export type StripeCustomerProbe = "live" | "gone" | "unknown";

/** Confirms whether Stripe still has this customer (`customer.deleted` or a 404). */
export async function probeStripeCustomer(
  stripe: Stripe,
  customerId: string,
): Promise<StripeCustomerProbe> {
  try {
    const customer = await stripe.customers.retrieve(customerId);
    return customer.deleted ? "gone" : "live";
  } catch (error) {
    if (isStripeResourceMissing(error)) return "gone";
    console.warn("[billing] failed to read Stripe customer", {
      customerId,
      error: error instanceof Error ? error.message : String(error),
    });
    return "unknown";
  }
}

/** Drop local refs to a customer Stripe deleted; stale ids break checkout. */
export async function clearStripeCustomerRefs(input: {
  organizationId: string;
  stripeCustomerId: string;
}): Promise<void> {
  const now = new Date();
  await db.transaction(async (tx) => {
    await tx
      .update(OrgSubscription)
      .set({
        stripeCustomerId: null,
        stripeSubId: null,
        status: "canceled",
        cancelAtEnd: false,
        phases: [],
        canceledAt: now,
        updatedAt: now,
      })
      .where(
        and(
          eq(OrgSubscription.organizationId, input.organizationId),
          eq(OrgSubscription.stripeCustomerId, input.stripeCustomerId),
        ),
      );
    // BillingCustomer.stripeCustomerId is NOT NULL: deleting the projection
    // is the only honest clear (its entitlements cascade with it).
    await tx
      .delete(BillingCustomer)
      .where(eq(BillingCustomer.stripeCustomerId, input.stripeCustomerId));
  });
  await invalidateOrgPlanKey(input.organizationId);
}

/** Auxiliary projection: a failure must not block customer creation. */
async function saveBillingCustomer(input: {
  organizationId: string;
  stripeCustomerId: string;
  email: string | null | undefined;
  initialCard: boolean | null;
}): Promise<void> {
  try {
    await db
      .insert(BillingCustomer)
      .values({
        organizationId: input.organizationId,
        stripeCustomerId: input.stripeCustomerId,
        stripeCustomerEmail: input.email ?? null,
        hasPaymentMethod: input.initialCard,
      })
      .onConflictDoUpdate({
        target: BillingCustomer.organizationId,
        set: {
          stripeCustomerId: input.stripeCustomerId,
          ...(input.email ? { stripeCustomerEmail: input.email } : {}),
          updatedAt: new Date(),
        },
      });
  } catch (error) {
    console.error("[billing] failed to persist billing customer", {
      organizationId: input.organizationId,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

/** Keep the Stripe customer's email/name aligned with the current owner/org; best-effort, never block checkout. */
async function syncCustomerProfile(
  customerId: string,
  email: string | undefined,
  name: string | undefined,
): Promise<StripeCustomerProbe> {
  try {
    const stripe = getStripeClient();
    const customer = await stripe.customers.retrieve(customerId);
    if (customer.deleted) return "gone";
    const patch: { email?: string; name?: string } = {};
    if (email && customer.email !== email) patch.email = email;
    if (name && customer.name !== name) patch.name = name;
    if (Object.keys(patch).length > 0) {
      await stripe.customers.update(customerId, patch);
    }
    return "live";
  } catch (error) {
    if (isStripeResourceMissing(error)) return "gone";
    console.warn("[billing] failed to sync Stripe customer profile", {
      customerId,
      error,
    });
    return "unknown";
  }
}

/** Stripe's per-org key dedupes concurrent callers; no DB tx spans the API call. */
export async function ensureCustomer(
  organizationId: string,
): Promise<Customer> {
  const existing = await db.query.OrgSubscription.findFirst({
    columns: { stripeCustomerId: true },
    where: { organizationId },
  });

  const organization = await db.query.Organization.findFirst({
    columns: { name: true },
    where: { id: organizationId },
    with: {
      Members: {
        columns: {},
        where: { role: "owner" },
        limit: 1,
        with: {
          User: {
            columns: { email: true, name: true },
          },
        },
      },
    },
  });
  if (!organization) {
    throw new Error(`Organization ${organizationId} not found`);
  }

  const owner = organization.Members[0]?.User;
  const email = owner?.email;

  if (existing?.stripeCustomerId) {
    const state = await syncCustomerProfile(
      existing.stripeCustomerId,
      email,
      organization.name,
    );
    if (state !== "gone") {
      await saveBillingCustomer({
        organizationId,
        stripeCustomerId: existing.stripeCustomerId,
        email,
        initialCard: null,
      });
      return {
        customerId: existing.stripeCustomerId,
      };
    }
    // Stripe deleted the customer: a stale id makes checkout/portal/card
    // setup fail forever with "No such customer". Clear it, then create a
    // fresh customer below.
    await clearStripeCustomerRefs({
      organizationId,
      stripeCustomerId: existing.stripeCustomerId,
    });
  }

  if (!email) {
    throw new Error(
      `Organization ${organizationId} has no owner email for Stripe customer`,
    );
  }

  const stripe = getStripeClient();
  const customer = await createCustomer(stripe, {
    organizationId,
    email,
    name: organization.name,
    // The old customer's idempotency key may still be cached by Stripe for
    // 24h and would replay the deleted customer: scope the recreate to it.
    ...(existing?.stripeCustomerId
      ? {
          idempotencyKey: `org-customer-${organizationId}-${existing.stripeCustomerId}`,
        }
      : {}),
  });

  await db
    .insert(OrgSubscription)
    .values({
      organizationId,
      plan: null,
      status: "incomplete",
      stripeCustomerId: customer.id,
    })
    .onConflictDoUpdate({
      target: OrgSubscription.organizationId,
      set: {
        stripeCustomerId: customer.id,
        // A cleared row is live-looking or canceled; a fresh customer means
        // "no subscription yet", which also re-opens checkout and trial.
        status: "incomplete",
        updatedAt: new Date(),
      },
      // Never replace a customer id another caller already committed.
      setWhere: sql`${OrgSubscription.stripeCustomerId} IS NULL`,
    });

  const saved = await db.query.OrgSubscription.findFirst({
    columns: { stripeCustomerId: true },
    where: { organizationId },
  });
  if (!saved?.stripeCustomerId) {
    throw new Error(
      `Failed to persist Stripe customer for organization ${organizationId}`,
    );
  }

  const created = saved.stripeCustomerId === customer.id;
  await saveBillingCustomer({
    organizationId,
    stripeCustomerId: saved.stripeCustomerId,
    email: created ? customer.email : email,
    // A customer that won the race may already have a card: unknown, not false.
    initialCard: created ? false : null,
  });

  return {
    customerId: saved.stripeCustomerId,
  };
}
