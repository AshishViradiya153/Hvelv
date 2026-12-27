/* @license Enterprise */

import "server-only";

import { db, inArray } from "@hvelv/db";
import { OrgSubscription } from "@hvelv/db/schema";

import {
  countOtherTrialingOrgs,
  isTrialLimitExemptEmail,
  hasReachedTrialLimit as limitReachedForCount,
} from "@/features/billing/shared/subscriptions/trialLimitRules";
import { env } from "@/lib/env";

/** Concurrent-trial check via any membership; callers hold the trial lock. At the limit the trial is
 * stripped (paid checkout) instead of blocking. */
export async function countUserOtherTrials(
  userId: string,
  userEmail: string | null | undefined,
  organizationId: string,
): Promise<number> {
  const exemptDomains = (env.BILLING_TRIAL_LIMIT_EXEMPT_EMAIL_DOMAINS ?? "")
    .split(",")
    .map((domain) => domain.trim())
    .filter(Boolean);
  if (isTrialLimitExemptEmail(userEmail, exemptDomains)) return 0;

  const memberships = await db.query.Member.findMany({
    columns: { organizationId: true },
    where: { userId },
  });
  const orgIds = [
    ...new Set(
      memberships
        .map((m) => m.organizationId)
        .filter((id) => id !== organizationId),
    ),
  ];
  if (orgIds.length === 0) return 0;

  const subs = await db
    .select({
      organizationId: OrgSubscription.organizationId,
      status: OrgSubscription.status,
    })
    .from(OrgSubscription)
    .where(inArray(OrgSubscription.organizationId, orgIds));

  return countOtherTrialingOrgs(subs, organizationId);
}

export async function hasReachedTrialLimit(
  userId: string,
  userEmail: string | null | undefined,
  organizationId: string,
): Promise<boolean> {
  return limitReachedForCount(
    await countUserOtherTrials(userId, userEmail, organizationId),
  );
}
