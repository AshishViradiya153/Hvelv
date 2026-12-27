import "server-only";

import { normalizeWebhookHeaders } from "@hvelv/shared/webhooks/delivery-options";
import { isValidWebhookSecret } from "@hvelv/shared/webhooks/secret";

import { decSecretStrict } from "@/lib/crypto/encrypt";
import { openHeaders } from "@/lib/webhooks/customHeaders";

/** How long the previous secret keeps signing after a rotation. */
export const WEBHOOK_SECRET_OVERLAP_MS = 24 * 60 * 60 * 1000;

export type StoredEndpointKeys = {
  secret: string | null;
  previousSecret: string | null;
  secretRotatedAt: Date | null;
  customHeaders: Record<string, string> | null;
};

/** Throws on a corrupt or missing secret. */
export function openSigningKeys(endpoint: StoredEndpointKeys): {
  secret: string;
  previousSecrets: string[];
  customHeaders: Record<string, string> | null;
} {
  const secret = endpoint.secret ? decSecretStrict(endpoint.secret) : "";
  if (!isValidWebhookSecret(secret)) {
    throw new Error("webhook secret is missing or not a whsec_ secret");
  }
  return {
    secret,
    previousSecrets: endpoint.previousSecret
      ? validPreviousSecrets(endpoint.previousSecret)
      : [],
    // Revalidate at dispatch: stored rows predating the reserved list (or
    // seeded directly) must not smuggle system headers past creation checks.
    customHeaders: normalizeWebhookHeaders(openHeaders(endpoint.customHeaders)),
  };
}

// Previous secrets are packed as JSON arrays of {s,exp}; each entry carries
// its own expiry. Malformed entries drop.
function validPreviousSecrets(stored: string): string[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(stored);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const now = Date.now();
  const secrets: string[] = [];
  for (const entry of parsed) {
    if (
      entry === null ||
      typeof entry !== "object" ||
      typeof (entry as { s?: unknown }).s !== "string" ||
      typeof (entry as { exp?: unknown }).exp !== "number"
    ) {
      continue;
    }
    const encrypted = (entry as { s: string }).s;
    if ((entry as { exp: number }).exp <= now) continue;
    try {
      const previous = decSecretStrict(encrypted);
      if (isValidWebhookSecret(previous)) secrets.push(previous);
    } catch (error) {
      console.error("[webhooks] failed to open previous signing secret", error);
    }
  }
  return secrets;
}
