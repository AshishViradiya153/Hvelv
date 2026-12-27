import "server-only";

import { addDays } from "date-fns";

import {
  TRIAL_REMINDER_MAX_HOURS,
  TRIAL_RETENTION_DAYS,
} from "@/features/billing/shared/subscriptions/trial/times.ts";

export { TRIAL_REMINDER_MAX_HOURS, TRIAL_RETENTION_DAYS };

export const clearTrialLifecycleFields = {
  retentionEndsAt: null,
  retentionWarningMailAt: null,
} as const;

export function retentionEndsAtFrom(
  canceledAt: Date,
  retentionDays = TRIAL_RETENTION_DAYS,
): Date {
  return addDays(canceledAt, retentionDays);
}

export function resolveRetentionEndsAt(sub: {
  retentionEndsAt: Date | null;
  canceledAt: Date | null;
  trialEndsAt?: Date | null | undefined;
}): Date | null {
  // Ended-trial rows in unpaid/paused/incomplete_expired may have neither
  // stamp; anchor retention on the trial end itself.
  return (
    sub.retentionEndsAt ??
    (sub.canceledAt
      ? retentionEndsAtFrom(sub.canceledAt)
      : sub.trialEndsAt
        ? retentionEndsAtFrom(sub.trialEndsAt)
        : null)
  );
}

/** Trialing keeps the snapshot end; canceled-from-trial keeps the purge marker; others clear it. */
export function resolveTrialEndsAt(opts: {
  nextStatus:
    | "trialing"
    | "canceled"
    | "active"
    | "past_due"
    | "unpaid"
    | "paused"
    | "incomplete"
    | "incomplete_expired";
  priorStatus: string | undefined;
  snapshotTrialEndsAt: Date | null;
  existingTrialEndsAt: Date | null | undefined;
}): Date | null {
  const { nextStatus, priorStatus, snapshotTrialEndsAt, existingTrialEndsAt } =
    opts;

  if (nextStatus === "trialing") {
    return snapshotTrialEndsAt;
  }

  if (
    nextStatus === "canceled" &&
    (priorStatus === "trialing" || Boolean(existingTrialEndsAt))
  ) {
    return existingTrialEndsAt ?? snapshotTrialEndsAt;
  }

  // Just-converted past_due/unpaid/incomplete keeps the trial end: clearing
  // it on trialing→incomplete would let canStartTrial grant a fresh trial
  // forever by lapsing each one unpaid.
  if (
    (nextStatus === "past_due" ||
      nextStatus === "unpaid" ||
      nextStatus === "incomplete" ||
      nextStatus === "incomplete_expired") &&
    (priorStatus === "trialing" || Boolean(existingTrialEndsAt))
  ) {
    return existingTrialEndsAt ?? snapshotTrialEndsAt;
  }

  return null;
}
