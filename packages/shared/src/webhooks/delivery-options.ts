export const WEBHOOK_MAX_CUSTOM_HEADERS = 10;
const WEBHOOK_MAX_HEADER_NAME_LEN = 64;
const WEBHOOK_HEADER_MAX_LEN = 1_024;

const HEADER_NAME_RE = /^[A-Za-z0-9-]+$/;

const HEADER_VALUE_RE = /^[\t\x20-\x7e\x80-\xff]*$/;

const WEBHOOK_RESERVED_HEADERS: ReadonlySet<string> = new Set([
  "content-type",
  "content-length",
  "user-agent",
  "host",
  "connection",
  "transfer-encoding",
  "keep-alive",
  "proxy-connection",
  "proxy-authorization",
  "te",
  "trailer",
  "upgrade",
  "expect",
  // Signing headers, plus the Svix aliases receivers' libraries also read.
  "webhook-id",
  "webhook-timestamp",
  "webhook-signature",
  "svix-id",
  "svix-timestamp",
  "svix-signature",
  // System headers the dispatcher sets itself (case-insensitive reserve).
  "idempotency-key",
  "hvelv-webhook-version",
]);

export function normalizeWebhookHeaders(
  value: Record<string, string> | null | undefined,
): Record<string, string> | null {
  if (value === undefined || value === null) return null;
  const entries = Object.entries(value);
  if (entries.length > WEBHOOK_MAX_CUSTOM_HEADERS) {
    throw new Error(
      `Too many custom headers (max ${WEBHOOK_MAX_CUSTOM_HEADERS})`,
    );
  }
  const headers: Record<string, string> = {};
  for (const [rawName, rawValue] of entries) {
    const name = rawName.trim();
    const headerValue = rawValue.trim();
    if (!name && !headerValue) continue;
    if (
      !HEADER_NAME_RE.test(name) ||
      name.length > WEBHOOK_MAX_HEADER_NAME_LEN
    ) {
      throw new Error(`Invalid header name: "${name}"`);
    }
    if (!headerValue || headerValue.length > WEBHOOK_HEADER_MAX_LEN) {
      throw new Error(`Invalid value for header "${name}"`);
    }

    if (!HEADER_VALUE_RE.test(headerValue)) {
      throw new Error(`Invalid value for header "${name}"`);
    }
    if (WEBHOOK_RESERVED_HEADERS.has(name.toLowerCase())) {
      throw new Error(`Header "${name}" is reserved`);
    }
    const duplicate = Object.keys(headers).find(
      (known) => known.toLowerCase() === name.toLowerCase(),
    );
    if (duplicate !== undefined) {
      throw new Error(`Duplicate header "${name}"`);
    }
    headers[name] = headerValue;
  }
  if (Object.keys(headers).length > WEBHOOK_MAX_CUSTOM_HEADERS) {
    throw new Error(
      `Too many custom headers (max ${WEBHOOK_MAX_CUSTOM_HEADERS})`,
    );
  }
  return Object.keys(headers).length === 0 ? null : headers;
}

export type WebhookHeaderPatch = Record<string, string | null>;

/** RFC 7396 merge patch: string sets, null removes, omitted keeps; names match case-insensitively. */
export function mergeWebhookHeaders(
  current: Record<string, string> | null,
  patch: WebhookHeaderPatch,
): Record<string, string> | null {
  const merged = { ...(current ?? {}) };
  for (const [rawName, value] of Object.entries(patch)) {
    const name = rawName.trim();
    for (const known of Object.keys(merged)) {
      if (known.toLowerCase() === name.toLowerCase()) delete merged[known];
    }
    if (value !== null) merged[name] = value;
  }
  return normalizeWebhookHeaders(merged);
}
