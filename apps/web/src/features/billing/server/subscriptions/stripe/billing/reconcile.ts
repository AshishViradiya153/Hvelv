/* @license Enterprise */

import "server-only";

import { and, db, eq, isNotNull } from "@hvelv/db";
import { OrgSubscription } from "@hvelv/db/schema";
import { isStripeResourceMissing, refId } from "@hvelv/stripe";

import {
  privateS3GraceEndsAtFrom,
  trySyncEntitlements,
} from "@/features/billing/server/license";
import { invalidateOrgPlanKey } from "@/features/billing/server/plans/planCache";
import {
  clearStripeCustomerRefs,
  probeStripeCustomer,
} from "@/features/billing/server/subscriptions/stripe/customers/ensureCustomer";
import { persistPaymentMethod } from "@/features/billing/server/subscriptions/stripe/customers/persistPaymentMethod";
import { resolveHasCardResult } from "@/features/billing/server/subscriptions/stripe/customers/resolveHasCard";
import { retentionEndsAtFrom } from "@/features/billing/server/subscriptions/trial/constants";
import { mapWithConcurrency } from "@/lib/async/mapWithConcurrency";

import { getStripeClient } from "./client";
import { cancelDuplicateLiveSubscriptions } from "./duplicateSubGuard";
import { lockBillingSync } from "./locks";
import { syncFromStripe } from "./syncSubscription";

export type ReconcileResult = {
  checked: number;
  synced: number;
  missing: number;
  failed: number;
};

async function reconcileOne(
  organizationId: string,
  stripeSubId: string,
  stripe: ReturnType<typeof getStripeClient>,
): Promise<"synced" | "missing" | "failed"> {
  try {
    // Stamp BEFORE the retrieve: stamp-at-apply lets a snapshot captured
    // at t0 overwrite a webhook projection applied at t1 (t0 < t1 < t2).
    const stamp = new Date();
    const sub = await stripe.subscriptions.retrieve(stripeSubId, {
      expand: ["schedule"],
    });
    await syncFromStripe(sub, {
      organizationId,
      eventCreatedAt: stamp,
    });
    // Untracked duplicates (e.g. a crash between checkout sync and its
    // duplicate guard) are canceled here; the tracked subscription wins.
    const customerId = refId(sub.customer);
    if (customerId) {
      try {
        await cancelDuplicateLiveSubscriptions({
          organizationId,
          stripeCustomerId: customerId,
          keepSubId: stripeSubId,
        });
      } catch (error) {
        console.warn("[billing-reconcile] duplicate guard failed", {
          organizationId,
          error,
        });
      }
    }
    return "synced";
  } catch (error) {
    if (isStripeResourceMissing(error)) {
      // Stripe deleted the subscription; do not leave a live local projection.
      const ended = await db.transaction(async (tx) => {
        await lockBillingSync(tx, organizationId);
        const current = await tx.query.OrgSubscription.findFirst({
          columns: {
            status: true,
            trialEndsAt: true,
            stripeCustomerId: true,
            suspendedAt: true,
            retentionEndsAt: true,
            privateS3PriceId: true,
            privateS3CancelAt: true,
            privateS3GraceEndsAt: true,
            privateS3DisconnectedAt: true,
          },
          where: { organizationId },
        });
        const wasLive =
          current?.status === "active" ||
          current?.status === "trialing" ||
          current?.status === "past_due" ||
          current?.status === "unpaid";
        const now = new Date();
        // Guarded on the reconciled id: a checkout that completed while we
        // waited for the lock must not be overwritten as canceled.
        const applied = await tx
          .update(OrgSubscription)
          .set({
            status: "canceled",
            cancelAtEnd: false,
            phases: [],
            canceledAt: now,
            privateS3ItemId: null,
            privateS3CancelAt:
              current?.privateS3CancelAt ??
              (current?.privateS3PriceId ? now : null),
            privateS3GraceEndsAt: current?.privateS3DisconnectedAt
              ? null
              : (current?.privateS3GraceEndsAt ??
                (current?.privateS3PriceId
                  ? privateS3GraceEndsAtFrom(now)
                  : null)),
            suspendedAt: current?.suspendedAt ?? now,
            // Stripe no longer has this subscription: forget it or every run
            // re-fetches a 404 forever. Guarded by the where clause below, so
            // a checkout that completed while we waited for the lock wins.
            stripeSubId: null,
            // Stamp retention once. Re-stamping on every run pushed the
            // warning/purge window forward forever, so it never ran.
            ...(current?.trialEndsAt && !current.retentionEndsAt
              ? { retentionEndsAt: retentionEndsAtFrom(now) }
              : {}),
            updatedAt: now,
          })
          .where(
            and(
              eq(OrgSubscription.organizationId, organizationId),
              eq(OrgSubscription.stripeSubId, stripeSubId),
            ),
          )
          .returning({ id: OrgSubscription.id });
        return {
          applied: applied.length > 0,
          wasLive,
          stripeCustomerId: current?.stripeCustomerId ?? null,
        };
      });
      if (!ended.applied) return "missing";
      await invalidateOrgPlanKey(organizationId);
      let customerId = ended.stripeCustomerId;
      // A deleted customer would make entitlements/card reads fail forever;
      // clear it so checkout can mint a fresh one.
      if (
        customerId &&
        (await probeStripeCustomer(stripe, customerId)) === "gone"
      ) {
        await clearStripeCustomerRefs({
          organizationId,
          stripeCustomerId: customerId,
        });
        customerId = null;
      }
      if (customerId) {
        await trySyncEntitlements(stripe, {
          organizationId,
          stripeCustomerId: customerId,
        });
      }
      if (ended.wasLive) {
        const anchor = `subscription:reconcile-ended:${organizationId}:${stripeSubId}`;
        const { emitBillingChanges } =
          await import("@/features/billing/server/mail/queue");
        await emitBillingChanges(organizationId, ["ended"], { anchor });
      }
      return "missing";
    }
    console.error("[billing-reconcile] sync failed", {
      organizationId,
      subscriptionId: stripeSubId,
      error,
    });
    return "failed";
  }
}

/** Re-reads Stripe as the source of truth for orgs whose webhook may have been lost. */
export async function reconcileBillingSubscriptions(
  limit = 500,
): Promise<ReconcileResult> {
  const stripe = getStripeClient();
  const result: ReconcileResult = {
    checked: 0,
    synced: 0,
    missing: 0,
    failed: 0,
  };

  // Stable ordering + cursor-style offsets: every org is visited each run.
  // Direction rotates daily so a run killed at maxDuration cannot starve
  // the tail orgs forever (mirrors seatCapacitySweep).
  const descending = new Date().getUTCDate() % 2 === 0;
  let offset = 0;
  for (;;) {
    const rows = await db.query.OrgSubscription.findMany({
      columns: { organizationId: true, stripeSubId: true },
      where: { RAW: (t) => isNotNull(t.stripeSubId) },
      orderBy: (t, { asc, desc }) => [
        descending ? desc(t.organizationId) : asc(t.organizationId),
      ],
      limit,
      offset,
    });
    if (rows.length === 0) break;
    // Bounded concurrency: sequential per-org Stripe calls made the hourly
    // sweep die mid-run past ~1k orgs, and tail orgs — the ones whose
    // webhooks were lost — never reconciled.
    const outcomes = await mapWithConcurrency(rows, 8, async (row) => {
      if (!row.stripeSubId) return null;
      return reconcileOne(row.organizationId, row.stripeSubId, stripe);
    });
    for (const outcome of outcomes) {
      if (!outcome) continue;
      result.checked += 1;
      result[outcome] += 1;
    }
    offset += rows.length;
    if (rows.length < limit) break;
  }
  return result;
}

/** Re-reads projections whose webhooks can be missed: card presence and entitlements. */
async function refreshBillingCustomer(
  organizationId: string,
  stripe: ReturnType<typeof getStripeClient>,
): Promise<void> {
  const row = await db.query.OrgSubscription.findFirst({
    columns: { stripeCustomerId: true, stripeSubId: true },
    where: { organizationId },
  });
  if (!row?.stripeCustomerId) return;
  const lookup = await resolveHasCardResult({
    stripeCustomerId: row.stripeCustomerId,
    stripeSubId: row.stripeSubId,
  });
  if (lookup.ok && lookup.value !== null) {
    await persistPaymentMethod({
      organizationId,
      stripeCustomerId: row.stripeCustomerId,
      hasPaymentMethod: lookup.value,
    });
  }
  await trySyncEntitlements(stripe, {
    organizationId,
    stripeCustomerId: row.stripeCustomerId,
  });
}

/** Admin-triggered, org-scoped catch-up after a missed webhook. */
export async function reconcileOrganization(
  organizationId: string,
): Promise<boolean> {
  const row = await db.query.OrgSubscription.findFirst({
    columns: { stripeSubId: true },
    where: { organizationId },
  });
  if (!row?.stripeSubId) return false;
  const stripe = getStripeClient();
  const outcome = await reconcileOne(organizationId, row.stripeSubId, stripe);
  if (outcome === "synced") {
    await refreshBillingCustomer(organizationId, stripe);
  }
  return outcome === "synced";
}
