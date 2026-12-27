import "server-only";

import crypto from "node:crypto";

import { isValidWebhookSecret, WEBHOOK_SECRET_PREFIX } from "./secret.js";

export { isValidWebhookSecret } from "./secret.js";

/** Standard Webhooks (as used by Svix): HMAC-SHA256 of `id.timestamp.body`,
 *  keyed with the base64-decoded `whsec_` secret; one `v1,` token per active secret. */
export const WEBHOOK_TOLERANCE_SECONDS = 300;

export const WEBHOOK_HEADERS = {
  ID: "webhook-id",
  TIMESTAMP: "webhook-timestamp",
  SIGNATURE: "webhook-signature",
  VERSION: "Hvelv-Webhook-Version",
} as const;

export function generateWebhookSecret(): string {
  return `${WEBHOOK_SECRET_PREFIX}${crypto.randomBytes(32).toString("base64")}`;
}

/** HMAC key: the base64-decoded part after `whsec_`. */
function webhookSigningKey(secret: string): Buffer {
  const trimmed = secret.trim();
  if (!isValidWebhookSecret(trimmed)) {
    throw new Error(
      "Webhook secret invalid: secret must be whsec_ + base64 of 24-64 bytes",
    );
  }
  return Buffer.from(trimmed.slice(WEBHOOK_SECRET_PREFIX.length), "base64");
}

function webhookDigest(args: {
  secret: string;
  id: string;
  timestampSeconds: number | string;
  rawBody: string;
}): Buffer {
  return crypto
    .createHmac("sha256", webhookSigningKey(args.secret))
    .update(`${args.id}.${args.timestampSeconds}.${args.rawBody}`)
    .digest();
}

/** One `v1,<base64>` token. */
export function signWebhook(args: {
  secret: string;
  id: string;
  timestampSeconds: number | string;
  rawBody: string;
}): string {
  return `v1,${webhookDigest(args).toString("base64")}`;
}
