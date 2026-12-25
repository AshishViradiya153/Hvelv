import { z } from "zod";

const optionalString = z.string().trim().min(1).optional();

/** Optional secrets must be >= 32 chars when set. */
const optionalSecret = z
  .string()
  .trim()
  .min(32, "expected at least 32 characters")
  .optional();
const requiredSecret = z
  .string()
  .min(32, "must be at least 32 characters (openssl rand -base64 32)");

/** "true"/"1" → true; "false"/"0" → false; absent/empty → undefined. */
const boolFromEnv = z
  .enum(["true", "false", "1", "0"])
  .transform((value) => value === "true" || value === "1");

const optionalBool = boolFromEnv.optional();
const optionalNumber = z.coerce.number().int().nonnegative().optional();
const optionalUrl = z
  .string()
  .trim()
  .min(1)
  .refine(
    (v) => {
      try {
        const u = new URL(v);
        return u.protocol === "http:" || u.protocol === "https:";
      } catch {
        return false;
      }
    },
    { error: "must be an absolute http(s) URL" },
  )
  .optional();

/** Keep in sync with isValidStripeServerKey() in apps/web/src/features/billing/server/billingEnabled.ts. */
const stripeSecretKey = z
  .string()
  .trim()
  .regex(
    /^(?:sk|rk)_(?:test|live)_[A-Za-z0-9]+$/,
    "must be a Stripe secret (sk_) or restricted (rk_) key",
  )
  .optional();

export const serverEnv = {
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),

  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  DIRECT_URL: optionalString,
  PG_POOL_MAX: optionalNumber,
  PG_CONNECTION_TIMEOUT_MS: optionalNumber,
  PG_IDLE_TIMEOUT_MS: optionalNumber,
  PG_STATEMENT_TIMEOUT_MS: optionalNumber,
  PG_IDLE_IN_TRANSACTION_TIMEOUT_MS: optionalNumber,
  DRIZZLE_LOG: optionalBool,

  BETTER_AUTH_SECRET: requiredSecret,
  /** Optional cursor-signing secret; falls back to BETTER_AUTH_SECRET. Rotate via CURSOR_SECRET_PREVIOUS
   * (verification accepts both until in-flight pagination drains). */
  CURSOR_SECRET: optionalSecret,
  CURSOR_SECRET_PREVIOUS: optionalSecret,
  /** Dedicated API-key hash pepper; falls back to BETTER_AUTH_SECRET. Rotate via
   * API_KEY_PEPPER_PREVIOUS: lookup accepts both, but rows are not rehashed, so keep
   * the previous pepper configured until every legacy key is re-issued. */
  API_KEY_PEPPER: optionalSecret,
  API_KEY_PEPPER_PREVIOUS: optionalSecret,
  /** Session-token digest pepper; falls back to BETTER_AUTH_SECRET. Rotate like
   * API_KEY_PEPPER; lookup accepts legacy `st_` digests until drained. */
  SESSION_TOKEN_PEPPER: optionalSecret,
  SESSION_TOKEN_PEPPER_PREVIOUS: optionalSecret,
  BETTER_AUTH_URL: optionalUrl,
  AUTH_TRUSTED_ORIGINS: optionalString,
  WEBAUTHN_RP_ID: optionalString,
  CSRF_ALLOWED_ORIGINS: optionalString,
  TRUSTED_PROXY_HEADER: optionalString,
  TRUSTED_PROXY_CIDRS: optionalString,
  GOOGLE_CLIENT_ID: optionalString,
  GOOGLE_CLIENT_SECRET: optionalString,
  LINKEDIN_CLIENT_ID: optionalString,
  LINKEDIN_CLIENT_SECRET: optionalString,
  APPLE_CLIENT_ID: optionalString,
  APPLE_TEAM_ID: optionalString,
  APPLE_KEY_ID: optionalString,
  APPLE_PRIVATE_KEY: optionalString,
  APPLE_APP_BUNDLE_IDENTIFIER: optionalString,
  LINK_INVITATION_TOKEN_SECRET: optionalSecret,
  PASSWORD_SECRET: requiredSecret,
  CSP_NONCE_ENABLED: boolFromEnv.optional(),
  RATE_LIMIT_ALLOW_FAIL_OPEN: boolFromEnv.optional(),

  RESEND_API_KEY: optionalString,
  RESEND_WEBHOOK_SECRET: optionalString,
  RESEND_WEBHOOK_SECRET_PREVIOUS: optionalString,
  EMAIL_SENDER_NAME: optionalString,
  EMAIL_SENDER_ADDRESS: optionalString,
  /** Dev-only: logs live OTPs when true. Never set in production. */
  EMAIL_DEBUG_OTP: boolFromEnv.optional(),

  S3_ACCESS_KEY_ID: optionalString,
  S3_SECRET_ACCESS_KEY: optionalString,
  ALLOW_PRIVATE_STORAGE_ENDPOINTS: optionalBool,

  R2_ENDPOINT: optionalString,
  R2_ACCESS_KEY_ID: optionalString,
  R2_SECRET_ACCESS_KEY: optionalString,
  R2_IMAGE_BUCKET: optionalString,

  DATA_ENCRYPTION_KEY: requiredSecret,
  STORAGE_TRANSIT_PRIV_KEY: optionalSecret,

  UPSTASH_REDIS_REST_URL: optionalUrl,
  UPSTASH_REDIS_REST_TOKEN: optionalString,

  INTERNAL_API_KEY: optionalSecret,
  EXTENSION_ALLOWED_IDS: optionalString,

  /** Comma-separated exact email domains exempt from the concurrent-trial limit. */
  BILLING_TRIAL_LIMIT_EXEMPT_EMAIL_DOMAINS: optionalString,
  STRIPE_SECRET_KEY: stripeSecretKey,
  /** Explicit prod escape hatch for sk_ keys; true/1 only. See apps/web/.env.example. */
  ALLOW_STRIPE_SECRET_KEY: optionalBool,
  STRIPE_WEBHOOK_SECRET: optionalString,
  /** Previous endpoint secret accepted during a zero-downtime rotation. */
  STRIPE_WEBHOOK_SECRET_PREVIOUS: optionalString,

  TRIGGER_PROJECT_ID: optionalString,
  TRIGGER_SECRET_KEY: optionalString,

  /** APPEND-only. */
  TINYBIRD_INGEST_TOKEN: optionalString,
  /** READ-only. */
  TINYBIRD_READ_TOKEN: optionalString,
  TINYBIRD_API_URL: optionalUrl,

  GOTENBERG_API_URL: optionalUrl,
  GOTENBERG_SECRET: optionalString,
  FFMPEG_PATH: optionalString,
  FFPROBE_PATH: optionalString,

  GOOGLE_GENERATIVE_AI_API_KEY: optionalString,
  AI_MODEL: optionalString,

  PROJECT_ID_VERCEL: optionalString,
  TEAM_ID_VERCEL: optionalString,
  AUTH_BEARER_TOKEN: optionalString,

  DOMAIN_CONNECT_PRIVATE_KEY: optionalString,
  DOMAIN_CONNECT_PROVIDER_ID: optionalString,
  DOMAIN_CONNECT_SERVICE_ID: optionalString,
  DOMAIN_CONNECT_KEY_HOST: optionalString,
  DOMAIN_CONNECT_STATE_SECRET: optionalString,

  ANNOTATE_DOCUMENT_URL: optionalUrl,
  WATERMARK_DEBUG_TIMING: optionalBool,
} as const;
