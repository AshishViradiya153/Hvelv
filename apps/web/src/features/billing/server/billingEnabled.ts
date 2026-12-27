import "server-only";

import { catalogStripeMode } from "@hvelv/stripe/catalog";

import { env } from "@/lib/env";

const STRIPE_SERVER_KEY_RE = /^(?:sk|rk)_(?:test|live)_[A-Za-z0-9]+$/;

const warnedOnce = new Set<string>();

/** Type-only warnings: never interpolate a key value, even a rejected one. */
function warnOnce(id: string, message: string): void {
  if (warnedOnce.has(id)) return;
  warnedOnce.add(id);
  console.warn(message);
}

export type StripeKeyPolicyInput = {
  nodeEnv: "development" | "test" | "production" | undefined;
  key: string | null | undefined;
  allowSecretKey: boolean | undefined;
};

/** Regex-only shape check (sk_/rk_ test|live); prod policy in rejectsProductionKey. */
export function isValidStripeServerKey(
  key: string | null | undefined,
): key is string {
  return typeof key === "string" && STRIPE_SERVER_KEY_RE.test(key);
}

/** Production requires a restricted key unless ALLOW_STRIPE_SECRET_KEY is true. */
export function rejectsProductionKey({
  nodeEnv,
  key,
  allowSecretKey,
}: StripeKeyPolicyInput): boolean {
  return (
    nodeEnv === "production" &&
    typeof key === "string" &&
    key.startsWith("sk_") &&
    allowSecretKey !== true
  );
}

/** Billing UI stays off for a key the server would reject; never logs values. */
export function isBillingEnabled(): boolean {
  const key = env.STRIPE_SECRET_KEY;
  if (!isValidStripeServerKey(key)) return false;

  const policy: StripeKeyPolicyInput = {
    nodeEnv: env.NODE_ENV,
    key,
    allowSecretKey: env.ALLOW_STRIPE_SECRET_KEY,
  };

  // Key/catalog mode mismatch must keep billing UI off: every Stripe call
  // would throw, but a healthy-looking billing page would invite payments
  // that all fail. Regenerate the catalog for this key's mode to re-enable.
  const keyMode =
    key.startsWith("sk_live_") || key.startsWith("rk_live_") ? "live" : "test";
  if (keyMode !== catalogStripeMode) {
    warnOnce(
      "catalog-mode-mismatch",
      `[billing] Stripe key is ${keyMode} but the committed catalog is ${catalogStripeMode}; billing is disabled. Regenerate the catalog for ${keyMode} mode.`,
    );
    return false;
  }

  if (rejectsProductionKey(policy)) {
    warnOnce(
      "production-secret-key",
      "[billing] STRIPE_SECRET_KEY is a secret key (sk_) in production; billing is disabled. Use a restricted key (rk_) or set ALLOW_STRIPE_SECRET_KEY=true. See apps/web/.env.example. Key values are never logged.",
    );
    return false;
  }

  if (env.NODE_ENV !== "production" && key.startsWith("sk_")) {
    warnOnce(
      "non-production-secret-key",
      "[billing] STRIPE_SECRET_KEY is a secret key (sk_) outside production; prefer a restricted key (rk_). Key values are never logged.",
    );
  }

  return true;
}
