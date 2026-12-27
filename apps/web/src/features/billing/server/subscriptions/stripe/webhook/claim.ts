/* @license Enterprise */

/** Lease for in-flight webhook work; a crash retries after this TTL. */
export const CLAIM_TTL_MS = 10 * 60 * 1000;

export interface StripeEventClaimRow {
  handledAt?: Date | null | undefined;
  claimedAt?: Date | null | undefined;
}

/** Claims stamped before this instant are stale and may be taken over. */
export function staleClaimBoundary(now: Date): Date {
  return new Date(now.getTime() - CLAIM_TTL_MS);
}

/** Readback verdict after a denied takeover: handled acks, in-flight retries. */
export function claimOutcome(
  row: StripeEventClaimRow | null | undefined,
): "handled" | "in-flight" {
  return row?.handledAt != null ? "handled" : "in-flight";
}
