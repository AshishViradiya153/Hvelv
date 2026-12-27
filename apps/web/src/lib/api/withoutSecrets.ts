/** One-time credentials that must never sit in the 24h idempotency cache. */
const SECRET_FIELDS = new Set([
  "secret",
  "clientsecret",
  "privatekey",
  "password",
  "token",
  "accesstoken",
  "refreshtoken",
  "idtoken",
  "sessiontoken",
  "apitoken",
  "apikey",
  "assettoken",
  "viewassettoken",
  "secretkey",
  "webhooksecret",
  "signingsecret",
  "downloadurl",
  "signedurl",
  "presignedurl",
  "authorization",
  "setcookie",
  "recoverycodes",
  "credential",
  "bearer",
  "cookie",
]);

/** `client_secret`, `client-secret`, and `clientSecret` all normalize alike. */
function canonicalKey(key: string): string {
  return key.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/** Segment rules catch credential names the exact set misses; over-redaction is safe (never replayed). */
function isSecretField(canonical: string): boolean {
  if (SECRET_FIELDS.has(canonical)) return true;
  if (canonical.endsWith("secret")) return true;
  if (canonical.startsWith("secretaccesskey")) return true;
  if (canonical.endsWith("signingkey")) return true;
  if (canonical.endsWith("encryptionkey")) return true;
  if (canonical === "jwt" || canonical === "credentials") return true;
  if (canonical === "recoverycode" || canonical === "recoverycodes") {
    return true;
  }
  return (
    canonical.endsWith("hash") &&
    /(password|token|key|secret|invite|credential)/.test(canonical)
  );
}

/** Fail safe: walk well past the envelopes we ship today. */
const MAX_DEPTH = 20;

/** Copy of a JSON body with one-time credential fields removed. */
export function withoutSecrets(body: unknown): {
  body: unknown;
  redacted: boolean;
} {
  let redacted = false;
  const walk = (value: unknown, depth: number): unknown => {
    if (depth > MAX_DEPTH) {
      redacted = true;
      return null;
    }
    if (value === null || typeof value !== "object") {
      return value;
    }
    if (Array.isArray(value)) return value.map((item) => walk(item, depth + 1));
    const out: Record<string, unknown> = {};
    for (const [key, field] of Object.entries(value)) {
      if (isSecretField(canonicalKey(key))) {
        redacted = true;
        continue;
      }
      out[key] = walk(field, depth + 1);
    }
    return out;
  };
  return { body: walk(body, 0), redacted };
}
