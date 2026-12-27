import "server-only";

import { db } from "@hvelv/db";
import { PlanInterval as PlanIntervalEnum } from "@hvelv/db/schema";
import type { PlanKey } from "@hvelv/stripe/catalog";

import { orgBillingUrl } from "@/features/billing/server/orgUrls";
import { getOrganizationIdentity } from "@/lib/api/organizationLookup";

export type PlanInterval = (typeof PlanIntervalEnum.enumValues)[number];

export type MailCtx = {
  organizationId: string;
  orgName: string;
  billingUrl: string;
  recipients: Array<{ email: string; userId: string }>;
  planKey: PlanKey;
  interval: PlanInterval;
  periodEnd: Date | null;
};

export async function loadMailCtx(
  organizationId: string,
): Promise<MailCtx | null> {
  const [org, sub, owner] = await Promise.all([
    getOrganizationIdentity(organizationId),
    db.query.OrgSubscription.findFirst({
      columns: {
        plan: true,
        interval: true,
        periodEnd: true,
      },
      where: { organizationId },
    }),
    db.query.Member.findFirst({
      columns: { userId: true },
      where: { organizationId, role: "owner" },
      // One transactional mail per org; pick the earliest owner deterministically.
      orderBy: (t, { asc }) => [asc(t.createdAt)],
      with: {
        User: {
          columns: { email: true },
        },
      },
    }),
  ]);

  if (!org || !sub?.plan) return null;

  // Audience: billing:manage holders, earliest-owner fallback.
  const { resolveAdminIds } = await import("@/features/notifications/server");
  const holderIds = await resolveAdminIds(db, organizationId);
  const holderUsers =
    holderIds.length > 0
      ? await db.query.User.findMany({
          columns: { id: true, email: true },
          where: { id: { in: holderIds } },
        })
      : [];
  const recipients = holderUsers
    .map((user) => ({ email: user.email.trim(), userId: user.id }))
    .filter((r) => r.email);
  if (recipients.length === 0) {
    const email = owner?.User.email.trim();
    if (!email || !owner?.userId) return null;
    recipients.push({ email, userId: owner.userId });
  }

  return {
    organizationId,
    orgName: org.name.trim() || org.slug || organizationId,
    billingUrl: orgBillingUrl(org),
    recipients,
    planKey: sub.plan,
    interval: sub.interval,
    periodEnd: sub.periodEnd,
  };
}
