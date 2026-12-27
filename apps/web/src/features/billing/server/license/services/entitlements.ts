/* @license Enterprise */

import "server-only";

import { db, eq } from "@hvelv/db";
import { BillingEntitlement } from "@hvelv/db/schema";

import { isBillingEnabled } from "@/features/billing/server/billingEnabled";
import {
  emptyEntitlements,
  isEntitlementKey,
  type EntitlementKey,
  type Entitlements,
} from "@/features/billing/shared/entitlements.ts";

import { lookupEntitlement, trialEntitlements } from "./entitlementLookup";
import { getOrgPlanKey } from "./orgPlanKey";
import { getPrivateS3Access } from "./privateS3Access";

async function loadEntitlements(organizationId: string): Promise<Entitlements> {
  // Match getOrgPlanKey so denied orgs never see unlocked client gates.
  if ((await getOrgPlanKey(organizationId)) === null) {
    return emptyEntitlements(false);
  }
  const trial = await trialEntitlements(organizationId);
  if (trial) {
    trial.privateS3 = (await getPrivateS3Access(organizationId)).canWrite;
    return trial;
  }

  const rows = await db
    .select({
      key: BillingEntitlement.key,
      value: BillingEntitlement.value,
    })
    .from(BillingEntitlement)
    .where(eq(BillingEntitlement.organizationId, organizationId));
  const values = emptyEntitlements(false);
  for (const row of rows) {
    if (isEntitlementKey(row.key)) values[row.key] = row.value;
  }
  // Disconnect and cancellation outrank stale Stripe rows for the add-on.
  values.privateS3 = (await getPrivateS3Access(organizationId)).canWrite;
  return values;
}

export async function getEntitlements(
  organizationId: string,
): Promise<Entitlements> {
  if (!isBillingEnabled()) return emptyEntitlements(false);
  return loadEntitlements(organizationId);
}

export async function hasEntitlement(
  organizationId: string,
  key: EntitlementKey,
): Promise<boolean> {
  if (!isBillingEnabled()) return false;
  if ((await getOrgPlanKey(organizationId)) === null) return false;
  return lookupEntitlement(organizationId, key);
}
