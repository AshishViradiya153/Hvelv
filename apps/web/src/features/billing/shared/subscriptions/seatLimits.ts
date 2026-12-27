import {
  canUseOrg,
  MAX_EXTRA_SEATS,
  type SyncStatus,
} from "@hvelv/stripe/catalog";

export interface SeatLimitCaps {
  seats: number;
  members: number;
  pendingInvites: number;
  /** Seats included in the base plan price (needed for the billable ceiling). */
  included: number;
  /** Stripe subscription status — a lapsed org is not entitled to its seats. */
  status: SyncStatus;
  accessDenied: boolean;
}

export const MAX_PENDING_INVITES = 1000;

/** Members/invites are capped only by the billable ceiling (included + MAX_EXTRA_SEATS). */
export function membershipLimitFor(counts: SeatLimitCaps | null): number {
  if (counts?.accessDenied) return 0;
  if (!counts) return 1;
  if (!canUseOrg(counts.status)) return 1;
  return counts.included + MAX_EXTRA_SEATS;
}

export function invitationLimitFor(counts: SeatLimitCaps | null): number {
  if (counts?.accessDenied) return 0;
  if (!counts) return 0;
  if (counts.pendingInvites >= MAX_PENDING_INVITES) return 0;
  return canUseOrg(counts.status) ? Number.MAX_SAFE_INTEGER : 0;
}

/** Remaining invite slots: unlimited while usable; invites never reserve seats. */
export function invitationSlots(counts: SeatLimitCaps | null): number {
  return invitationLimitFor(counts);
}
