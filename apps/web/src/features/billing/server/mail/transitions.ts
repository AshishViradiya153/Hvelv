import "server-only";

import type { PlanKey } from "@hvelv/stripe/catalog";

import type { PlanInterval } from "@/features/billing/server/mail/context";
import type { SubStatus } from "@/features/billing/server/types";

export type MailEvent =
  | "activated"
  | "planChanged"
  | "cancelScheduled"
  | "ended"
  | "paymentRecovered";

export type PriorSub = {
  status: SubStatus;
  plan: PlanKey | null;
  interval: PlanInterval;
  cancelAtEnd: boolean;
};

export type NextSub = {
  status: SubStatus;
  planKey: PlanKey;
  interval: PlanInterval;
  cancelAtEnd: boolean;
};

const ACTIVATION_PRIOR: SubStatus[] = ["trialing", "incomplete", "canceled"];
const ENDED_PRIOR: SubStatus[] = ["active", "past_due", "unpaid"];
const PAYMENT_RECOVERED_PRIOR: SubStatus[] = ["past_due", "unpaid"];

function isActivating(priorStatus: SubStatus, nextStatus: SubStatus): boolean {
  return nextStatus === "active" && ACTIVATION_PRIOR.includes(priorStatus);
}

export function billingChanges(
  prior: PriorSub | null | undefined,
  next: NextSub,
): MailEvent[] {
  if (!prior) return [];

  const events: MailEvent[] = [];
  const activated = isActivating(prior.status, next.status);

  if (activated) {
    events.push("activated");
  }

  if (
    !activated &&
    prior.status === "active" &&
    next.status === "active" &&
    (prior.plan !== next.planKey || prior.interval !== next.interval)
  ) {
    events.push("planChanged");
  }

  if (
    prior.status === "active" &&
    next.status === "active" &&
    !prior.cancelAtEnd &&
    next.cancelAtEnd
  ) {
    events.push("cancelScheduled");
  }

  if (next.status === "canceled" && ENDED_PRIOR.includes(prior.status)) {
    events.push("ended");
  }

  // No payment-failed mail: Stripe runs its own dunning emails; the
  // billing page surfaces the overdue state in-app instead.
  if (
    next.status === "active" &&
    PAYMENT_RECOVERED_PRIOR.includes(prior.status)
  ) {
    events.push("paymentRecovered");
  }

  return events;
}
