/** Pure data only, so browser bundles can use the catalog without extra dependencies. */
export const ERROR_CODES = [
  "bad_request",
  "unauthorized",
  "forbidden",
  "not_found",
  "gone",
  "method_not_allowed",
  "conflict",
  "unprocessable_entity",
  "unsupported_media_type",
  "two_factor_required",
  "rate_limit_exceeded",
  "exceeded_limit",
  "internal_server_error",
  "service_unavailable",
  "idempotency_key_invalid",
  "idempotency_key_conflict",
  "idempotency_key_reuse",
  "key_expired",
  "payload_too_large",
  "length_required",
  "precondition_failed",
  "no_export_data",
  "image_timeout",
  "image_fetch_failed",
] as const;

export type ErrorCodes = (typeof ERROR_CODES)[number];

export const errorCodeToHttpStatus: Record<ErrorCodes, number> = {
  bad_request: 400,
  unauthorized: 401,
  forbidden: 403,
  exceeded_limit: 403,
  not_found: 404,
  gone: 410,
  method_not_allowed: 405,
  conflict: 409,
  unprocessable_entity: 422,
  unsupported_media_type: 415,
  two_factor_required: 403,
  rate_limit_exceeded: 429,
  internal_server_error: 500,
  service_unavailable: 503,
  idempotency_key_invalid: 400,
  idempotency_key_conflict: 409,
  idempotency_key_reuse: 422,
  key_expired: 401,
  payload_too_large: 413,
  length_required: 411,
  precondition_failed: 412,
  no_export_data: 422,
  image_timeout: 504,
  image_fetch_failed: 502,
};

/** Catalogue status for any code string; undefined when not catalogued. */
export function errorCodeHttpStatus(code: string): number | undefined {
  return Object.entries(errorCodeToHttpStatus).find(
    ([catalogued]) => catalogued === code,
  )?.[1];
}

/** Status for action-channel `billing.*` codes (seat errors 422, else 409). */
export function billingCodeStatus(code: string): number {
  return code.includes("seat_count") || code.includes("invalid_seat")
    ? 422
    : 409;
}

export interface ErrorCatalogEntry {
  code: ErrorCodes;
  type: string;
  title: string;
  httpStatus: number;
  description: string;
  retryable: boolean;
}

export const ERROR_BASE_URI = "https://hvelv.io/errors";

const catalogEntry = (
  code: ErrorCodes,
  title: string,
  description: string,
  retryable = false,
): ErrorCatalogEntry => ({
  code,
  type: `${ERROR_BASE_URI}/${code}`,
  title,
  httpStatus: errorCodeToHttpStatus[code],
  description,
  retryable,
});

/** Published at /api/v1/errors; internal proxy codes (image_*) are omitted. */
export const ERROR_CATALOG: readonly ErrorCatalogEntry[] = [
  catalogEntry(
    "bad_request",
    "Bad Request",
    "The request is malformed or failed validation. See `details` for the offending fields.",
  ),
  catalogEntry(
    "unauthorized",
    "Unauthorized",
    "Missing, invalid, or expired API key (or session). Re-authenticate and retry.",
  ),
  catalogEntry(
    "forbidden",
    "Forbidden",
    "Authenticated, but the key/session lacks the scope, role, or plan feature for this endpoint.",
  ),
  catalogEntry(
    "not_found",
    "Not Found",
    "The resource does not exist or is outside this key's narrowing scope. Out-of-scope and missing are indistinguishable by design.",
  ),
  catalogEntry(
    "gone",
    "Gone",
    "The resource existed but is permanently gone (e.g. an expired submission window). It will not come back; do not retry as-is.",
  ),
  catalogEntry(
    "method_not_allowed",
    "Method Not Allowed",
    "This endpoint does not support the HTTP method used.",
  ),
  catalogEntry(
    "conflict",
    "Conflict",
    "The request conflicts with current state (e.g. duplicate name, permanent-delete before archive).",
  ),
  catalogEntry(
    "unprocessable_entity",
    "Unprocessable Entity",
    "Valid JSON, but fields failed domain validation. `details` lists every invalid field.",
  ),
  catalogEntry(
    "no_export_data",
    "No Export Data",
    "The export matched no rows. Widen the filters or date range and retry; an empty file is never produced.",
  ),
  catalogEntry(
    "unsupported_media_type",
    "Unsupported Media Type",
    "The request Content-Type is not supported by this endpoint.",
  ),
  catalogEntry(
    "two_factor_required",
    "Two-Factor Required",
    "This organization requires two-factor authentication. Enable it in account security settings and retry.",
  ),
  catalogEntry(
    "rate_limit_exceeded",
    "Rate Limit Exceeded",
    "Too many requests for this key/bucket. Back off using the `Retry-After` header (seconds).",
    true,
  ),
  catalogEntry(
    "exceeded_limit",
    "Plan Limit Exceeded",
    "A plan cap or feature gate denied the request (e.g. storage size, seat count, Business Plus feature).",
  ),
  catalogEntry(
    "internal_server_error",
    "Internal Server Error",
    "Unexpected server failure. Quote `requestId` (or the `X-Request-Id` header) to support.",
    true,
  ),
  catalogEntry(
    "service_unavailable",
    "Service Unavailable",
    "A dependency (e.g. Redis, storage) is unavailable. Retry with exponential backoff.",
    true,
  ),
  catalogEntry(
    "idempotency_key_invalid",
    "Invalid Idempotency Key",
    "The `Idempotency-Key` header is missing or fails the format rules (^[a-zA-Z0-9-_]{1,256}$).",
  ),
  catalogEntry(
    "idempotency_key_conflict",
    "Idempotency In Progress",
    "The same key is still being processed. Wait for the first response, then retry.",
    true,
  ),
  catalogEntry(
    "idempotency_key_reuse",
    "Idempotency Key Reuse",
    "The same key was sent with a different body. Generate a new key for a different request.",
  ),
  catalogEntry(
    "key_expired",
    "API Key Expired",
    "The key passed its `expiresAt`. Mint a new key.",
  ),
  catalogEntry(
    "length_required",
    "Length Required",
    "File uploads must send a Content-Length header.",
  ),
  catalogEntry(
    "payload_too_large",
    "Payload Too Large",
    "Request body exceeds the size cap for this endpoint.",
  ),
  catalogEntry(
    "precondition_failed",
    "Precondition Failed",
    "The `If-Match` header no longer matches the resource. GET again, reapply, and retry.",
  ),
] as const;

export function errorCatalogEntry(code: string): ErrorCatalogEntry | undefined {
  return ERROR_CATALOG.find((entry) => entry.code === code);
}
