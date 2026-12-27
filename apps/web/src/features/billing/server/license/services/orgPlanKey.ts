/* @license Enterprise */

import "server-only";

import { db } from "@hvelv/db";
import type { PlanKey } from "@hvelv/stripe/catalog";

import { isBillingEnabled } from "@/features/billing/server/billingEnabled";
import {
  getCachedPlanKey,
  peekPlanCacheVersion,
  setCachedPlanKey,
} from "@/features/billing/server/plans/planCache";
import { resolveHasCardResult } from "@/features/billing/server/subscriptions/stripe/customers/resolveHasCard";
import { trialEndedNeedsCard } from "@/features/billing/shared/access.ts";
import { singleflight } from "@/lib/utils/async/singleflight";

import { resolveOrgPlanKey } from "./orgPlanDecision";

export function getOrgPlanKey(organizationId: string): Promise<PlanKey | null> {
  return singleflight(`plan:${organizationId}`, () =>
    loadOrgPlanKey(organizationId),
  );
}

async function loadOrgPlanKey(organizationId: string): Promise<PlanKey | null> {
  if (!isBillingEnabled()) return null;
  const cached = await getCachedPlanKey(organizationId);
  if (cached !== undefined) return cached;

  const versionHint = await peekPlanCacheVersion(organizationId);

  const sub = await db.query.OrgSubscription.findFirst({
    columns: {
      plan: true,
      status: true,
      accessDeniedAt: true,
      suspendedAt: true,
      trialEndsAt: true,
      cancelAtEnd: true,
      stripeSubId: true,
      stripeCustomerId: true,
    },
    where: { organizationId },
  });
  // Shared with the client gate: an ended trial keeps a trial-derived status
  // until a card or payment settles it; fail closed without a card.
  let endedTrial = trialEndedNeedsCard(sub);
  if (endedTrial && sub && !sub.cancelAtEnd) {
    const lookup = await resolveHasCardResult({
      stripeCustomerId: sub.stripeCustomerId,
      stripeSubId: sub.stripeSubId,
    });
    if (lookup.ok && lookup.value === true) endedTrial = false;
    // Lookup failure / no card: keep the fail-closed deny.
  }
  const planKey = resolveOrgPlanKey(sub, endedTrial);
  await setCachedPlanKey(organizationId, planKey, versionHint);
  return planKey;
}
