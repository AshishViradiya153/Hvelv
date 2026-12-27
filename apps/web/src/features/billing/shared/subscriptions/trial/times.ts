import { TRIAL_RETENTION_DAYS } from "@hvelv/shared/lib/billing";

export { TRIAL_RETENTION_DAYS };

export const TRIAL_REMINDER_MAX_HOURS = 30;

const MS_DAY = 24 * 60 * 60 * 1000;
const MS_HOUR = 60 * 60 * 1000;

export type TrialTimeLeft =
  { unit: "day"; value: number } | { unit: "hour"; value: number };

export function trialTimeLeft(
  endsAt: Date,
  now = new Date(),
): TrialTimeLeft | null {
  const msLeft = endsAt.getTime() - now.getTime();
  if (!Number.isFinite(msLeft) || msLeft <= 0) return null;

  const days = Math.floor(msLeft / MS_DAY);
  if (days >= 1) {
    return { unit: "day", value: days };
  }

  const hours = Math.max(1, Math.ceil(msLeft / MS_HOUR));
  return { unit: "hour", value: hours };
}

/** Whether a trial is within the final days (hours always count). */
export function isTrialEndingSoon(
  left: TrialTimeLeft | null,
  withinDays = 6,
): left is TrialTimeLeft {
  return left !== null && (left.unit === "hour" || left.value <= withinDays);
}
