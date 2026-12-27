import { canUseOrg, isIncompleteStatus } from "@hvelv/stripe/catalog";

import type { SubStatus, SubView } from "@/features/billing/shared/types";

type AccessSub = Pick<
  SubView,
  "status" | "trialEndsAt" | "cancelAtEnd" | "accessDeniedAt" | "suspendedAt"
>;

type TrialSub = {
  status: SubStatus;
  trialEndsAt: string | Date | null;
};

/** Trial over but Stripe still reports a trial-derived status: a card decides access. */
export function trialEndedNeedsCard(sub: TrialSub | null | undefined): boolean {
  if (!sub?.trialEndsAt) return false;
  if (new Date(sub.trialEndsAt).getTime() > Date.now()) return false;
  return (
    sub.status === "trialing" ||
    sub.status === "past_due" ||
    sub.status === "unpaid"
  );
}

export function needsPaymentMethodForAccess(
  sub: AccessSub | null | undefined,
): boolean {
  return !sub?.cancelAtEnd && trialEndedNeedsCard(sub);
}

function isOrgUsable(
  sub: AccessSub | null | undefined,
  hasPaymentMethod?: boolean | null,
): boolean {
  if (!sub || sub.suspendedAt) return false;
  if (!canUseOrg(sub.status)) return false;
  // trialEndedNeedsCard only fires for trial-derived statuses (trialing,
  // past_due, unpaid), so an active row already returned above.
  if (!trialEndedNeedsCard(sub)) return true;
  if (!sub.cancelAtEnd && hasPaymentMethod === true) return true;
  return false;
}

/** Settings stay reachable for a lapsed org so its owner can still delete it. */
export function isBillingPath(pathname: string): boolean {
  return (
    pathname.includes("/settings/billing") ||
    pathname.includes("/settings/general")
  );
}

export function isOrgAccessDenied(input: {
  billReady: boolean;
  billError: unknown;
  billingEnabled: boolean;
  subscriptionLoadFailed: boolean;
  subscription: AccessSub | null | undefined;
  hasPaymentMethod: boolean | null | undefined;
}): boolean {
  if (input.subscription?.accessDeniedAt || input.subscription?.suspendedAt) {
    return true;
  }
  // A failed or unfinished billing read is unknown, never "billing is off".
  if (!input.billReady || input.billError || input.subscriptionLoadFailed) {
    return false;
  }
  if (!input.billingEnabled) return true;
  if (
    needsPaymentMethodForAccess(input.subscription) &&
    input.hasPaymentMethod == null
  ) {
    return false;
  }
  return !isOrgUsable(input.subscription, input.hasPaymentMethod);
}

/** A trial starts only with no usable subscription; a later cancel must not re-grant it. */
export function canStartTrial(
  existing: {
    status: SubStatus;
    stripeSubId: string | null;
    trialEndsAt: Date | null;
  } | null,
): boolean {
  if (!existing) return true;
  if (existing.trialEndsAt) return false;
  return isIncompleteStatus(existing.status);
}
