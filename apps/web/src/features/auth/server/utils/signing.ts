import "server-only";

import { createHmac } from "node:crypto";

import { appSecret, scopedSecret } from "@/lib/crypto/scopedSecret";

export { scopedSecret } from "@/lib/crypto/scopedSecret";

/** A keyed digest of a value, scoped to one purpose. */
export function appDigest(domain: string, value: string): string {
  return createHmac("sha256", scopedSecret(domain)).update(value).digest("hex");
}

/** HMAC of one-shot tokens (invites, previews, view access). */
export function hashToken(token: string): string {
  return createHmac("sha256", appSecret()).update(token).digest("hex");
}
