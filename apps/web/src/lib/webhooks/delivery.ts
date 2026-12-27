import "server-only";

import { toWebhookDeliveryStatus } from "@hvelv/shared/webhooks/status";

import { dec, enc } from "@/lib/crypto/encrypt";

export function sealPreview(preview: string | null): string | null {
  return preview ? enc(preview) : preview;
}

/** An unreadable preview is shown as absent, never as ciphertext. */
function openPreview(stored: string | null): string | null {
  if (!stored) return stored;
  try {
    return dec(stored);
  } catch {
    return null;
  }
}

export type DeliveryRow = {
  id?: string | undefined;
  deliveryId: string;
  eventId: string | null;
  eventName: string;
  status: string;
  lastHttpStatus: number | null;
  lastError: string | null;
  requestBodyPreview: string | null;
  responsePreview: string | null;
  requestBodySha256: string | null;
  responseBodySha256: string | null;
  targetUrl: string | null;
  createdAt: Date;
};

/** The one delivery shape, served by both the dashboard and v1. */
export type Delivery = ReturnType<typeof toDelivery>;

export function openDeliveryPreview(stored: string | null): string | null {
  return openPreview(stored);
}

export function toDelivery(row: DeliveryRow) {
  return {
    /** Public delivery id; equals the `webhook-id` header. */
    id: row.deliveryId,
    eventId: row.eventId,
    eventName: row.eventName,
    status: toWebhookDeliveryStatus(row.status),
    httpStatus: row.lastHttpStatus,
    error: row.lastError,
    createdAt: row.createdAt.toISOString(),
    requestBodyPreview: openPreview(row.requestBodyPreview),
    responsePreview: openPreview(row.responsePreview),
    requestBodySha256: row.requestBodySha256,
    responseBodySha256: row.responseBodySha256,
    targetUrl: row.targetUrl,
  };
}
