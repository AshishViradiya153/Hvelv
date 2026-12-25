export const WEBHOOK_DELIVERY_STATUSES = [
  "pending",
  "running",
  "retrying",
  "paused",
  "succeeded",
  "failed",
] as const;

/** Statuses a claim may steal from (pending/retrying, or stale running). */
export const WEBHOOK_CLAIMED_STATUSES: readonly WebhookDeliveryStatus[] = [
  "pending",
  "retrying",
  "running",
];

/** Statuses a fresh run may claim immediately. */
export const WEBHOOK_RUNNABLE_STATUSES: readonly WebhookDeliveryStatus[] = [
  "pending",
  "retrying",
];

export type WebhookDeliveryStatus = (typeof WEBHOOK_DELIVERY_STATUSES)[number];

const STATUS_SET: ReadonlySet<string> = new Set(WEBHOOK_DELIVERY_STATUSES);

function isWebhookDeliveryStatus(
  value: string,
): value is WebhookDeliveryStatus {
  return STATUS_SET.has(value);
}

/** DB values are constrained by a CHECK; unknown text is treated as pending. */
export function toWebhookDeliveryStatus(value: string): WebhookDeliveryStatus {
  return isWebhookDeliveryStatus(value) ? value : "pending";
}
