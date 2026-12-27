/* @license Enterprise */

import "server-only";

import { logger } from "@trigger.dev/sdk/v3";

import {
  and,
  db,
  eq,
  gt,
  isNotNull,
  isNull,
  lte,
  ne,
  or,
  sql,
} from "@hvelv/db";
import type { SubStatus } from "@hvelv/db/enums";
import { OrgSubscription } from "@hvelv/db/schema";

import { isBillingEnabled } from "@/features/billing/server/billingEnabled";
import { invalidateOrgPlanKey } from "@/features/billing/server/plans/planCache";

/** A card must be unconfirmable this many times before access is denied. */
const LOCAL_DENY_AFTER_N = 3;

type EndedTrialCheck = {
  status: SubStatus;
  trialEndsAt: Date | null;
  cancelAtEnd: boolean;
};

function isEndedTrialNeedingCard(
  sub: EndedTrialCheck | null | undefined,
  now: Date,
): boolean {
  if (!sub || sub.status !== "trialing" || !sub.trialEndsAt) return false;
  if (sub.cancelAtEnd) return false;
  return sub.trialEndsAt.getTime() <= now.getTime();
}

/** Pure predicate used by the trial sync-failure writer. */
function shouldLocalDeny(
  syncFailures: number,
  sub: EndedTrialCheck | null | undefined,
  now = new Date(),
): boolean {
  return (
    syncFailures >= LOCAL_DENY_AFTER_N && isEndedTrialNeedingCard(sub, now)
  );
}

const stillEndedTrial = (now: Date) =>
  and(
    eq(OrgSubscription.status, "trialing"),
    isNotNull(OrgSubscription.trialEndsAt),
    lte(OrgSubscription.trialEndsAt, now),
    eq(OrgSubscription.cancelAtEnd, false),
  );

/** Clear only on recovery or a confirmed card; unrelated webhooks must not mask failures. */
export async function recordTrialSyncSuccess(
  organizationId: string,
  now = new Date(),
  opts: { hasCard?: boolean } = {},
): Promise<void> {
  if (!isBillingEnabled()) return;

  const resolved = [
    ne(OrgSubscription.status, "trialing"),
    gt(OrgSubscription.trialEndsAt, now),
  ];
  if (opts.hasCard) resolved.push(eq(OrgSubscription.status, "trialing"));

  const [cleared] = await db
    .update(OrgSubscription)
    .set({
      syncFailures: 0,
      accessDeniedAt: null,
    })
    .where(
      and(eq(OrgSubscription.organizationId, organizationId), or(...resolved)),
    )
    .returning({ id: OrgSubscription.id });
  if (cleared) await invalidateOrgPlanKey(organizationId);
}

async function recordFailure(
  organizationId: string,
  reason: string,
  now: Date,
): Promise<void> {
  const [updated] = await db
    .update(OrgSubscription)
    .set({ syncFailures: sql`${OrgSubscription.syncFailures} + 1` })
    .where(
      and(
        eq(OrgSubscription.organizationId, organizationId),
        stillEndedTrial(now),
      ),
    )
    .returning({
      syncFailures: OrgSubscription.syncFailures,
      status: OrgSubscription.status,
      trialEndsAt: OrgSubscription.trialEndsAt,
      cancelAtEnd: OrgSubscription.cancelAtEnd,
    });
  if (!updated || !shouldLocalDeny(updated.syncFailures, updated, now)) return;

  // Conditional set: only the first crosser alerts. The predicates repeat the
  // ended-trial check so a concurrent recovery cannot be denied by a stale read.
  const [denied] = await db
    .update(OrgSubscription)
    .set({ accessDeniedAt: now })
    .where(
      and(
        eq(OrgSubscription.organizationId, organizationId),
        isNull(OrgSubscription.accessDeniedAt),
        stillEndedTrial(now),
      ),
    )
    .returning({ accessDeniedAt: OrgSubscription.accessDeniedAt });
  const deniedAt = denied?.accessDeniedAt;
  if (!deniedAt) return;
  await invalidateOrgPlanKey(organizationId);

  const context = {
    organizationId,
    syncFailures: updated.syncFailures,
    reason,
    trialEndsAt: updated.trialEndsAt?.toISOString() ?? null,
  };
  logger.warn("Trial sync failures engaged a local access deny", context);

  const { emit } = await import("@/features/notifications/server");
  const { notifyTrialAccessDenied } =
    await import("@/features/notifications/server");
  await emit("trial:local-deny", () =>
    notifyTrialAccessDenied(organizationId, updated.syncFailures, deniedAt),
  );
}

/** Never throws: a health-update failure must not change the caller's result. */
export async function recordTrialSyncFailure(
  organizationId: string,
  reason: string,
  now = new Date(),
): Promise<void> {
  if (!isBillingEnabled()) return;
  try {
    await recordFailure(organizationId, reason, now);
  } catch (error) {
    logger.error("Trial sync health update failed", {
      organizationId,
      reason,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}
