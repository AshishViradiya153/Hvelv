import { MAX_EXTRA_SEATS } from "@hvelv/stripe/catalog";

/** Extra seats live membership needs beyond the included allowance (unclamped). */
export function extraSeatsForMembers(
  included: number,
  members: number,
): number {
  return Math.max(0, members - included);
}

/** Billed extra seats for members and pending invites, capped at MAX_EXTRA_SEATS. */
export function computeTargetExtraSeats({
  included,
  members,
  pendingInvites = 0,
}: {
  included: number;
  members: number;
  pendingInvites?: number;
}): number {
  return Math.min(
    MAX_EXTRA_SEATS,
    extraSeatsForMembers(included, members + pendingInvites),
  );
}

/** Preserve billed surplus and cover usage; never reclaim purchased seats. */
export function computePlanChangeExtraSeats({
  currentIncluded,
  currentExtra,
  targetIncluded,
  members,
  pendingInvites = 0,
}: {
  currentIncluded: number;
  currentExtra: number;
  targetIncluded: number;
  members: number;
  pendingInvites?: number;
}): number {
  const preserved = Math.max(
    0,
    currentIncluded + currentExtra - targetIncluded,
  );
  const usage = computeTargetExtraSeats({
    included: targetIncluded,
    members,
    pendingInvites,
  });
  return Math.min(MAX_EXTRA_SEATS, Math.max(preserved, usage));
}

/** Usage is past the billable ceiling: the extra members would be unbilled. */
export function seatTargetClamped({
  included,
  members,
  pendingInvites = 0,
}: {
  included: number;
  members: number;
  pendingInvites?: number;
}): boolean {
  return (
    extraSeatsForMembers(included, members + pendingInvites) > MAX_EXTRA_SEATS
  );
}
