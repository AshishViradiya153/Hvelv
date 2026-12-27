/* @license Enterprise */

import "server-only";

import { waitUntil } from "@vercel/functions";
import type Stripe from "stripe";

import { and, db, eq, sql } from "@hvelv/db";
import { StripeEvent } from "@hvelv/db/schema";
import { parseOrganizationId } from "@hvelv/shared/lib/ids";
import {
  catalogStripeMode,
  hashedIdempotencyKey,
  isStripeResourceMissing,
  STRIPE_API_VERSION,
  SubscriptionDataError,
  verifyWebhookEvent,
} from "@hvelv/stripe";

import { isBillingEnabled } from "@/features/billing/server/billingEnabled";
import { getStripeClient } from "@/features/billing/server/subscriptions/stripe/billing/client";
import { findOrganizationIdByStripeCustomerId } from "@/features/billing/server/subscriptions/stripe/billing/syncSubscription";
import { ApiError } from "@/lib/api/errors";
import { env } from "@/lib/env";

import { claimOutcome, staleClaimBoundary } from "./claim";
import { handleCustomerEvent } from "./customerHandlers";
import { handleEntitlementsUpdated } from "./entitlementHandlers";
import {
  handleCheckoutCompleted,
  handleInvoiceFinalizationFailed,
  handleRiskEvent,
  handleSetupIntentSucceeded,
  handleSubscriptionEvent,
  handleSubscriptionScheduleEvent,
  syncSubscriptionFromInvoice,
} from "./handlers";

/** Cancel a live sub whose org was hard-deleted, then ack; false = org exists, retry. */
async function tryCancelOrphanSubscription(
  event: Stripe.Event,
): Promise<boolean> {
  const object = event.data.object as {
    id?: string;
    subscription?: string | { id: string } | null;
    metadata?: Record<string, string> | null;
  };
  const subRef = object.subscription ?? object.id;
  const subscriptionId =
    typeof subRef === "string" ? subRef : (subRef?.id ?? null);
  // Invoice/schedule objects carry no org metadata: resolve it via the sub.
  let organizationId = object.metadata?.["organizationId"];
  if (!organizationId && subscriptionId) {
    try {
      const sub =
        await getStripeClient().subscriptions.retrieve(subscriptionId);
      organizationId = sub.metadata["organizationId"] ?? undefined;
    } catch (retrieveError) {
      if (isStripeResourceMissing(retrieveError)) return true;
      throw retrieveError;
    }
  }
  if (!organizationId) return false;
  const org = await db.query.Organization.findFirst({
    columns: { id: true },
    where: { id: organizationId },
  });
  if (org) return false;
  if (!subscriptionId) return false;
  try {
    await getStripeClient().subscriptions.cancel(
      subscriptionId,
      {
        prorate: false,
        invoice_now: false,
      },
      {
        idempotencyKey: hashedIdempotencyKey(
          "cancel-orphan-sub",
          [subscriptionId],
          event.id,
        ),
      },
    );
  } catch (cancelError) {
    if (isStripeResourceMissing(cancelError)) return true;
    // A second event for the same sub re-executes the cancel under a fresh
    // key; tolerate already-terminal subs instead of redelivery-looping.
    let again: Stripe.Subscription;
    try {
      again = await getStripeClient().subscriptions.retrieve(subscriptionId);
    } catch (retrieveError) {
      // Subscription gone = already terminal. A transient retrieve failure must
      // not ack: the orphan sub may still be billing the customer.
      if (isStripeResourceMissing(retrieveError)) return true;
      throw cancelError;
    }
    if (again.status === "canceled" || again.status === "incomplete_expired") {
      return true;
    }
    throw cancelError;
  }
  console.warn("[webhook] canceled orphan subscription for deleted org", {
    eventId: event.id,
    eventType: event.type,
    organizationId,
    subscriptionId,
  });
  return true;
}

/** Seat sync after pending-update events: metadata org must parse as a
 * branded id before it can drive billing work. */
async function queueSeatSyncForEvent(event: Stripe.Event): Promise<void> {
  const organizationId = parseOrganizationId(
    (event.data.object as Stripe.Subscription).metadata["organizationId"] ?? "",
  );
  if (!organizationId) return;
  const { queueSeatQuantitySync } =
    await import("@/lib/trigger/queueSeatQuantitySync");
  await queueSeatQuantitySync(organizationId, "5m");
}

async function dispatchStripeEvent(event: Stripe.Event): Promise<void> {
  try {
    await routeStripeEvent(event);
    // Emit errors propagate: Stripe redelivers and handlers are idempotent,
    // so a lost emit is retried instead of silently acked away.
    await emitSubscriptionWebhook(event);
  } catch (error) {
    if (!(error instanceof SubscriptionDataError)) throw error;
    // Any event type can belong to a hard-deleted org (invoice/schedule
    // included): ack only when the orphan guard proves the org is gone.
    if (await tryCancelOrphanSubscription(event)) return;
    if (event.type === "customer.subscription.deleted") {
      console.warn(
        "[webhook] subscription deleted for unknown org; acknowledged",
        {
          eventId: event.id,
          subscriptionId: (event.data.object as { id?: string }).id,
        },
      );
      return;
    }
    console.error("[webhook] subscription data error; will retry", {
      eventId: event.id,
      eventType: event.type,
      error: error.message,
    });
    throw error;
  }
}

/** Mirror Stripe subscription lifecycle into the outbound webhook catalog. */
async function emitSubscriptionWebhook(event: Stripe.Event): Promise<void> {
  // Only subscription-shaped objects belong in the catalog; checkout etc.
  // carry metadata.organizationId but are not subscriptions.
  if (!event.type.startsWith("customer.subscription.")) return;
  const object = event.data.object as Stripe.Subscription;
  const organizationId = object.metadata["organizationId"];
  if (!organizationId) return;
  const { emitWebhook } = await import("@/lib/webhooks/emit");
  const { db } = await import("@hvelv/db");
  // Payload from the DB snapshot routing persisted, never the raw event.
  // trial_ending never emitted: it spammed every updated event in the window.
  const row = await db.query.OrgSubscription.findFirst({
    columns: {
      stripeSubId: true,
      status: true,
      plan: true,
      periodEnd: true,
      cancelAtEnd: true,
      trialEndsAt: true,
    },
    where: { organizationId },
  });
  // A stale/duplicate event for another subscription must not emit: the
  // payload below describes the tracked row, not that event's object.
  if (!row?.stripeSubId || row.stripeSubId !== object.id) return;
  const action =
    event.type === "customer.subscription.created"
      ? "created"
      : event.type === "customer.subscription.deleted"
        ? "canceled"
        : row.status === "past_due"
          ? "past_due"
          : "updated";
  await emitWebhook({
    tx: db,
    organizationId,
    eventIdSeed: `stripe-event:${event.id}`,
    operation: { object: "subscription", action },
    record: {
      organization_id: organizationId,
      subscription: {
        id: row.stripeSubId,
        status: row.status,
        plan: row.plan,
        current_period_end: row.periodEnd?.toISOString() ?? null,
        cancel_at_period_end: row.cancelAtEnd,
        trial_end: row.trialEndsAt?.toISOString() ?? null,
      },
    },
  });
}

/** Event types routed in `routeStripeEvent`; anything else is logged as unhandled. */
const HANDLED_EVENT_TYPE_LIST = [
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
  "customer.subscription.created",
  "customer.subscription.updated",
  "customer.subscription.deleted",
  "customer.subscription.paused",
  "customer.subscription.resumed",
  "customer.subscription.pending_update_applied",
  "customer.subscription.pending_update_expired",
  "customer.created",
  "customer.updated",
  "entitlements.active_entitlement_summary.updated",
  "invoice.payment_action_required",
  "invoice.paid",
  "invoice.payment_succeeded",
  "invoice.payment_failed",
  "invoice.voided",
  "invoice.marked_uncollectible",
  "subscription_schedule.created",
  "subscription_schedule.updated",
  "subscription_schedule.released",
  "subscription_schedule.canceled",
  "subscription_schedule.completed",
  "price.created",
  "price.updated",
  "product.created",
  "product.updated",
  "setup_intent.succeeded",
  "charge.dispute.created",
  "radar.early_fraud_warning.created",
  "payment_method.attached",
  "invoice.finalization_failed",
  "customer.subscription.trial_will_end",
  "invoice.created",
  "invoice.finalized",
  "invoice.updated",
  "charge.refunded",
  "payment_method.detached",
] as const;

type HandledEventType = (typeof HANDLED_EVENT_TYPE_LIST)[number];

type HandledStripeEvent = Extract<Stripe.Event, { type: HandledEventType }>;

const HANDLED_EVENT_TYPES: ReadonlySet<string> = new Set(
  HANDLED_EVENT_TYPE_LIST,
);

function isHandledStripeEvent(
  event: Stripe.Event,
): event is HandledStripeEvent {
  return HANDLED_EVENT_TYPES.has(event.type);
}

async function routeStripeEvent(event: Stripe.Event): Promise<void> {
  if (!isHandledStripeEvent(event)) {
    console.warn("[webhook] Unhandled event type", {
      eventType: event.type,
      eventId: event.id,
    });
    return;
  }
  switch (event.type) {
    case "checkout.session.completed":
    case "checkout.session.async_payment_succeeded":
      await handleCheckoutCompleted(event.data.object, event.created, event.id);
      break;
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted":
    case "customer.subscription.paused":
    case "customer.subscription.resumed":
    case "customer.subscription.trial_will_end":
      await handleSubscriptionEvent(event.data.object, event.created, event.id);
      break;
    case "customer.subscription.pending_update_applied":
      await handleSubscriptionEvent(event.data.object, event.created, event.id);
      await queueSeatSyncForEvent(event);
      break;
    case "customer.subscription.pending_update_expired":
      await handleSubscriptionEvent(event.data.object, event.created, event.id);
      // Stripe kept the old quantity; re-apply the membership-derived target.
      await queueSeatSyncForEvent(event);
      break;
    case "customer.created":
    case "customer.updated":
    case "payment_method.attached":
    case "payment_method.detached":
      await handleCustomerEvent(event);
      break;
    case "entitlements.active_entitlement_summary.updated":
      await handleEntitlementsUpdated(event.data.object);
      break;
    case "invoice.payment_action_required":
      // Refresh the subscription so the billing page's live recovery CTA
      // appears as soon as Stripe requires 3DS action.
      await syncSubscriptionFromInvoice(
        event.data.object,
        event.created,
        event.id,
      );
      break;
    case "invoice.paid":
    case "invoice.payment_succeeded":
      await syncSubscriptionFromInvoice(
        event.data.object,
        event.created,
        event.id,
      );
      break;
    case "invoice.payment_failed":
      await syncSubscriptionFromInvoice(
        event.data.object,
        event.created,
        event.id,
      );
      waitUntil(
        (async () => {
          const invoice = event.data.object;
          const customerId =
            typeof invoice.customer === "string"
              ? invoice.customer
              : (invoice.customer?.id ?? null);
          const organizationId = customerId
            ? await findOrganizationIdByStripeCustomerId(customerId)
            : null;
          if (!organizationId) return;
          const { emit, notifyPaymentFailed } =
            await import("@/features/notifications/server");
          await emit("invoice:payment-failed", () =>
            notifyPaymentFailed(organizationId, invoice.id),
          );
        })(),
      );
      break;
    case "invoice.voided":
    case "invoice.marked_uncollectible":
      // Nothing persisted to clear without a stored CTA.
      break;
    case "subscription_schedule.created":
    case "subscription_schedule.updated":
    case "subscription_schedule.released":
    case "subscription_schedule.canceled":
    case "subscription_schedule.completed":
      await handleSubscriptionScheduleEvent(
        event.data.object,
        event.created,
        event.id,
      );
      break;
    case "price.created":
    case "price.updated":
    case "product.created":
    case "product.updated":
      console.warn("[webhook] Stripe catalog changed; refresh catalog.json", {
        eventType: event.type,
        eventId: event.id,
      });
      break;
    case "setup_intent.succeeded":
      await handleSetupIntentSucceeded(event.data.object);
      break;
    case "charge.dispute.created":
    case "radar.early_fraud_warning.created":
      await handleRiskEvent(event);
      break;
    case "invoice.finalization_failed":
      await handleInvoiceFinalizationFailed(event.data.object, event.id);
      break;
    case "invoice.created":
    case "invoice.finalized":
    case "invoice.updated":
    case "charge.refunded":
      // Ignored by design: invoice state follows subscription sync; refunds are Dashboard ops calls.
      break;
  }
}

/** TTL lease for in-flight work; `handledAt` is terminal, so a crash retries after CLAIM_TTL_MS. */
async function claimEvent(event: Stripe.Event): Promise<{
  claimed: boolean;
  handled: boolean;
  claimedAt: Date | null;
}> {
  const now = new Date();
  const staleBefore = staleClaimBoundary(now);

  const claimed = await db
    .insert(StripeEvent)
    .values({
      id: event.id,
      type: event.type,
      claimedAt: now,
    })
    // Takeover predicate mirrors ./claim's staleness rule; keep in sync.
    .onConflictDoUpdate({
      target: StripeEvent.id,
      set: { claimedAt: now },
      setWhere: sql`${StripeEvent.handledAt} IS NULL AND (${StripeEvent.claimedAt} IS NULL OR ${StripeEvent.claimedAt} < ${staleBefore})`,
    })
    .returning({ id: StripeEvent.id });

  if (claimed.length > 0)
    return { claimed: true, handled: false, claimedAt: now };

  const row = await db.query.StripeEvent.findFirst({
    columns: { handledAt: true },
    where: { id: event.id },
  });
  return {
    claimed: false,
    handled: claimOutcome(row) === "handled",
    claimedAt: null,
  };
}

async function claimAndDispatch(event: Stripe.Event): Promise<void> {
  const { claimed, handled, claimedAt } = await claimEvent(event);
  if (!claimed) {
    if (handled) return;
    // Another delivery is still applying this event. Tell Stripe to retry
    // rather than acknowledging work that may never finish.
    throw new Error(`Stripe event ${event.id} is already in flight`);
  }
  // Fence every write on our claim stamp: a delivery that outlives the TTL
  // lease must not release or complete a claim another delivery now owns.
  const ownedByMine = and(
    eq(StripeEvent.id, event.id),
    claimedAt ? eq(StripeEvent.claimedAt, claimedAt) : sql`false`,
  );

  try {
    await dispatchStripeEvent(event);
  } catch (error) {
    await db
      .update(StripeEvent)
      .set({ claimedAt: null })
      .where(ownedByMine)
      .catch((releaseError: unknown) => {
        console.error("[webhook] failed to release claim", {
          eventId: event.id,
          error:
            releaseError instanceof Error
              ? releaseError.message
              : String(releaseError),
        });
      });
    throw error;
  }

  const completed = await db
    .update(StripeEvent)
    .set({ handledAt: new Date() })
    .where(and(ownedByMine, sql`${StripeEvent.handledAt} IS NULL`))
    .returning({ id: StripeEvent.id })
    .catch((error: unknown) => {
      console.error("[webhook] failed to mark event handled", {
        eventId: event.id,
        error: error instanceof Error ? error.message : String(error),
      });
      return [] as { id: string }[];
    });
  if (completed.length === 0) {
    // Lost the claim mid-flight: ack only if the winning delivery finished.
    const row = await db.query.StripeEvent.findFirst({
      columns: { handledAt: true },
      where: { id: event.id },
    });
    if (claimOutcome(row) !== "handled") {
      throw new Error(`Stripe event ${event.id} claim lost to redelivery`);
    }
  }
}

export async function processStripeWebhook(
  rawBody: string,
  signature: string | null,
): Promise<{ received: true }> {
  if (!isBillingEnabled()) {
    throw new ApiError({
      code: "bad_request",
      message: "Billing is not enabled",
    });
  }

  // Current first, previous second: rotation overlap without a deploy gap.
  const webhookSecrets = [
    env.STRIPE_WEBHOOK_SECRET,
    env.STRIPE_WEBHOOK_SECRET_PREVIOUS,
  ].filter((secret): secret is string => Boolean(secret?.trim()));

  if (webhookSecrets.length === 0) {
    throw new ApiError({
      code: "internal_server_error",
      message: "STRIPE_WEBHOOK_SECRET is not configured",
    });
  }

  if (!signature) {
    throw new ApiError({
      code: "bad_request",
      message: "Missing stripe-signature header",
    });
  }

  const stripe = getStripeClient();
  let event: Stripe.Event;
  try {
    event = verifyWebhookEvent(stripe, rawBody, signature, webhookSecrets);
  } catch {
    throw new ApiError({
      code: "bad_request",
      message: "Invalid Stripe webhook signature",
    });
  }

  // No endpoint version pin: handlers refetch live objects, so a mismatch
  // is an ops warning, not a webhook outage. Rejecting here turned every
  // SDK bump into days of 400s until the Dashboard caught up.
  if (event.api_version !== STRIPE_API_VERSION) {
    console.warn(
      "[webhook] Stripe event API version mismatch; processing anyway",
      {
        eventType: event.type,
        eventId: event.id,
        eventApiVersion: event.api_version,
        expectedApiVersion: STRIPE_API_VERSION,
      },
    );
  }

  // Reject test/live mismatches explicitly. A valid signature is not enough: a misconfigured
  // endpoint secret could otherwise apply test events to live billing data (or vice versa).
  const expectedLive = catalogStripeMode === "live";
  if (event.livemode !== expectedLive) {
    console.error("[webhook] Stripe livemode mismatch", {
      eventType: event.type,
      eventId: event.id,
      livemode: event.livemode,
      expectedLive,
    });
    throw new ApiError({
      code: "bad_request",
      message: "Stripe event mode does not match the configured Stripe mode",
    });
  }

  console.warn("[webhook] Processing event", {
    eventType: event.type,
    eventId: event.id,
    livemode: event.livemode,
  });

  await claimAndDispatch(event);

  return { received: true };
}
