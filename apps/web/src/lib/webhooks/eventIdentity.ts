import "server-only";

import crypto from "node:crypto";

import { createId } from "@hvelv/db/schema";

import { defined } from "@/lib/defined";

/** UUIDv7 at the event time; receivers dedupe on deliveryId. */
export function newEventId(now: Date = new Date()): string {
  return createId(now);
}
/** UUIDv8 (custom, SHA-256 based): same seed, same id. For one-shot events
 *  where a task retry must not mint a fresh event. */
export function deterministicUuid(seed: string): string {
  const bytes = Buffer.from(
    crypto.createHash("sha256").update(seed, "utf8").digest().subarray(0, 16),
  );
  // Version 8 (custom) + variant 0b10, so Postgres uuid columns accept it.
  bytes[6] = (defined(bytes[6]) & 0x0f) | 0x80;
  bytes[8] = (defined(bytes[8]) & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** Deterministic per (event, endpoint): a relay that fans out twice (crash before
 *  markRelayed, sweeper overlap) still produces one Idempotency-Key. */
export function deliveryIdForEvent(eventId: string, webhookId: string): string {
  const digest = crypto
    .createHash("sha256")
    .update(`v1|${eventId}|${webhookId}`, "utf8")
    .digest("hex");
  return `spwh_${digest.slice(0, 24)}`;
}
