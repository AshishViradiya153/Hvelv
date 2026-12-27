/** Pure state-machine decisions of the bulk ZIP worker. The worker keeps the
 *  DB I/O; these functions keep the decisions testable in isolation. */

/** Statuses claimable on any attempt. */
const CLAIMABLE_STATUSES = ["QUEUED", "FAILED"] as const;

type ClaimPolicy = {
  statuses: readonly ["QUEUED", "FAILED"];
  /** A RUNNING row untouched for the lease can be taken over. */
  takeStaleRunning: boolean;
  /** A RUNNING row owned by this run can be resumed. */
  ownedRunId: string | null;
};

/** What the claim CAS may take over. A retry may also take a stale RUNNING
 *  row or one it already owns; a first attempt only takes queued/failed work. */
export function claimPolicy(args: {
  isRetry: boolean;
  runId: string;
}): ClaimPolicy {
  return {
    statuses: CLAIMABLE_STATUSES,
    takeStaleRunning: args.isRetry,
    ownedRunId: args.isRetry ? args.runId : null,
  };
}

/** A retried attempt replays the ready side effects only for an already
 *  COMPLETED job; anything else re-enters the claim path. */
export function retrySeesCompletedJob(
  status: string | null | undefined,
): boolean {
  return status === "COMPLETED";
}

type RetryReadyEmailDecision = "none" | "already-sent" | "send";

/** Which ready-email action a retry takes for a terminal job: only a live,
 *  unrevoked artifact that was never emailed is worth sending. */
export function retryReadyEmailDecision(args: {
  status: string;
  emailTo: string | null;
  emailOptIn: boolean | null | undefined;
  readyNotifiedAt: Date | null;
  revokedAt: Date | null;
  expiry: Date | null;
  now: number;
}): RetryReadyEmailDecision {
  if (
    args.status !== "COMPLETED" ||
    !args.emailTo ||
    args.emailOptIn === false
  ) {
    return "none";
  }
  if (args.revokedAt) return "none";
  if (args.expiry && args.expiry.getTime() <= args.now) return "none";
  return args.readyNotifiedAt ? "already-sent" : "send";
}

/** True while an export can still be served: the access gate refuses a row
 *  once either the artifact or the access window has closed. A row with no
 *  window at all is not judged here (legacy fallback). */
export function artifactStillServable(args: {
  artifactExpiresAt: Date | null | undefined;
  accessExpiresAt: Date | null | undefined;
  now: number;
}): boolean {
  const artifact = args.artifactExpiresAt ?? args.accessExpiresAt ?? null;
  if (!artifact) return true;
  const access = args.accessExpiresAt ?? artifact;
  return artifact.getTime() > args.now && access.getTime() > args.now;
}

/** The post-build ready email goes out only for a live artifact that was
 *  never announced as ready or failed. */
export function readyEmailDueAfterBuild(args: {
  emailTo: string | null;
  emailOptIn: boolean | null | undefined;
  artifactExpiresAt: Date;
  readyNotifiedAt: Date | null;
  failureNotifiedAt: Date | null;
  now: number;
}): boolean {
  return Boolean(
    args.emailTo &&
    args.emailOptIn !== false &&
    args.artifactExpiresAt.getTime() > args.now &&
    !args.readyNotifiedAt &&
    !args.failureNotifiedAt,
  );
}

/** CAS outcome after the upload: no row flipped means the job was cancelled,
 *  revoked or expired while finishing, so the uploaded object is an orphan. */
export function completionOutcome(
  completedRows: number,
): "persisted" | "orphaned" {
  return completedRows > 0 ? "persisted" : "orphaned";
}

/** Statuses the terminal CAS may flip. A cancel during the build must end in
 *  CANCELLED, never stay in CANCELLING (the concurrency slot would leak). */
export function terminalMarkStatuses(
  cancelled: boolean,
): readonly ("RUNNING" | "CANCELLING")[] {
  return cancelled ? ["RUNNING", "CANCELLING"] : ["RUNNING"];
}

type FailureFollowUp = {
  markStatus: "CANCELLED" | "FAILED";
  recordAudit: boolean;
  sendFailureEmail: boolean;
  emitFailureNotice: boolean;
};

/** Everything the catch branch decides after the terminal CAS: a retry that
 *  can still succeed stays silent, because announcing failure now would
 *  contradict the eventual result and suppress the ready email. */
export function failureFollowUp(args: {
  cancelled: boolean;
  isFinalAttempt: boolean;
  markedTerminal: boolean;
  emailTo: string | null;
  emailOptIn: boolean | null | undefined;
  failureNotifiedAt: Date | null;
}): FailureFollowUp {
  if (args.cancelled) {
    // The cancel audit is written even when the CAS lost the row.
    return {
      markStatus: "CANCELLED",
      recordAudit: true,
      sendFailureEmail: false,
      emitFailureNotice: false,
    };
  }
  return {
    markStatus: "FAILED",
    recordAudit: args.markedTerminal,
    sendFailureEmail:
      args.isFinalAttempt &&
      args.markedTerminal &&
      Boolean(args.emailTo) &&
      args.emailOptIn !== false &&
      !args.failureNotifiedAt,
    emitFailureNotice: args.isFinalAttempt && args.markedTerminal,
  };
}
