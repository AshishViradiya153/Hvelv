/* @license Enterprise */

import {
  canUseOrg,
  type PlanKey,
  type SyncStatus,
} from "@hvelv/stripe/catalog";

type OrgPlanSubscriptionSlice =
  | {
      plan: PlanKey | null;
      status: SyncStatus;
      accessDeniedAt: Date | null;
      suspendedAt: Date | null;
    }
  | null
  | undefined;

export function resolveOrgPlanKey(
  sub: OrgPlanSubscriptionSlice,
  endedTrial: boolean,
): PlanKey | null {
  return !sub?.plan ||
    !canUseOrg(sub.status) ||
    sub.accessDeniedAt ||
    sub.suspendedAt ||
    endedTrial
    ? null
    : sub.plan;
}
