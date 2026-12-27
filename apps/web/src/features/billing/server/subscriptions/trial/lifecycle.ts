/* @license Enterprise */

import "server-only";

import { logger, tasks } from "@trigger.dev/sdk/v3";
import { addDays, addHours } from "date-fns";

import {
  db,
  eq,
  gt,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  lte,
  ne,
} from "@hvelv/db";
import { Member, OrgSubscription } from "@hvelv/db/schema";
import { listLiveSubscriptions } from "@hvelv/stripe";

import { isBillingEnabled } from "@/features/billing/server/billingEnabled";
import { getStripeClient } from "@/features/billing/server/subscriptions/stripe/billing/client";
import {
  resolveRetentionEndsAt,
  TRIAL_REMINDER_MAX_HOURS,
  TRIAL_RETENTION_DAYS,
} from "@/features/billing/server/subscriptions/trial/constants";
import {
  loadTrialCtx,
  type TrialCtx,
} from "@/features/billing/server/subscriptions/trial/context";
import { expireTrialNow } from "@/features/billing/server/subscriptions/trial/expireTrial";
import {
  mailRetentionDeleted,
  mailRetentionWarning,
} from "@/features/billing/server/subscriptions/trial/mail";
import { recordTrialSyncFailure } from "@/features/billing/server/subscriptions/trial/syncHealth";
import type { SubStatus } from "@/features/billing/server/types";
import { mapWithConcurrency } from "@/lib/async/mapWithConcurrency";
import { andAll, orAll } from "@/lib/db/sqlPredicates";
import { detachOrg } from "@/lib/deletion/detachOrg";
import type { deleteOrganization } from "@/lib/trigger/deleteOrganization.task";
import type { deleteUser } from "@/lib/trigger/deleteUser.task";

type MailStatus = "sent" | "skipped" | "failed";

/** Ended-trial statuses that retain the trial purge marker. */
const ENDED_TRIAL_STATUSES = [
  "canceled",
  "unpaid",
  "incomplete_expired",
  "paused",
] as const;

function lateCutoffs(now: Date) {
  return {
    lateFloor: addDays(now, -30),
    lateCanceledFloor: addDays(now, -TRIAL_RETENTION_DAYS - 30),
  };
}

/** Claim the one-shot retention-warning flag first so concurrent cron ticks do not double-send. */
async function claimAndSendMail(params: {
  organizationId: string;
  status: SubStatus;
  now: Date;
  logLabel: string;
  send: (ctx: TrialCtx) => Promise<boolean>;
}): Promise<MailStatus> {
  const { organizationId, status, now, logLabel, send } = params;

  const claimed = await db
    .update(OrgSubscription)
    .set({ retentionWarningMailAt: now, updatedAt: now })
    .where(
      andAll(
        eq(OrgSubscription.organizationId, organizationId),
        eq(OrgSubscription.status, status),
        isNull(OrgSubscription.retentionWarningMailAt),
      ),
    )
    .returning({ id: OrgSubscription.id });

  if (claimed.length === 0) return "skipped";

  const release = () =>
    db
      .update(OrgSubscription)
      .set({
        retentionWarningMailAt: null,
        updatedAt: new Date(),
      })
      .where(eq(OrgSubscription.organizationId, organizationId));

  try {
    const ctx = await loadTrialCtx(organizationId);
    if (!ctx || ctx.status !== status) {
      await release();
      return "skipped";
    }
    const sent = await send(ctx);
    if (!sent) {
      await release();
      return "skipped";
    }
    return "sent";
  } catch (error) {
    logger.error(`[trialLifecycle] ${logLabel} failed`, {
      organizationId,
      error: error instanceof Error ? error.message : String(error),
    });
    await release();
    return "failed";
  }
}

function tally(results: MailStatus[]): {
  sent: number;
  skipped: number;
  failed: number;
} {
  let sent = 0;
  let skipped = 0;
  let failed = 0;
  for (const r of results) {
    if (r === "sent") sent++;
    else if (r === "failed") failed++;
    else skipped++;
  }
  return { sent, skipped, failed };
}

export async function expireOverdueTrials(now = new Date()): Promise<{
  expired: number;
  converted: number;
  skipped: number;
}> {
  let expired = 0;
  let converted = 0;
  let skipped = 0;

  // Page until drained (bounded): processed rows leave the predicate, so
  // re-querying the first page advances; zero progress means only
  // still-running trials remain and further pages would repeat them.
  for (let page = 0; page < 20; page++) {
    const overdue = await db.query.OrgSubscription.findMany({
      columns: { organizationId: true },
      where: { status: "trialing", trialEndsAt: { lte: now } },
      limit: 50,
    });
    if (overdue.length === 0) break;

    const results = await mapWithConcurrency(overdue, 5, async (row) => {
      try {
        const result = await expireTrialNow(row.organizationId);
        if (result.action === "expired") return "expired" as const;
        if (result.action === "converted") return "converted" as const;
        return "skipped" as const;
      } catch (error) {
        logger.error("[trialLifecycle] expire failed", {
          organizationId: row.organizationId,
          error: error instanceof Error ? error.message : String(error),
        });
        await recordTrialSyncFailure(
          row.organizationId,
          "expire_overdue_threw",
        );
        return "skipped" as const;
      }
    });

    let progressed = 0;
    for (const result of results) {
      if (result === "expired") {
        expired++;
        progressed++;
      } else if (result === "converted") {
        converted++;
        progressed++;
      } else skipped++;
    }
    if (overdue.length < 50 || progressed === 0) break;
  }

  return { expired, converted, skipped };
}

export async function sendRetentionWarnings(now = new Date()): Promise<{
  sent: number;
  skipped: number;
  failed: number;
}> {
  const windowEnd = addHours(now, TRIAL_REMINDER_MAX_HOURS);
  const canceledAtLower = addDays(now, -TRIAL_RETENTION_DAYS);
  const canceledAtUpper = addDays(windowEnd, -TRIAL_RETENTION_DAYS);
  // Late window with a floor avoids permanent warning retries.
  const { lateFloor, lateCanceledFloor } = lateCutoffs(now);

  let sent = 0;
  let skippedTotal = 0;
  let failedTotal = 0;
  // Page until drained (bounded): sent warnings stamp the row out of the
  // predicate; zero sends means only unresolvable rows remain.
  for (let page = 0; page < 20; page++) {
    const candidates = await db.query.OrgSubscription.findMany({
      columns: {
        organizationId: true,
        status: true,
        retentionEndsAt: true,
        canceledAt: true,
        trialEndsAt: true,
      },
      where: {
        RAW: (t) =>
          andAll(
            inArray(t.status, ENDED_TRIAL_STATUSES),
            isNotNull(t.trialEndsAt),
            isNull(t.retentionWarningMailAt),
            orAll(
              andAll(
                gt(t.retentionEndsAt, now),
                lte(t.retentionEndsAt, windowEnd),
              ),
              andAll(
                lte(t.retentionEndsAt, now),
                gte(t.retentionEndsAt, lateFloor),
              ),
              andAll(
                isNull(t.retentionEndsAt),
                gt(t.canceledAt, canceledAtLower),
                lte(t.canceledAt, canceledAtUpper),
              ),
              andAll(
                isNull(t.retentionEndsAt),
                lte(t.canceledAt, canceledAtLower),
                gte(t.canceledAt, lateCanceledFloor),
              ),
              // Unstamped ended trials (unpaid/paused/...): anchor on trial end.
              andAll(
                isNull(t.retentionEndsAt),
                isNull(t.canceledAt),
                gt(t.trialEndsAt, addDays(lateFloor, -TRIAL_RETENTION_DAYS)),
                lte(t.trialEndsAt, canceledAtLower),
              ),
            ),
          ),
      },
      limit: 100,
    });
    if (candidates.length === 0) break;

    const results = await mapWithConcurrency(candidates, 5, async (sub) => {
      const resolved = resolveRetentionEndsAt(sub);
      if (!resolved) return "skipped" as const;
      // A late warning must not promise a past deletion date.
      const deleteAt = resolved > now ? resolved : now;

      return claimAndSendMail({
        organizationId: sub.organizationId,
        status: sub.status,
        now,
        logLabel: "retention-warning mail",
        send: (ctx) => mailRetentionWarning(ctx, deleteAt),
      });
    });

    const pageTally = tally(results);
    sent += pageTally.sent;
    skippedTotal += pageTally.skipped;
    failedTotal += pageTally.failed;
    if (candidates.length < 100 || pageTally.sent === 0) break;
  }
  return { sent, skipped: skippedTotal, failed: failedTotal };
}

export async function purgeExpiredRetentions(now = new Date()): Promise<{
  purged: number;
  skipped: number;
  failed: number;
}> {
  const retentionCutoff = addDays(now, -TRIAL_RETENTION_DAYS);
  const { lateFloor, lateCanceledFloor } = lateCutoffs(now);

  let purged = 0;
  let skipped = 0;
  let failed = 0;
  // Page until drained (bounded): purged orgs leave the predicate.
  for (let page = 0; page < 40; page++) {
    const candidates = await db.query.OrgSubscription.findMany({
      columns: { organizationId: true },
      where: {
        RAW: (t) =>
          andAll(
            inArray(t.status, ENDED_TRIAL_STATUSES),
            isNotNull(t.trialEndsAt),
            // Require a warning, with a bounded break-glass.
            orAll(
              isNotNull(t.retentionWarningMailAt),
              lt(t.retentionEndsAt, lateFloor),
              andAll(
                isNull(t.retentionEndsAt),
                lt(t.canceledAt, lateCanceledFloor),
              ),
              andAll(
                isNull(t.retentionEndsAt),
                isNull(t.canceledAt),
                lt(t.trialEndsAt, addDays(lateFloor, -TRIAL_RETENTION_DAYS)),
              ),
            ),
            orAll(
              lte(t.retentionEndsAt, now),
              andAll(
                isNull(t.retentionEndsAt),
                lte(t.canceledAt, retentionCutoff),
              ),
              andAll(
                isNull(t.retentionEndsAt),
                isNull(t.canceledAt),
                lte(t.trialEndsAt, retentionCutoff),
              ),
            ),
          ),
      },
      limit: 20,
    });
    if (candidates.length === 0) break;

    const results = await mapWithConcurrency(candidates, 5, async (row) => {
      try {
        const result = await purgeTrialOrg(row.organizationId);
        if (result === "purged") return "purged" as const;
        return "skipped" as const;
      } catch (error) {
        logger.error("[trialLifecycle] purge failed", {
          organizationId: row.organizationId,
          error: error instanceof Error ? error.message : String(error),
        });
        return "failed" as const;
      }
    });

    let progressed = 0;
    for (const result of results) {
      if (result === "purged") {
        purged++;
        progressed++;
      } else if (result === "failed") failed++;
      else skipped++;
    }
    if (candidates.length < 20 || progressed === 0) break;
  }

  return { purged, skipped, failed };
}

async function purgeTrialOrg(
  organizationId: string,
): Promise<"purged" | "skipped"> {
  // Without billing there is no Stripe lifecycle to expire into a purge.
  if (!isBillingEnabled()) return "skipped";
  const [org, sub, owner] = await Promise.all([
    db.query.Organization.findFirst({
      columns: { id: true, name: true },
      where: { id: organizationId },
    }),
    db.query.OrgSubscription.findFirst({
      columns: {
        status: true,
        trialEndsAt: true,
        retentionEndsAt: true,
        canceledAt: true,
        stripeCustomerId: true,
      },
      where: { organizationId },
    }),
    db.query.Member.findFirst({
      columns: { userId: true },
      where: { organizationId, role: "owner" },
      with: {
        User: {
          columns: { email: true, name: true },
        },
      },
    }),
  ]);

  if (!org) return "skipped";
  if (
    !sub ||
    !(ENDED_TRIAL_STATUSES as readonly string[]).includes(sub.status) ||
    !sub.trialEndsAt
  ) {
    return "skipped";
  }

  const now = new Date();
  const purgeAt = resolveRetentionEndsAt(sub);
  if (!purgeAt || purgeAt.getTime() > now.getTime()) return "skipped";

  // Irreversible: confirm with Stripe, not our row (which can lag), that
  // nothing is billing. A live subscription here means the row is stale.
  if (sub.stripeCustomerId) {
    const live = await listLiveSubscriptions(
      getStripeClient(),
      sub.stripeCustomerId,
    );
    if (live.length > 0) {
      console.error("[trial-retention] purge skipped, live subscription", {
        organizationId,
        subscriptionIds: live.map((l) => l.id),
      });
      return "skipped";
    }
  }

  const ownerUserId = owner?.userId ?? null;
  const ownerEmail = owner?.User.email.trim() || null;
  const ownerName = owner?.User.name.trim() || null;
  const orgName = org.name;

  const otherMemberships = ownerUserId
    ? await db.$count(
        Member,
        andAll(
          eq(Member.userId, ownerUserId),
          ne(Member.organizationId, organizationId),
        ),
      )
    : 0;

  const deleteResult = await tasks.triggerAndWait<typeof deleteOrganization>(
    "delete-organization",
    {
      organizationId,
      requestedByUserId: ownerUserId ?? "system-trial-retention",
    },
  );

  if (!deleteResult.ok) {
    throw new Error(
      `delete-organization failed for ${organizationId}: ${String(deleteResult.error)}`,
    );
  }
  // The task can decline to delete (live subscription recovered after the
  // pre-check, or the org already vanished). Its own detach runs only on a
  // real delete, so detaching here would strip members from a live org.
  if (deleteResult.output.skipped) {
    logger.warn("[trialLifecycle] retention purge skipped by task", {
      organizationId,
      reason: deleteResult.output.reason,
    });
    return "skipped";
  }

  await detachOrg(organizationId);

  if (ownerEmail) {
    try {
      await mailRetentionDeleted({
        organizationId,
        to: ownerEmail,
        userId: ownerUserId,
        userName: ownerName,
        organizationName: orgName,
      });
    } catch (error) {
      logger.warn("[trialLifecycle] retention-deleted mail failed", {
        organizationId,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  if (ownerUserId && otherMemberships === 0) {
    const stillMember = await db.$count(Member, eq(Member.userId, ownerUserId));
    if (stillMember === 0) {
      await tasks.trigger<typeof deleteUser>("delete-user", {
        userId: ownerUserId,
        requestedByUserId: "system-trial-retention",
      });
    }
  }

  return "purged";
}
