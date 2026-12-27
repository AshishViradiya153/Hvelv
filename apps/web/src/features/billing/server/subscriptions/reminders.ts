/* @license Enterprise */

import "server-only";

import { addDays } from "date-fns";

import { asc, db, eq, gt, inArray, lte, sql } from "@hvelv/db";
import { Organization, OrgSubscription } from "@hvelv/db/schema";

import { isBillingEnabled } from "@/features/billing/server/billingEnabled";
import { orgBillingUrl } from "@/features/billing/server/orgUrls";
import { resolveHasCardResult } from "@/features/billing/server/subscriptions/stripe/customers/resolveHasCard";
import {
  loadTrialCtx,
  type TrialCtx,
} from "@/features/billing/server/subscriptions/trial/context";
import {
  mailEndingSoon,
  mailSubscriptionRenewing,
  mailTrialConverting,
} from "@/features/billing/server/subscriptions/trial/mail";
import {
  calendarDaysUntilInZone,
  isLocalHourInZone,
  RENEWAL_REMINDER_DAYS,
  renewalReminderDue,
  TRIAL_REMINDER_DAYS_WITH_CARD,
  trialReminderKind,
} from "@/features/billing/shared/subscriptions/reminderWindows";
import { mapWithConcurrency } from "@/lib/async/mapWithConcurrency";
import { andAll } from "@/lib/db/sqlPredicates";
import { normalizeTimeZone } from "@/lib/localization/tz";

// Hourly sweep; org-local 08:00 gate, zone calendar days, DB-claimed once.
const MAX_WINDOW_DAYS =
  Math.max(TRIAL_REMINDER_DAYS_WITH_CARD, RENEWAL_REMINDER_DAYS) + 1;
const BATCH_SIZE = 200;

type Recipient = { email: string; userId: string; name: string | null };

// Audience mirrors trial transition mail (trial/context.ts): billing:manage
// holders only — never every member.
async function loadReminderRecipients(
  organizationId: string,
): Promise<Recipient[]> {
  const { resolveAdminIds } = await import("@/features/notifications/server");
  const holderIds = await resolveAdminIds(db, organizationId);
  const holderUsers =
    holderIds.length > 0
      ? await db.query.User.findMany({
          columns: { id: true, email: true, name: true },
          where: { id: { in: holderIds } },
        })
      : [];
  const recipients = holderUsers.flatMap((user) => {
    const email = user.email.trim();
    return email
      ? [{ email, userId: user.id, name: user.name.trim() || null }]
      : [];
  });
  return recipients;
}

async function claimBoundary(
  organizationId: string,
  column: "trialReminderBoundary" | "renewalReminderBoundary",
  boundary: Date,
  now: Date,
): Promise<boolean> {
  const boundaryColumn =
    column === "trialReminderBoundary"
      ? OrgSubscription.trialReminderBoundary
      : OrgSubscription.renewalReminderBoundary;
  const set =
    column === "trialReminderBoundary"
      ? { trialReminderBoundary: boundary }
      : { renewalReminderBoundary: boundary };
  const claimed = await db
    .update(OrgSubscription)
    .set({ ...set, updatedAt: now })
    .where(
      andAll(
        eq(OrgSubscription.organizationId, organizationId),
        sql`${boundaryColumn} IS DISTINCT FROM ${boundary}`,
      ),
    )
    .returning({ id: OrgSubscription.id });
  return claimed.length > 0;
}

async function releaseBoundary(
  organizationId: string,
  column: "trialReminderBoundary" | "renewalReminderBoundary",
): Promise<void> {
  await db
    .update(OrgSubscription)
    .set(
      column === "trialReminderBoundary"
        ? { trialReminderBoundary: null, updatedAt: new Date() }
        : { renewalReminderBoundary: null, updatedAt: new Date() },
    )
    .where(eq(OrgSubscription.organizationId, organizationId));
}

/** Live card check; a failed lookup falls back to the persisted creation-time flag. */
async function resolveWithCard(sub: {
  stripeCustomerId: string | null;
  stripeSubId: string | null;
  trialWithCard: boolean;
}): Promise<boolean> {
  if (!isBillingEnabled() || !sub.stripeCustomerId) return false;
  const lookup = await resolveHasCardResult({
    stripeCustomerId: sub.stripeCustomerId,
    stripeSubId: sub.stripeSubId,
  });
  if (lookup.ok && typeof lookup.value === "boolean") return lookup.value;
  return sub.trialWithCard;
}

type Tally = { sent: number; skipped: number; failed: number };

function tallyOne(target: Tally, result: "sent" | "skipped" | "failed") {
  if (result === "sent") target.sent += 1;
  else if (result === "failed") target.failed += 1;
  else target.skipped += 1;
}

type TrialCandidate = {
  organizationId: string;
  stripeCustomerId: string | null;
  stripeSubId: string | null;
  trialEndsAt: Date | null;
  trialWithCard: boolean;
  timeZone: string;
};

/** Canonical org zone per organization (UTC when unset/invalid). */
async function loadOrgTimeZones(
  organizationIds: string[],
): Promise<Map<string, string>> {
  const zones = new Map<string, string>();
  if (organizationIds.length === 0) return zones;
  const rows = await db
    .select({ id: Organization.id, timezone: Organization.timezone })
    .from(Organization)
    .where(inArray(Organization.id, organizationIds));
  for (const row of rows) {
    zones.set(row.id, normalizeTimeZone(row.timezone) ?? "UTC");
  }
  return zones;
}

async function processTrialCandidate(
  sub: TrialCandidate,
  now: Date,
  tally: Tally,
): Promise<void> {
  if (!sub.trialEndsAt) {
    tallyOne(tally, "skipped");
    return;
  }
  if (!isLocalHourInZone(now, sub.timeZone, 8)) {
    tallyOne(tally, "skipped");
    return;
  }
  const days = calendarDaysUntilInZone(now, sub.trialEndsAt, sub.timeZone);
  if (days < 0 || days > TRIAL_REMINDER_DAYS_WITH_CARD) {
    tallyOne(tally, "skipped");
    return;
  }

  try {
    const withCard = await resolveWithCard({
      stripeCustomerId: sub.stripeCustomerId,
      stripeSubId: sub.stripeSubId,
      trialWithCard: sub.trialWithCard,
    });
    const kind = trialReminderKind(days, withCard);
    if (!kind) {
      tallyOne(tally, "skipped");
      return;
    }

    const claimed = await claimBoundary(
      sub.organizationId,
      "trialReminderBoundary",
      sub.trialEndsAt,
      now,
    );
    if (!claimed) {
      tallyOne(tally, "skipped");
      return;
    }

    const baseCtx = await loadTrialCtx(sub.organizationId);
    const recipients = baseCtx
      ? await loadReminderRecipients(sub.organizationId)
      : [];
    if (!baseCtx || baseCtx.status !== "trialing" || recipients.length === 0) {
      await releaseBoundary(sub.organizationId, "trialReminderBoundary");
      tallyOne(tally, "skipped");
      return;
    }

    let sentAny = false;
    let failedAny = false;
    for (const [index, recipient] of recipients.entries()) {
      const ctx: TrialCtx = {
        ...baseCtx,
        to: recipient,
        recipients: [recipient],
      };
      try {
        const sent =
          kind === "ending"
            ? await mailEndingSoon(ctx, { notify: index === 0 })
            : await mailTrialConverting(ctx, { notify: index === 0 });
        if (sent) sentAny = true;
      } catch (error) {
        failedAny = true;
        console.error("[billing-reminders] trial reminder send failed", {
          organizationId: sub.organizationId,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
    if (!sentAny) {
      await releaseBoundary(sub.organizationId, "trialReminderBoundary");
    }
    tallyOne(tally, sentAny ? "sent" : failedAny ? "failed" : "skipped");
  } catch (error) {
    console.error("[billing-reminders] trial reminder failed", {
      organizationId: sub.organizationId,
      error: error instanceof Error ? error.message : String(error),
    });
    await releaseBoundary(sub.organizationId, "trialReminderBoundary").catch(
      () => undefined,
    );
    tallyOne(tally, "failed");
  }
}

async function sendTrialReminders(now = new Date()): Promise<Tally> {
  const tally: Tally = { sent: 0, skipped: 0, failed: 0 };
  const windowEnd = addDays(now, MAX_WINDOW_DAYS);

  // Keyset pagination over due orgs: every due row is visited each run.
  let cursor: string | undefined;
  for (;;) {
    const dueIds = await db
      .select({ organizationId: OrgSubscription.organizationId })
      .from(OrgSubscription)
      .where(
        andAll(
          eq(OrgSubscription.status, "trialing"),
          gt(OrgSubscription.trialEndsAt, now),
          lte(OrgSubscription.trialEndsAt, windowEnd),
          ...(cursor ? [gt(OrgSubscription.organizationId, cursor)] : []),
        ),
      )
      .orderBy(asc(OrgSubscription.organizationId))
      .limit(BATCH_SIZE);
    if (dueIds.length === 0) break;
    cursor = dueIds[dueIds.length - 1]?.organizationId;

    const candidates = await db
      .select({
        organizationId: OrgSubscription.organizationId,
        stripeCustomerId: OrgSubscription.stripeCustomerId,
        stripeSubId: OrgSubscription.stripeSubId,
        trialEndsAt: OrgSubscription.trialEndsAt,
        trialWithCard: OrgSubscription.trialWithCard,
      })
      .from(OrgSubscription)
      .where(
        inArray(
          OrgSubscription.organizationId,
          dueIds.map((row) => row.organizationId),
        ),
      );
    const timeZones = await loadOrgTimeZones(
      candidates.map((row) => row.organizationId),
    );
    await mapWithConcurrency(candidates, 5, (sub) =>
      processTrialCandidate(
        { ...sub, timeZone: timeZones.get(sub.organizationId) ?? "UTC" },
        now,
        tally,
      ),
    );
    if (dueIds.length < BATCH_SIZE) break;
  }

  return tally;
}

type RenewalCandidate = {
  organizationId: string;
  plan: TrialCtx["planKey"] | null;
  periodEnd: Date | null;
  timeZone: string;
};

async function processRenewalCandidate(
  sub: RenewalCandidate,
  now: Date,
  tally: Tally,
): Promise<void> {
  if (!sub.periodEnd || !sub.plan) {
    tallyOne(tally, "skipped");
    return;
  }
  if (!isLocalHourInZone(now, sub.timeZone, 8)) {
    tallyOne(tally, "skipped");
    return;
  }
  if (
    !renewalReminderDue(
      calendarDaysUntilInZone(now, sub.periodEnd, sub.timeZone),
    )
  ) {
    tallyOne(tally, "skipped");
    return;
  }

  try {
    const claimed = await claimBoundary(
      sub.organizationId,
      "renewalReminderBoundary",
      sub.periodEnd,
      now,
    );
    if (!claimed) {
      tallyOne(tally, "skipped");
      return;
    }

    const [org, recipients] = await Promise.all([
      db.query.Organization.findFirst({
        columns: { id: true, slug: true, name: true },
        where: { id: sub.organizationId },
      }),
      loadReminderRecipients(sub.organizationId),
    ]);
    if (!org || recipients.length === 0) {
      await releaseBoundary(sub.organizationId, "renewalReminderBoundary");
      tallyOne(tally, "skipped");
      return;
    }

    const organizationName = org.name.trim() || org.slug || sub.organizationId;
    const billingUrl = orgBillingUrl(org);
    let sentAny = false;
    let failedAny = false;
    for (const recipient of recipients) {
      try {
        const sent = await mailSubscriptionRenewing({
          organizationId: sub.organizationId,
          to: recipient.email,
          userId: recipient.userId,
          userName: recipient.name,
          organizationName,
          planKey: sub.plan,
          periodEnd: sub.periodEnd,
          billingUrl,
        });
        if (sent) sentAny = true;
      } catch (error) {
        failedAny = true;
        console.error("[billing-reminders] renewal reminder send failed", {
          organizationId: sub.organizationId,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
    if (!sentAny) {
      await releaseBoundary(sub.organizationId, "renewalReminderBoundary");
    }
    tallyOne(tally, sentAny ? "sent" : failedAny ? "failed" : "skipped");
  } catch (error) {
    console.error("[billing-reminders] renewal reminder failed", {
      organizationId: sub.organizationId,
      error: error instanceof Error ? error.message : String(error),
    });
    await releaseBoundary(sub.organizationId, "renewalReminderBoundary").catch(
      () => undefined,
    );
    tallyOne(tally, "failed");
  }
}

async function sendRenewalReminders(now = new Date()): Promise<Tally> {
  const tally: Tally = { sent: 0, skipped: 0, failed: 0 };
  const windowEnd = addDays(now, MAX_WINDOW_DAYS);

  let cursor: string | undefined;
  for (;;) {
    const dueIds = await db
      .select({ organizationId: OrgSubscription.organizationId })
      .from(OrgSubscription)
      .where(
        andAll(
          eq(OrgSubscription.status, "active"),
          eq(OrgSubscription.interval, "year"),
          eq(OrgSubscription.cancelAtEnd, false),
          gt(OrgSubscription.periodEnd, now),
          lte(OrgSubscription.periodEnd, windowEnd),
          ...(cursor ? [gt(OrgSubscription.organizationId, cursor)] : []),
        ),
      )
      .orderBy(asc(OrgSubscription.organizationId))
      .limit(BATCH_SIZE);
    if (dueIds.length === 0) break;
    cursor = dueIds[dueIds.length - 1]?.organizationId;

    const candidates = await db
      .select({
        organizationId: OrgSubscription.organizationId,
        plan: OrgSubscription.plan,
        periodEnd: OrgSubscription.periodEnd,
      })
      .from(OrgSubscription)
      .where(
        inArray(
          OrgSubscription.organizationId,
          dueIds.map((row) => row.organizationId),
        ),
      );
    const timeZones = await loadOrgTimeZones(
      candidates.map((row) => row.organizationId),
    );
    await mapWithConcurrency(candidates, 5, (sub) =>
      processRenewalCandidate(
        { ...sub, timeZone: timeZones.get(sub.organizationId) ?? "UTC" },
        now,
        tally,
      ),
    );
    if (dueIds.length < BATCH_SIZE) break;
  }

  return tally;
}

/** Hourly sweep; each org is reminded at 08:00 org-local (see header). */
export async function sendBillingReminders(now = new Date()): Promise<{
  trial: Tally;
  renewal: Tally;
}> {
  const [trial, renewal] = await Promise.all([
    sendTrialReminders(now),
    sendRenewalReminders(now),
  ]);
  return { trial, renewal };
}
