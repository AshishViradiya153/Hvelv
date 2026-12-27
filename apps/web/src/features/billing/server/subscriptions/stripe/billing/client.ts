/* @license Enterprise */

import "server-only";

import type Stripe from "stripe";

import {
  catalogStripeMode,
  createStripeClient,
  type StripeMode,
} from "@hvelv/stripe";

import {
  isBillingEnabled,
  isValidStripeServerKey,
  rejectsProductionKey,
} from "@/features/billing/server/billingEnabled";
import { ApiError } from "@/lib/api/errors";
import { env } from "@/lib/env";
import { getAppOrigin } from "@/lib/env/envAccessors";

/** Non-null env.STRIPE_SECRET_KEY; only valid after isBillingEnabled() returns true. */
function requireStripeSecretKey(): string {
  const key = env.STRIPE_SECRET_KEY;
  if (!isValidStripeServerKey(key)) throw new Error("Stripe is not enabled");
  return key;
}

export function billingSettingsUrl(slug: string, query?: string): string {
  const base = `${getAppOrigin()}/organization/${slug}/settings/billing`;
  return query ? `${base}?${query}` : base;
}

let stripeClient: Stripe | null = null;

function stripeKeyMode(apiKey: string): StripeMode {
  if (!isValidStripeServerKey(apiKey)) {
    throw new ApiError({
      code: "internal_server_error",
      message:
        "STRIPE_SECRET_KEY must be a secret (sk_) or restricted (rk_) key. Publishable keys never belong on the server.",
    });
  }
  if (apiKey.startsWith("sk_live_") || apiKey.startsWith("rk_live_")) {
    return "live";
  }
  return "test";
}

function assertKeyMatchesCatalogMode(apiKey: string): void {
  const keyMode = stripeKeyMode(apiKey);
  if (keyMode !== catalogStripeMode) {
    throw new ApiError({
      code: "internal_server_error",
      message: `Stripe key is ${keyMode} but the committed catalog is ${catalogStripeMode}. Regenerate the catalog for ${keyMode} mode.`,
    });
  }
}

/** Fail fast without ever including the key value in errors or logs. */
function assertProductionKeyPolicy(): void {
  if (
    !rejectsProductionKey({
      nodeEnv: env.NODE_ENV,
      key: env.STRIPE_SECRET_KEY,
      allowSecretKey: env.ALLOW_STRIPE_SECRET_KEY,
    })
  ) {
    return;
  }

  throw new ApiError({
    code: "internal_server_error",
    message:
      "STRIPE_SECRET_KEY is a secret key (sk_) in production. Use a restricted key (rk_live_...) or set ALLOW_STRIPE_SECRET_KEY=true as an explicit escape hatch. See apps/web/.env.example for the least-privilege key setup. Never log the key value.",
  });
}

export function getStripeClient(options?: {
  timeout?: number;
  maxNetworkRetries?: number;
}): Stripe {
  assertProductionKeyPolicy();

  if (!isBillingEnabled()) {
    throw new ApiError({
      code: "internal_server_error",
      message: "Billing is not enabled",
    });
  }

  const stripeSecretKey = requireStripeSecretKey();
  if (options) {
    // Short-lived, uncached client for calls made while holding a DB lock.
    assertKeyMatchesCatalogMode(stripeSecretKey);
    return createStripeClient({ apiKey: stripeSecretKey, ...options });
  }
  if (!stripeClient) {
    assertKeyMatchesCatalogMode(stripeSecretKey);
    stripeClient = createStripeClient({ apiKey: stripeSecretKey });
  }

  return stripeClient;
}
