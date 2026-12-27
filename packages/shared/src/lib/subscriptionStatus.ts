/** Stripe subscription statuses: one list for the DB enum and the Stripe mapping. */
export const SUB_STATUS_VALUES = [
  "incomplete",
  "incomplete_expired",
  "trialing",
  "active",
  "past_due",
  "canceled",
  "unpaid",
  "paused",
] as const;

export type SubStatus = (typeof SUB_STATUS_VALUES)[number];
