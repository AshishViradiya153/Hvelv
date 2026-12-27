/* @license Enterprise */

import "server-only";

import { and, db, eq } from "@hvelv/db";
import { BillingEntitlement } from "@hvelv/db/schema";

import {
  planEntitlements,
  type EntitlementKey,
  type Entitlements,
} from "@/features/billing/shared/entitlements.ts";

/** Stripe Entitlements need a card, so trials derive from the plan. */
export async function trialEntitlements(
  organizationId: string,
): Promise<Entitlements | null> {
  const row = await db.query.OrgSubscription.findFirst({
    columns: {
      plan: true,
      status: true,
      trialEndsAt: true,
      privateS3PriceId: true,
    },
    where: { organizationId },
  });
  if (
    !row ||
    row.status !== "trialing" ||
    !row.trialEndsAt ||
    row.trialEndsAt.getTime() <= Date.now()
  ) {
    return null;
  }
  return planEntitlements(row.plan, Boolean(row.privateS3PriceId));
}

/** Raw entitlement value, without org-plan status gating. */
export async function lookupEntitlement(
  organizationId: string,
  key: EntitlementKey,
): Promise<boolean> {
  const trial = await trialEntitlements(organizationId);
  if (trial) return trial[key];
  const row = await db
    .select({ value: BillingEntitlement.value })
    .from(BillingEntitlement)
    .where(
      and(
        eq(BillingEntitlement.organizationId, organizationId),
        eq(BillingEntitlement.key, key),
      ),
    )
    .limit(1);
  return row[0]?.value === true;
}
