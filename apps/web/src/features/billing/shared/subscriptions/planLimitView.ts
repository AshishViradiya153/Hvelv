import type { PlanIntent, SubView } from "@/features/billing/shared/types";

import { canOpenPlan, planIntent } from "./subscriptionView.ts";

/** A loaded "no usable plan action" state still renders the plan picker. */
const PLAN_PICKER_FALLBACK_SUB: SubView = {
  status: "incomplete",
  planKey: null,
  trialEndsAt: null,
  periodEnd: null,
  interval: "month",
  currency: "usd",
  stripeCustomerId: null,
  stripeSubId: null,
  cancelAtEnd: false,
  seats: 1,
  included: 1,
  accessDeniedAt: null,
  suspendedAt: null,
};

/** Neutral picker context; keeps the real currency and interval. */
function neutralPickerSub(subscription: SubView | null): SubView {
  return {
    ...PLAN_PICKER_FALLBACK_SUB,
    interval: subscription?.interval ?? PLAN_PICKER_FALLBACK_SUB.interval,
    currency: subscription?.currency ?? PLAN_PICKER_FALLBACK_SUB.currency,
  };
}

export type PlanLimitView =
  | { kind: "loading" }
  | { kind: "plans"; subscription: SubView; intent: PlanIntent };

type PlanLimitViewInput = {
  open: boolean;
  subIsPending: boolean;
  subscription: SubView | null;
};

/** Only a pending query loads; every settled state renders the picker. */
export function resolvePlanLimitView({
  open,
  subIsPending,
  subscription,
}: PlanLimitViewInput): PlanLimitView {
  if (open && subIsPending) return { kind: "loading" };
  if (canOpenPlan(subscription)) {
    return {
      kind: "plans",
      subscription,
      intent: planIntent(subscription),
    };
  }
  return {
    kind: "plans",
    subscription: neutralPickerSub(subscription),
    intent: "subscribe",
  };
}
