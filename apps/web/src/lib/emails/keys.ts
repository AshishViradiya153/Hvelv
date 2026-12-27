import { appDigest } from "@/features/auth/server/utils/signing";

/** HMAC anchor for PII/secret-derived idempotency keys. Low-entropy inputs
 * (emails, OTPs, short answers) must never be plain SHA-256: anyone with
 * the key (Resend/request logs) could brute-force them offline. */
export function hashEmailAnchor(value: string): string {
  return appDigest("hvelv-email-anchor:v1", value.trim().toLowerCase()).slice(
    0,
    43,
  );
}

/** Deterministic, bounded key for one logical send; retries reuse the same value. */
export function emailKey(
  prefix: string,
  ...parts: Array<string | number | null | undefined>
): string {
  // JSON encoding: colon-joining is ambiguous (timestamps contain colons).
  const joined = JSON.stringify(
    parts.map((part) => (part == null ? "" : String(part))),
  );
  const raw = `${prefix}:${joined}`;
  return raw.length <= 256 ? raw : `${prefix}:${hashEmailAnchor(raw)}`;
}
