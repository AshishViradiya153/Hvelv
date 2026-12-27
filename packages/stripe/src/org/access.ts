import type { PlanKey } from "../catalog/data.js";
import type { SyncStatus } from "./subscriptionStatus.js";

const USABLE = new Set<SyncStatus>(["trialing", "active", "past_due"]);

export function canUseOrg(status: SyncStatus | null | undefined): boolean {
  return status != null && USABLE.has(status);
}

type OrgPlanLabels = {
  planLabels: Record<PlanKey, string>;
  trialPlanLabels: Record<PlanKey, string>;
  noPlanLabel: string;
};

export function orgPlanLabel(
  subscription:
    { planKey: PlanKey | null; status: SyncStatus } | null | undefined,
  labels: OrgPlanLabels,
): string {
  if (!subscription?.planKey) return labels.noPlanLabel;
  if (subscription.status === "incomplete") return labels.noPlanLabel;
  if (subscription.status === "trialing") {
    return labels.trialPlanLabels[subscription.planKey];
  }
  return labels.planLabels[subscription.planKey];
}

type SubscriptionSlice = {
  status: SyncStatus;
  planKey?: PlanKey | null;
};

export type OrganizationRow = {
  id: string;
  slug: string;
  role: string;
  subscription: SubscriptionSlice | null | undefined;
};

export function isIncompleteStatus(status: string | null | undefined): boolean {
  return status === "incomplete" || status === "incomplete_expired";
}

export function isNoPlan(sub: SubscriptionSlice | null | undefined): boolean {
  if (sub == null) return true;
  if (sub.planKey == null) return true;
  return isIncompleteStatus(sub.status);
}

export type CreateGate =
  | { ok: true }
  | {
      ok: false;
      reason: "trial" | "setup";
      id: string;
      slug: string;
    };

/** Concurrent trial workspaces per user; the trial-limit check shares this cap. */
export const MAX_TRIAL_WORKSPACES_PER_USER = 3;

export function createGate(orgs: OrganizationRow[]): CreateGate {
  let setup: Extract<CreateGate, { ok: false }> | null = null;
  let trialing: OrganizationRow | null = null;
  let trialingCount = 0;

  for (const organization of orgs) {
    if (organization.role !== "owner") continue;
    const sub = organization.subscription;

    if (sub?.status === "trialing") {
      trialingCount += 1;
      trialing ??= organization;
      continue;
    }

    if (isNoPlan(sub) && setup == null) {
      setup = {
        ok: false,
        reason: "setup",
        id: organization.id,
        slug: organization.slug,
      };
    }
  }

  if (trialing && trialingCount >= MAX_TRIAL_WORKSPACES_PER_USER) {
    return {
      ok: false,
      reason: "trial",
      id: trialing.id,
      slug: trialing.slug,
    };
  }

  return setup ?? { ok: true };
}
