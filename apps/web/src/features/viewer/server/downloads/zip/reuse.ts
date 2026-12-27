/** One dedupe rule for every reader: the unique index cannot express time. */

/** In-flight rows untouched for longer than this are treated as dead. */
export const REUSE_FRESHNESS_MS = 60 * 60 * 1000;

/** One job per requester: email, notice, audit and expiry have one owner. */
export function dedupeRequesterScope(args: {
  requesterType: "USER" | "VIEWER";
  requestedBy: string;
  linkId?: string | null | undefined;
  viewId?: string | null | undefined;
}): string {
  if (args.requesterType === "VIEWER") {
    return `VIEWER:${args.linkId}:${args.viewId}`;
  }
  return `USER:${args.requestedBy}`;
}

export type ReuseCandidate = {
  status: string;
  updatedAt: Date;
  artifactExpiresAt: Date | null;
  accessExpiresAt: Date | null;
};

export function isReusableJob(
  candidate: ReuseCandidate,
  now: Date = new Date(),
): boolean {
  if (candidate.status === "COMPLETED") {
    const artifactExpiry =
      candidate.artifactExpiresAt ?? candidate.accessExpiresAt;
    const accessExpiry = candidate.accessExpiresAt ?? artifactExpiry;
    if (!artifactExpiry || !accessExpiry) return false;
    return artifactExpiry > now && accessExpiry > now;
  }
  // CANCELLING is excluded: cancel is terminal now, so only legacy rows hold it.
  if (candidate.status === "QUEUED" || candidate.status === "RUNNING") {
    // A job whose artifact window already closed would complete expired:
    // never hand it back as live.
    const expiry = candidate.artifactExpiresAt ?? candidate.accessExpiresAt;
    if (expiry && expiry <= now) return false;
    return candidate.updatedAt.getTime() >= now.getTime() - REUSE_FRESHNESS_MS;
  }
  return false;
}

export type DedupeSlotDecision = "claim" | "reuse" | "takeover";

/** One policy for every dedupe-slot writer: a usable holder keeps the slot,
 *  a dead one loses it, and a free slot is claimed. */
export function decideDedupeSlot(
  holder: ReuseCandidate | null | undefined,
  now: Date = new Date(),
): DedupeSlotDecision {
  if (!holder) return "claim";
  return isReusableJob(holder, now) ? "reuse" : "takeover";
}
