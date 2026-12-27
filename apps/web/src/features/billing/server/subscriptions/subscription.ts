import "server-only";

import { db, type DbOrTx } from "@hvelv/db";
import { OrgSubscription } from "@hvelv/db/schema";
import { asCurrency, type PlanKey } from "@hvelv/stripe/catalog";

import { seatCountsTx } from "@/features/billing/server/subscriptions/seatCounts";
import type { SubView } from "@/features/billing/server/types";
import { deriveNextPhase } from "@/features/billing/shared/subscriptions/nextPhase";

type OrgSubRow = typeof OrgSubscription.$inferSelect;
type SubColumn = keyof OrgSubRow;

type SubWhere =
  | { organizationId: string }
  | { stripeCustomerId: string; stripeSubId?: string | undefined };

async function loadSubRow<K extends SubColumn>(
  where: SubWhere,
  pick: readonly [K, ...K[]],
  client: DbOrTx = db,
): Promise<Pick<OrgSubRow, K> | null> {
  const columns = Object.fromEntries(pick.map((c) => [c, true])) as Record<
    K,
    true
  >;
  const row = await client.query.OrgSubscription.findFirst({
    columns,
    where,
  });
  return (row as Pick<OrgSubRow, K> | undefined) ?? null;
}

export async function loadSubscription(
  organizationId: string,
): Promise<SubView | null> {
  const sub = await loadSubRow({ organizationId }, [
    "plan",
    "status",
    "trialEndsAt",
    "periodEnd",
    "interval",
    "currency",
    "stripeCustomerId",
    "stripeSubId",
    "planPriceId",
    "phases",
    "cancelAtEnd",
    "seats",
    "included",
    "accessDeniedAt",
    "suspendedAt",
  ]);

  if (!sub) return null;

  const nextPhase = deriveNextPhase(sub.phases);
  const counts = await seatCountsTx(db, organizationId);

  return {
    status: sub.status,
    planKey: sub.plan ?? null,
    trialEndsAt: sub.trialEndsAt?.toISOString() ?? null,
    periodEnd: sub.periodEnd?.toISOString() ?? null,
    interval: sub.interval,
    currency: asCurrency(sub.currency),
    stripeCustomerId: sub.stripeCustomerId,
    stripeSubId: sub.stripeSubId,
    planPriceId: sub.planPriceId,
    nextPlanKey: nextPhase?.nextPlanKey ?? null,
    nextInterval: nextPhase?.nextInterval ?? null,
    nextSeats: nextPhase?.nextSeats ?? null,
    ...(nextPhase ? { nextHasPrivateS3: nextPhase.nextHasPrivateS3 } : {}),
    nextPhaseStart: nextPhase?.nextPhaseStart ?? null,
    cancelAtEnd: sub.cancelAtEnd,
    seats: sub.seats,
    included: sub.included,
    members: counts?.members ?? 0,
    accessDeniedAt: sub.accessDeniedAt?.toISOString() ?? null,
    suspendedAt: sub.suspendedAt?.toISOString() ?? null,
  };
}

type TrialProbeView = { planKey: PlanKey; trialEndsAt: string };

/** Lean trial probe: one row, three columns, no seat counts. */
export async function loadTrialProbe(
  organizationId: string,
): Promise<TrialProbeView | null> {
  const sub = await loadSubRow({ organizationId }, [
    "status",
    "plan",
    "trialEndsAt",
  ]);
  if (sub?.status !== "trialing" || !sub.trialEndsAt || !sub.plan) return null;
  return { planKey: sub.plan, trialEndsAt: sub.trialEndsAt.toISOString() };
}
