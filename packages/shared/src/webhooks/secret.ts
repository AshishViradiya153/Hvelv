/** Browser-safe (no node:crypto); signing lives in `./verify`. */
export const WEBHOOK_SECRET_PREFIX = "whsec_";

const SECRET_RE = /^whsec_[A-Za-z0-9+/]+={0,2}$/;

/** `whsec_` + standard base64 of 24-64 bytes. */
export function isValidWebhookSecret(secret: string): boolean {
  if (!SECRET_RE.test(secret)) return false;
  const encoded = secret.slice(WEBHOOK_SECRET_PREFIX.length);
  if (encoded.length % 4 === 1) return false;
  const explicitPadding = encoded.endsWith("==")
    ? 2
    : encoded.endsWith("=")
      ? 1
      : 0;
  const bytes = Math.floor(((encoded.length - explicitPadding) * 3) / 4);
  return bytes >= 24 && bytes <= 64;
}
