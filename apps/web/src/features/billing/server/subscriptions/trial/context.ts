/* @license Enterprise */

import "server-only";

import { db } from "@hvelv/db";
import type { PlanKey } from "@hvelv/stripe";

import { orgBillingUrl, orgUrl } from "@/features/billing/server/orgUrls";
import { resolveRetentionEndsAt } from "@/features/billing/server/subscriptions/trial/constants";
import type { SubStatus } from "@/features/billing/server/types";
import { getOrganizationIdentity } from "@/lib/api/organizationLookup";

export type TrialCtx = {
  organizationId: string;
  orgName: string;
  url: string;
  billingUrl: string;
  to: { email: string; userId: string; name: string | null };
  /** billing:manage holders (owner fallback); deliver loops these. */
  recipients: Array<{ email: string; userId: string; name: string | null }>;
  planKey: PlanKey;
  days: number;
  endsAt: Date;
  retentionEndsAt: Date | null;
  status: SubStatus;
};

function trialDaysForCopy(_planKey: PlanKey, endsAt: Date): number {
  // Remaining days are the only copy value needed; derive from Stripe's end.
  return Math.max(1, Math.ceil((endsAt.getTime() - Date.now()) / 86_400_000));
}

export async function loadTrialCtx(
  organizationId: string,
): Promise<TrialCtx | null> {
  const [org, sub] = await Promise.all([
    getOrganizationIdentity(organizationId),
    db.query.OrgSubscription.findFirst({
      columns: {
        plan: true,
        trialEndsAt: true,
        status: true,
        retentionEndsAt: true,
        canceledAt: true,
      },
      where: { organizationId },
    }),
  ]);

  if (!org || !sub?.trialEndsAt || !sub.plan) {
    return null;
  }

  const planKey = sub.plan;
  const retentionEndsAt = resolveRetentionEndsAt(sub);

  // Audience mirrors transition mail: billing:manage holders.
  const { resolveAdminIds } = await import("@/features/notifications/server");
  const holderIds = await resolveAdminIds(db, organizationId);
  const holderUsers =
    holderIds.length > 0
      ? await db.query.User.findMany({
          columns: { id: true, email: true, name: true },
          where: { id: { in: holderIds } },
        })
      : [];
  const recipients = holderUsers
    .map((user) => ({
      email: user.email.trim(),
      userId: user.id,
      name: user.name.trim() || null,
    }))
    .filter((r) => r.email);
  const [firstRecipient] = recipients;
  if (!firstRecipient) return null;

  return {
    organizationId,
    orgName: org.name,
    url: orgUrl(org),
    billingUrl: orgBillingUrl(org),
    to: firstRecipient,
    recipients,
    planKey,
    days: trialDaysForCopy(planKey, sub.trialEndsAt),
    endsAt: sub.trialEndsAt,
    retentionEndsAt,
    status: sub.status,
  };
}
