/* @license Enterprise */

import type { SubStatus } from "@hvelv/db/enums";
import { MAX_TRIAL_WORKSPACES_PER_USER } from "@hvelv/stripe/catalog";

type TrialStatusRow = {
  organizationId: string;
  status: SubStatus;
};

/** Distinct other orgs where the user currently has a trialing subscription. */
export function countOtherTrialingOrgs(
  rows: readonly TrialStatusRow[],
  excludeOrganizationId?: string | undefined,
): number {
  const orgs = new Set<string>();
  for (const row of rows) {
    if (row.organizationId === excludeOrganizationId) continue;
    if (row.status === "trialing") orgs.add(row.organizationId);
  }
  return orgs.size;
}

export function hasReachedTrialLimit(otherTrialingOrgs: number): boolean {
  return otherTrialingOrgs >= MAX_TRIAL_WORKSPACES_PER_USER;
}

/** Cardless trials: one at a time; every further trial needs a card on file. */
export const MAX_CARDLESS_TRIAL_WORKSPACES = 1;

export function requiresCardForTrial(otherTrialingOrgs: number): boolean {
  return otherTrialingOrgs >= MAX_CARDLESS_TRIAL_WORKSPACES;
}

/** Exact, case-insensitive email-domain match: subdomains do not match parent domains. */
export function isTrialLimitExemptEmail(
  email: string | null | undefined,
  exemptDomains: readonly string[],
): boolean {
  if (!email || exemptDomains.length === 0) return false;
  const domain = email
    .slice(email.lastIndexOf("@") + 1)
    .trim()
    .toLowerCase();
  if (!domain || !email.includes("@")) return false;
  return exemptDomains.some((exempt) => exempt.trim().toLowerCase() === domain);
}
