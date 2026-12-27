/* @license Enterprise */

import "server-only";

import type Stripe from "stripe";

import { db, sql } from "@hvelv/db";
import { BillingEntitlement } from "@hvelv/db/schema";

import { getStripeClient } from "@/features/billing/server/subscriptions/stripe/billing/client";
import { withEntitlementLock } from "@/features/billing/server/subscriptions/stripe/billing/locks";
import {
  toEntitlementRows,
  type EntitlementKey,
} from "@/features/billing/shared/entitlements.ts";
import { mapWithConcurrency } from "@/lib/async/mapWithConcurrency";

/** Projects lookup keys onto stored rows; unchanged rows stay untouched. */
export async function writeEntitlements(input: {
  organizationId: string;
  stripeCustomerId: string;
  activeLookupKeys: readonly string[];
}): Promise<Array<{ key: EntitlementKey; value: boolean }>> {
  const desired = toEntitlementRows(input.activeLookupKeys);
  return withEntitlementLock(input.organizationId, async (tx) => {
    await tx
      .insert(BillingEntitlement)
      .values(
        desired.map((entitlement) => ({
          organizationId: input.organizationId,
          key: entitlement.key,
          stripeCustomerId: input.stripeCustomerId,
          value: entitlement.value,
        })),
      )
      .onConflictDoUpdate({
        target: [BillingEntitlement.organizationId, BillingEntitlement.key],
        set: {
          stripeCustomerId: sql`excluded."stripeCustomerId"`,
          value: sql`excluded."value"`,
          updatedAt: new Date(),
        },
        // Skip no-op writes: value and owning customer are the only changes.
        setWhere: sql`${BillingEntitlement.value} IS DISTINCT FROM excluded."value"
          OR ${BillingEntitlement.stripeCustomerId} IS DISTINCT FROM excluded."stripeCustomerId"`,
      });
    return desired;
  });
}

/** Reconcile stored lookup-key rows from Stripe's active entitlements summary. */
export async function syncEntitlements(
  stripe: Stripe,
  input: { organizationId: string; stripeCustomerId: string },
): Promise<void> {
  const activeLookupKeys: string[] = [];
  for await (const entitlement of stripe.entitlements.activeEntitlements.list({
    customer: input.stripeCustomerId,
    limit: 100,
  })) {
    activeLookupKeys.push(entitlement.lookup_key);
  }
  await writeEntitlements({
    organizationId: input.organizationId,
    stripeCustomerId: input.stripeCustomerId,
    activeLookupKeys,
  });
}

/** Best-effort sync for app flows; webhook/reconcile retries remain authoritative. */
export async function trySyncEntitlements(
  stripe: Stripe,
  input: { organizationId: string; stripeCustomerId: string },
): Promise<void> {
  try {
    await syncEntitlements(stripe, input);
  } catch (error) {
    console.warn("[billing] failed to sync entitlements from Stripe", {
      organizationId: input.organizationId,
      stripeCustomerId: input.stripeCustomerId,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}

export type EntitlementSyncResult = {
  checked: number;
  synced: number;
  failed: number;
};

/** Re-reads Stripe entitlements for every customer (missed webhooks, renewals). */
export async function reconcileEntitlements(
  limit = 500,
): Promise<EntitlementSyncResult> {
  const stripe = getStripeClient();
  const result: EntitlementSyncResult = {
    checked: 0,
    synced: 0,
    failed: 0,
  };
  // Rotate direction daily so a run killed at maxDuration cannot starve tail orgs.
  const descending = new Date().getUTCDate() % 2 === 0;
  let offset = 0;
  for (;;) {
    const rows = await db.query.BillingCustomer.findMany({
      columns: { organizationId: true, stripeCustomerId: true },
      orderBy: (t, { asc, desc }) => [
        descending ? desc(t.organizationId) : asc(t.organizationId),
      ],
      limit,
      offset,
    });
    if (rows.length === 0) break;
    const outcomes = await mapWithConcurrency(rows, 8, async (row) => {
      try {
        await syncEntitlements(stripe, row);
        return "synced" as const;
      } catch (error) {
        console.error("[billing-entitlements] sync failed", {
          organizationId: row.organizationId,
          error: error instanceof Error ? error.message : String(error),
        });
        return "failed" as const;
      }
    });
    for (const outcome of outcomes) {
      result.checked += 1;
      result[outcome] += 1;
    }
    offset += rows.length;
    if (rows.length < limit) break;
  }
  return result;
}
