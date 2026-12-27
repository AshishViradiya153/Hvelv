import { formatDisplayDate } from "@hvelv/shared/lib/format";
import type { AppLocale } from "@hvelv/shared/lib/i18n/appLocales";
import { intlLocale } from "@hvelv/shared/lib/i18n/intlLocale";
import {
  isNoPlan as hasNoPlan,
  isIncompleteStatus,
  MAX_EXTRA_SEATS,
  type PlanKey,
} from "@hvelv/stripe/catalog";

import { extraSeatsForMembers } from "@/features/billing/shared/subscriptions/seatTarget";
import {
  trialTimeLeft,
  type TrialTimeLeft,
} from "@/features/billing/shared/subscriptions/trial/times.ts";
import type { SubView } from "@/features/billing/shared/types";

type SubSlice = Pick<SubView, "status">;

export function isTrialing(sub: SubSlice): boolean {
  return sub.status === "trialing";
}

/** Matches server trialEntitlements: an expired or undated trial is not free. */
export function isTrialingNow(
  sub: SubSlice & { trialEndsAt?: string | Date | null | undefined },
): boolean {
  if (!isTrialing(sub)) return false;
  const endsAt =
    sub.trialEndsAt instanceof Date
      ? sub.trialEndsAt.getTime()
      : sub.trialEndsAt
        ? new Date(sub.trialEndsAt).getTime()
        : NaN;
  return Number.isFinite(endsAt) && endsAt > Date.now();
}

/** A reduction targets a strictly lower non-negative extra-seat quantity. */
export function clampReductionTarget(
  target: number,
  currentExtra: number,
): number {
  if (!Number.isFinite(target)) return 0;
  return Math.min(
    Math.max(0, Math.floor(target)),
    Math.max(0, Math.floor(currentExtra) - 1),
  );
}

export function isTrialEnded(
  sub: SubSlice & {
    stripeSubId?: string | null | undefined;
    trialEndsAt?: string | null | undefined;
  },
): boolean {
  return sub.status === "canceled" && Boolean(sub.trialEndsAt);
}

export function isPaidEnded(
  sub: SubSlice & {
    stripeSubId?: string | null | undefined;
    trialEndsAt?: string | null | undefined;
  },
): boolean {
  return (
    sub.status === "canceled" && Boolean(sub.stripeSubId) && !sub.trialEndsAt
  );
}

export function isActive(sub: SubSlice): boolean {
  return sub.status === "active";
}

type PlanRef = {
  planKey?: PlanKey | null | undefined;
  plan?: PlanKey | null | undefined;
};

function resolvePlan(sub: PlanRef): PlanKey | null {
  if (sub.planKey !== undefined) return sub.planKey;
  if (sub.plan !== undefined) return sub.plan;
  return null;
}

/** Normalize `plan`/`planKey` shapes; the rule lives in `@hvelv/stripe`. */
export function isNoPlan(
  sub: (SubSlice & PlanRef) | null | undefined,
): boolean {
  if (sub == null) return true;
  return hasNoPlan({ status: sub.status, planKey: resolvePlan(sub) });
}

export function canStartCheckout(
  sub: (Pick<SubView, "status" | "stripeSubId"> & PlanRef) | null,
): boolean {
  if (!sub) return true;
  return isIncompleteStatus(sub.status) || sub.status === "canceled";
}

export function isTrialFlow(
  sub: SubSlice & { stripeSubId?: string | null | undefined },
): boolean {
  return isTrialing(sub) || isTrialEnded(sub);
}

export function showSummary(
  sub: SubSlice & { stripeSubId?: string | null | undefined },
): boolean {
  if (isNoPlan(sub)) return false;
  return (
    isTrialing(sub) || isActive(sub) || isTrialEnded(sub) || isPaidEnded(sub)
  );
}

export function canUpdatePlan(
  sub: Pick<SubView, "status" | "stripeSubId" | "cancelAtEnd"> | null,
): boolean {
  return (
    sub != null &&
    Boolean(sub.stripeSubId) &&
    !sub.cancelAtEnd &&
    (isActive(sub) || isTrialing(sub))
  );
}

export function trialNeedsCard(
  sub: SubSlice | null,
  hasPaymentMethod: boolean | null,
): boolean {
  return sub != null && isTrialing(sub) && hasPaymentMethod === false;
}

export function trialHasCard(
  sub: SubSlice | null,
  hasPaymentMethod: boolean | null,
): boolean {
  return sub != null && isTrialing(sub) && hasPaymentMethod === true;
}

export function trialWillCancel(
  sub: (SubSlice & Pick<SubView, "cancelAtEnd">) | null,
): boolean {
  return sub != null && isTrialing(sub) && sub.cancelAtEnd;
}

export function planIntent(
  sub: Pick<SubView, "status" | "stripeSubId" | "cancelAtEnd"> | null,
): "subscribe" | "update" {
  return canUpdatePlan(sub) ? "update" : "subscribe";
}

export function canConvertToYearly(
  sub: Pick<
    SubView,
    "status" | "stripeSubId" | "interval" | "planKey" | "cancelAtEnd"
  > | null,
): boolean {
  if (!sub?.stripeSubId) return false;
  if (!isActive(sub) && !isTrialing(sub)) return false;
  if (sub.cancelAtEnd) return false;
  return sub.interval === "month" && sub.planKey != null;
}

export function canOpenPlan(sub: SubView | null): sub is SubView {
  return (
    sub !== null &&
    !isNoPlan(sub) &&
    (canStartCheckout(sub) || canUpdatePlan(sub))
  );
}

export function isSamePlan(
  sub: Pick<SubView, "planKey" | "interval">,
  planKey: SubView["planKey"],
  interval: SubView["interval"],
): boolean {
  return sub.planKey === planKey && sub.interval === interval;
}

export function formatDateLong(
  iso: string,
  locale: AppLocale,
  timeZone = "UTC",
): string {
  return formatDisplayDate(iso, {
    locale: intlLocale(locale),
    timeZone,
    month: "long",
  });
}

export function formatDateWithoutYear(
  iso: string,
  locale: AppLocale,
  timeZone = "UTC",
): string {
  return formatDisplayDate(iso, {
    locale: intlLocale(locale),
    timeZone,
    year: false,
  });
}

type StatusLine = {
  kind: "trial_ends" | "trial_ended" | "renews";
  date: string;
  timeLeft?: string | null | undefined;
  urgent?: boolean | undefined;
};

type StatusLineMsgs = {
  formatTrialTimeLeft: (left: TrialTimeLeft) => string;
};

export function statusLine(
  subscription: SubView,
  locale: AppLocale,
  messages: StatusLineMsgs,
  timeZone = "UTC",
): StatusLine | null {
  if (isTrialing(subscription) && subscription.trialEndsAt) {
    const endsAt = new Date(subscription.trialEndsAt);
    const remaining = trialTimeLeft(endsAt);

    return {
      kind: "trial_ends",
      date: formatDateLong(subscription.trialEndsAt, locale, timeZone),
      timeLeft: remaining ? messages.formatTrialTimeLeft(remaining) : null,
      urgent: remaining?.unit === "hour",
    };
  }

  if (isTrialEnded(subscription) && subscription.trialEndsAt) {
    return {
      kind: "trial_ended",
      date: formatDateLong(subscription.trialEndsAt, locale, timeZone),
    };
  }

  if (isActive(subscription) && subscription.periodEnd) {
    return {
      kind: "renews",
      date: formatDateLong(subscription.periodEnd, locale, timeZone),
    };
  }

  return null;
}

export function extraSeats(sub: Pick<SubView, "seats" | "included">): number {
  return Math.max(0, sub.seats - sub.included);
}

type SeatBounds = {
  extra: number;
  min: number;
  max: number;
};

export function seatBounds(
  sub: Pick<SubView, "seats" | "included">,
): SeatBounds {
  const extra = extraSeats(sub);

  return {
    extra,
    min: Math.min(extra + 1, MAX_EXTRA_SEATS),
    max: MAX_EXTRA_SEATS,
  };
}

export function seatsDelta(
  targetExtra: number,
  sub: Pick<SubView, "seats" | "included">,
): number {
  return Math.max(0, targetExtra - extraSeats(sub));
}

export function totalUsers(included: number, extra: number): number {
  return included + extra;
}

export function isPayDue(
  sub: Pick<SubView, "status"> | null | undefined,
): boolean {
  return sub?.status === "past_due" || sub?.status === "unpaid";
}

export function clampSeatQty(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.floor(value)));
}

/** Lowest extra-seat count live member usage allows. */
export function minExtraSeats(
  sub: Pick<SubView, "included" | "members">,
): number {
  return extraSeatsForMembers(sub.included, sub.members ?? 0);
}
export function canAddSeat(
  sub:
    Pick<SubView, "status" | "stripeSubId" | "cancelAtEnd"> | null | undefined,
): boolean {
  if (!sub?.stripeSubId || sub.cancelAtEnd) return false;
  return isActive(sub) || isTrialing(sub);
}
