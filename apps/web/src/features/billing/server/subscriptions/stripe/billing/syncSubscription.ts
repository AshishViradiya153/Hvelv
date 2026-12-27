/* @license Enterprise */

import "server-only";

import { waitUntil } from "@vercel/functions";
import type Stripe from "stripe";

import { db, sql } from "@hvelv/db";
import { BillingCustomer, OrgSubscription } from "@hvelv/db/schema";
import {
  isActiveSchedule,
  isOlderSubEvent,
  isStripeResourceMissing,
  skipStaleSubEvent,
  subAddonItem,
  SubscriptionDataError,
  toStoredPhases,
  toSubSnapshot,
  toSyncStatus,
} from "@hvelv/stripe";
import { addonPriceForPriceId, planKeyForPriceId } from "@hvelv/stripe/catalog";

import { privateS3GraceEndsAtFrom } from "@/features/billing/server/license";
import { emitBillingChanges } from "@/features/billing/server/mail/queue";
import { billingChanges } from "@/features/billing/server/mail/transitions";
import { invalidateOrgPlanKey } from "@/features/billing/server/plans/planCache";
import { resolveSuspendedAt } from "@/features/billing/server/subscriptions/suspension";
import {
  clearTrialLifecycleFields,
  resolveTrialEndsAt,
  retentionEndsAtFrom,
} from "@/features/billing/server/subscriptions/trial/constants";
import { recordTrialSyncSuccess } from "@/features/billing/server/subscriptions/trial/syncHealth";
import type { SubStatus } from "@/features/billing/server/types";
import { isForeignKeyViolation } from "@/lib/db/pgDriverError";

import { getStripeClient } from "./client";
import { lockBillingSync } from "./locks";

export type SyncOptions = {
  organizationId?: string | undefined;
  planKey?: string | undefined;
  eventCreatedAt?: Date | undefined;
  eventId?: string | undefined;
  force?: boolean | undefined;
};

const LIVE: readonly SubStatus[] = [
  "active",
  "trialing",
  "past_due",
  "unpaid",
  "paused",
  "incomplete",
];

/** Owning org for a Stripe customer, or null when no org owns it. */
export async function findOrganizationIdByStripeCustomerId(
  customerId: string,
): Promise<string | null> {
  const row = await db.query.OrgSubscription.findFirst({
    columns: { organizationId: true },
    where: { stripeCustomerId: customerId },
  });
  return row?.organizationId ?? null;
}

/** The org whose Stripe customer the subscription is on; customers are per-org. */
async function resolveOrganizationId(
  customerId: string,
  subId: string,
  expected: string | undefined,
): Promise<string> {
  const orgId = await findOrganizationIdByStripeCustomerId(customerId);
  if (!orgId) {
    throw new SubscriptionDataError(
      `Subscription ${subId} is on customer ${customerId}, which no org owns`,
    );
  }
  if (expected && expected !== orgId) {
    throw new SubscriptionDataError(
      `Subscription ${subId} belongs to org ${orgId}, not ${expected}`,
    );
  }
  return orgId;
}

/** Probed before the lock (no Stripe call inside the tx): the stored sub id,
 *  and whether Stripe still has it live (our row can lag). */
async function probeStoredSub(
  organizationId: string,
  incomingSubId: string,
): Promise<{ storedSubId: string | null; stillLive: boolean }> {
  const row = await db.query.OrgSubscription.findFirst({
    columns: { stripeSubId: true, status: true },
    where: { organizationId },
  });
  const storedSubId = row?.stripeSubId ?? null;
  if (
    !row ||
    !storedSubId ||
    storedSubId === incomingSubId ||
    !LIVE.includes(row.status)
  ) {
    return { storedSubId, stillLive: false };
  }
  try {
    const stored = await getStripeClient().subscriptions.retrieve(storedSubId);
    return {
      storedSubId,
      stillLive: LIVE.includes(toSyncStatus(stored.status)),
    };
  } catch (error) {
    if (isStripeResourceMissing(error))
      return { storedSubId, stillLive: false };
    throw error;
  }
}

type SyncFromStripeOutcome =
  | { kind: "synced" }
  | {
      kind: "skipped";
      reason:
        | "stale_event"
        | "stale_sub"
        | "second_live_sub"
        | "write_guarded"
        | "fk_violation";
    };

type PrivateS3Projection = {
  privateS3ItemId: string | null;
  privateS3PriceId: string | null;
  privateS3CancelAt: Date | null;
  privateS3GraceEndsAt: Date | null;
  privateS3DisconnectedAt: Date | null;
};

/** Project the add-on line and its read-only grace. */
function projectPrivateS3(
  sub: Stripe.Subscription,
  snapshot: ReturnType<typeof toSubSnapshot>,
  existing:
    | {
        privateS3PriceId: string | null;
        privateS3CancelAt: Date | null;
        privateS3GraceEndsAt: Date | null;
        privateS3DisconnectedAt: Date | null;
      }
    | null
    | undefined,
): PrivateS3Projection {
  const addonItem = subAddonItem(sub);
  if (addonItem) {
    const schedule =
      typeof sub.schedule === "object" && sub.schedule ? sub.schedule : null;
    const lastPhaseItems = schedule?.phases.at(-1)?.items ?? [];
    const scheduledRemoval =
      lastPhaseItems.length > 0 &&
      !lastPhaseItems.some(
        (item) =>
          addonPriceForPriceId(
            typeof item.price === "string" ? item.price : item.price.id,
          ) !== null,
      );
    // Keep scheduled removal visible until the phase ends.
    const endsAtPeriodEnd = scheduledRemoval || snapshot.cancelAtEnd;
    return {
      privateS3ItemId: addonItem.id,
      privateS3PriceId: addonItem.price.id,
      privateS3CancelAt: endsAtPeriodEnd
        ? (existing?.privateS3CancelAt ?? snapshot.periodEnd)
        : null,
      privateS3GraceEndsAt: null,
      privateS3DisconnectedAt: null,
    };
  }

  const hadAddon = Boolean(existing?.privateS3PriceId);
  if (!hadAddon && !existing?.privateS3GraceEndsAt) {
    return {
      privateS3ItemId: null,
      privateS3PriceId: existing?.privateS3PriceId ?? null,
      privateS3CancelAt: existing?.privateS3CancelAt ?? null,
      privateS3GraceEndsAt: existing?.privateS3GraceEndsAt ?? null,
      privateS3DisconnectedAt: existing?.privateS3DisconnectedAt ?? null,
    };
  }
  // An explicit disconnect already ended all access; never resurrect grace.
  if (existing?.privateS3DisconnectedAt) {
    return {
      privateS3ItemId: null,
      privateS3PriceId: existing.privateS3PriceId,
      privateS3CancelAt: existing.privateS3CancelAt,
      privateS3GraceEndsAt: null,
      privateS3DisconnectedAt: existing.privateS3DisconnectedAt,
    };
  }
  // Anchor grace on the effective end: canceled_at is the request time.
  const effectiveEnd =
    existing?.privateS3CancelAt ??
    (snapshot.cancelAtEnd ? snapshot.periodEnd : null) ??
    snapshot.canceledAt ??
    new Date();
  return {
    privateS3ItemId: null,
    privateS3PriceId: existing?.privateS3PriceId ?? null,
    privateS3CancelAt: effectiveEnd,
    privateS3GraceEndsAt:
      existing?.privateS3GraceEndsAt ?? privateS3GraceEndsAtFrom(effectiveEnd),
    privateS3DisconnectedAt: null,
  };
}

export async function syncFromStripe(
  sub: Stripe.Subscription,
  overrides: SyncOptions = {},
): Promise<SyncFromStripeOutcome> {
  const mergedSub: Stripe.Subscription = overrides.planKey
    ? { ...sub, metadata: { ...sub.metadata, planKey: overrides.planKey } }
    : sub;

  const snapshot = toSubSnapshot(mergedSub);
  const organizationId = await resolveOrganizationId(
    snapshot.stripeCustomerId,
    sub.id,
    overrides.organizationId,
  );

  const eventAt = overrides.eventCreatedAt ?? null;
  const probe = await probeStoredSub(organizationId, snapshot.stripeSubId);
  // Assigned in the tx callback; the cast keeps TS from narrowing it to null.
  let secondLiveSub = null as { kept: string; ignored: string } | null;

  const outcome = await db.transaction(async (tx) => {
    await lockBillingSync(tx, organizationId);

    const existing = await tx.query.OrgSubscription.findFirst({
      columns: {
        status: true,
        stripeSubId: true,
        plan: true,
        interval: true,
        cancelAtEnd: true,
        trialEndsAt: true,
        lastSubEventAt: true,
        phases: true,
        suspendedAt: true,
        privateS3PriceId: true,
        privateS3CancelAt: true,
        privateS3GraceEndsAt: true,
        privateS3DisconnectedAt: true,
      },
      where: { organizationId },
    });

    const nextStatus = toSyncStatus(snapshot.status);

    if (eventAt && isOlderSubEvent(existing?.lastSubEventAt, eventAt)) {
      return { skipped: "stale_event" as const };
    }
    if (
      !overrides.force &&
      skipStaleSubEvent(existing ?? null, snapshot.stripeSubId, nextStatus)
    ) {
      return { skipped: "stale_sub" as const };
    }

    const storedSubId = existing?.stripeSubId ?? null;
    if (
      !overrides.force &&
      storedSubId !== probe.storedSubId &&
      storedSubId !== snapshot.stripeSubId &&
      existing &&
      LIVE.includes(existing.status)
    ) {
      // A concurrent start replaced the row after the probe; the probe says
      // nothing about it. Throw so the event is redelivered and re-probed.
      throw new Error(
        `Billing row for org ${organizationId} changed during sync of ${snapshot.stripeSubId}`,
      );
    }

    // Two live subs means one came from outside the app. Only the org's own
    // checkout/trial (force) takes over, so renewals cannot flip the plan.
    const replacedLiveSub =
      storedSubId !== null &&
      storedSubId === probe.storedSubId &&
      probe.stillLive &&
      storedSubId !== snapshot.stripeSubId
        ? storedSubId
        : null;
    if (replacedLiveSub && !overrides.force) {
      secondLiveSub = { kept: replacedLiveSub, ignored: snapshot.stripeSubId };
      return { skipped: "second_live_sub" as const };
    }

    const planKey = snapshot.planKey;
    const trialEndsAt = resolveTrialEndsAt({
      nextStatus,
      priorStatus: existing?.status,
      snapshotTrialEndsAt: snapshot.trialEndsAt,
      existingTrialEndsAt: existing?.trialEndsAt,
    });

    // Cardless trials end into past_due/unpaid, not canceled — notify on all
    // trial-end statuses so those owners get the same mail as with-card ones.
    const trialEndedFromStripe =
      existing?.status === "trialing" &&
      (nextStatus === "canceled" ||
        nextStatus === "past_due" ||
        nextStatus === "unpaid") &&
      trialEndsAt !== null &&
      trialEndsAt.getTime() <= Date.now();

    const retentionOnTrialEnd = trialEndedFromStripe
      ? {
          retentionEndsAt: retentionEndsAtFrom(
            snapshot.canceledAt ?? trialEndsAt,
          ),
        }
      : {};

    const activeLifecycleClear =
      nextStatus === "active"
        ? {
            canceledAt: null,
            trialEndsAt: null,
            ...clearTrialLifecycleFields,
          }
        : {};

    const trialingLifecycleClear =
      nextStatus === "trialing"
        ? {
            canceledAt: null,
            retentionEndsAt: null,
            retentionWarningMailAt: null,
          }
        : {};

    // What Stripe says, written the same way on insert and on update.
    // Phases recomputed only from an expanded schedule; a string ref keeps stored phases.
    const storedPhases =
      typeof mergedSub.schedule === "object" && mergedSub.schedule !== null
        ? isActiveSchedule(mergedSub.schedule)
          ? toStoredPhases(mergedSub.schedule)
          : []
        : mergedSub.schedule === null
          ? []
          : (existing?.phases ?? []);

    const synced = {
      plan: planKey,
      status: nextStatus,
      stripeCustomerId: snapshot.stripeCustomerId,
      stripeSubId: snapshot.stripeSubId,
      suspendedAt: resolveSuspendedAt(mergedSub, existing?.suspendedAt ?? null),
      planPriceId:
        mergedSub.items.data.find(
          (item) =>
            item.price.id &&
            planKeyForPriceId(
              item.price.id,
              snapshot.currency,
              snapshot.interval,
            ) !== null,
        )?.price.id ??
        mergedSub.items.data[0]?.price.id ??
        null,
      phases: storedPhases,
      seats: snapshot.seats,
      included: snapshot.included,
      periodEnd: snapshot.periodEnd,
      cancelAtEnd: snapshot.cancelAtEnd,
      canceledAt: snapshot.canceledAt,
      currency: snapshot.currency,
      interval: snapshot.interval,
      ...projectPrivateS3(mergedSub, snapshot, existing),
      trialEndsAt,
      trialWithCard: snapshot.trialWithCard,
      ...(eventAt ? { lastSubEventAt: eventAt } : {}),
      ...retentionOnTrialEnd,
    };

    try {
      const written = await tx
        .insert(OrgSubscription)
        .values({ organizationId, ...synced })
        .onConflictDoUpdate({
          target: OrgSubscription.organizationId,
          set: {
            ...synced,
            ...activeLifecycleClear,
            ...trialingLifecycleClear,
            updatedAt: new Date(),
          },
          ...(eventAt
            ? {
                setWhere: sql`${OrgSubscription.lastSubEventAt} IS NULL OR ${OrgSubscription.lastSubEventAt} <= ${eventAt}`,
              }
            : {}),
        })
        .returning({ id: OrgSubscription.id });

      if (written.length === 0) return { skipped: "write_guarded" as const };
    } catch (error) {
      if (isForeignKeyViolation(error)) {
        console.error(
          "[stripe-sync] sync_upsert failed (foreign key violation)",
          {
            organizationId,
            stripeSubId: snapshot.stripeSubId,
            error,
          },
        );
        return { skipped: "fk_violation" as const };
      }
      throw error;
    }

    const mailEvents = billingChanges(
      existing
        ? {
            status: existing.status,
            plan: existing.plan ?? null,
            interval: existing.interval,
            cancelAtEnd: existing.cancelAtEnd,
          }
        : null,
      {
        status: nextStatus,
        planKey,
        interval: snapshot.interval,
        cancelAtEnd: snapshot.cancelAtEnd,
      },
    );

    return { trialEndedFromStripe, mailEvents, replacedLiveSub };
  });

  const secondLive =
    secondLiveSub ??
    (!("skipped" in outcome) && outcome.replacedLiveSub
      ? { kept: sub.id, ignored: outcome.replacedLiveSub }
      : null);
  if (secondLive) {
    console.error("[stripe-sync] org has a second live subscription", {
      organizationId,
      trackedSubscriptionId: secondLive.kept,
      untrackedSubscriptionId: secondLive.ignored,
    });
  }

  if ("skipped" in outcome) {
    return { kind: "skipped", reason: outcome.skipped };
  }

  // Auxiliary projection: never fail the core subscription sync over it.
  try {
    await db
      .insert(BillingCustomer)
      .values({
        organizationId,
        stripeCustomerId: snapshot.stripeCustomerId,
      })
      .onConflictDoUpdate({
        target: BillingCustomer.organizationId,
        set: {
          stripeCustomerId: snapshot.stripeCustomerId,
          updatedAt: new Date(),
        },
      });
  } catch (error) {
    console.error("[stripe-sync] billing customer upsert failed", {
      organizationId,
      stripeCustomerId: snapshot.stripeCustomerId,
      error: error instanceof Error ? error.message : String(error),
    });
  }

  await invalidateOrgPlanKey(organizationId);
  // Unrelated webhooks must not clear a deny while the trial is still ended.
  await recordTrialSyncSuccess(organizationId);

  if (outcome.trialEndedFromStripe) {
    const { mailEnded } =
      await import("@/features/billing/server/subscriptions/trial/mail");
    const { loadTrialCtx } =
      await import("@/features/billing/server/subscriptions/trial/context");
    const ctx = await loadTrialCtx(organizationId);
    if (ctx) {
      try {
        await mailEnded(ctx);
      } catch (error) {
        // The state is committed; retrying the webhook cannot resend the mail.
        console.error("[billing] trial-ended mail failed", {
          organizationId,
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
  }

  const eventAtMs = overrides.eventCreatedAt?.getTime();
  const eventKey =
    overrides.eventId ?? (eventAtMs != null ? String(eventAtMs) : undefined);
  // Registered with waitUntil: emitBillingChanges awaits dynamic imports
  // and the notify retry loop before queueMails' own registration, so a
  // bare void could freeze-drop subscription-change mail after the 200.
  waitUntil(
    emitBillingChanges(organizationId, outcome.mailEvents, {
      anchor: eventKey,
      dedupeMode: "suffix",
      notify: !outcome.trialEndedFromStripe,
    }).catch((error: unknown) => {
      console.error("[billing] emitBillingChanges failed", error);
    }),
  );
  return { kind: "synced" };
}
