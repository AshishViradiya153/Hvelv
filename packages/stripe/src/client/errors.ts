/* @license Enterprise */

/** Transient Stripe failures: the caller should retry instead of acknowledging. */
export function isRetryableStripeError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const statusCode = (error as { statusCode?: unknown }).statusCode;
  const code = (error as { code?: unknown }).code;
  return (
    (typeof statusCode === "number" && statusCode >= 500) ||
    code === "lock_timeout" ||
    code === "rate_limit" ||
    (typeof code === "string" && code.startsWith("api_connection"))
  );
}

/** A declined card: final for this attempt, Stripe dunning retries on its own.
 * Stripe SDK v23 exposes `type: "StripeCardError"` (raw wire type in
 * `rawType: "card_error"`); accept every shape so declines never retry-loop. */
export function isStripeCardError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) return false;
  const { type, rawType } = error as {
    type?: unknown;
    rawType?: unknown;
  };
  return (
    type === "card_error" ||
    type === "StripeCardError" ||
    rawType === "card_error"
  );
}

/** Stripe's 404: the object (subscription, customer, …) no longer exists. */
export function isStripeResourceMissing(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "resource_missing"
  );
}
