import { HvelvWebhookError } from "./errors.js";
import type { components } from "./generated/schema.js";

export type WebhookEvent = components["schemas"]["WebhookEvent"];

export type WebhookHeaders =
  Headers | Record<string, string | string[] | undefined>;

export interface VerifyWebhookOptions {
  /** Exact raw request body; never the re-serialized JSON. */
  payload: string | Uint8Array | ArrayBuffer;
  headers: WebhookHeaders;
  /** Endpoint secret, normally `whsec_...`. */
  secret: string;
  /** Reject timestamps older than this. Default 300 seconds. */
  toleranceSeconds?: number | undefined;
  /** Current Unix time in seconds. */
  now?: number | undefined;
}

const DEFAULT_TOLERANCE_SECONDS = 300;

function headerValue(
  headers: WebhookHeaders,
  name: string,
): string | undefined {
  if (typeof (headers as Headers).get === "function") {
    return (headers as Headers).get(name) ?? undefined;
  }
  const lower = name.toLowerCase();
  for (const [key, value] of Object.entries(
    headers as Record<string, string | string[] | undefined>,
  )) {
    if (key.toLowerCase() === lower) {
      return Array.isArray(value) ? value.join(" ") : value;
    }
  }
  return undefined;
}

function tryBase64ToBytes(value: string): Uint8Array<ArrayBuffer> | undefined {
  try {
    const binary = atob(value);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    return bytes;
  } catch {
    return undefined;
  }
}

function payloadBytes(
  payload: string | Uint8Array | ArrayBuffer,
): Uint8Array<ArrayBuffer> {
  if (typeof payload === "string") return new TextEncoder().encode(payload);
  if (payload instanceof Uint8Array) {
    const copy = new Uint8Array(payload.byteLength);
    copy.set(payload);
    return copy;
  }
  return new Uint8Array(payload);
}

function concatBytes(
  left: Uint8Array,
  right: Uint8Array,
): Uint8Array<ArrayBuffer> {
  const joined = new Uint8Array(left.length + right.length);
  joined.set(left);
  joined.set(right, left.length);
  return joined;
}

/** Standard Webhooks HMAC-SHA256 check, using Web Crypto (constant-time). */
export async function isValidWebhookSignature(
  options: VerifyWebhookOptions,
): Promise<boolean> {
  const id = headerValue(options.headers, "webhook-id");
  const timestamp = headerValue(options.headers, "webhook-timestamp");
  const signature = headerValue(options.headers, "webhook-signature");
  if (!id || !timestamp || !signature) return false;
  const timestampSeconds = Number(timestamp);
  if (!Number.isFinite(timestampSeconds)) return false;
  const now = options.now ?? Math.floor(Date.now() / 1000);
  const tolerance = options.toleranceSeconds ?? DEFAULT_TOLERANCE_SECONDS;
  if (!Number.isFinite(now)) {
    throw new HvelvWebhookError("Invalid webhook clock value.");
  }
  if (!Number.isFinite(tolerance) || tolerance < 0) {
    throw new HvelvWebhookError(
      "Webhook tolerance must be a non-negative number.",
    );
  }
  if (Math.abs(now - timestampSeconds) > tolerance) return false;
  const subtle = globalThis.crypto.subtle;
  const encodedSecret = options.secret.startsWith("whsec_")
    ? options.secret.slice("whsec_".length)
    : options.secret;
  const secretBytes = tryBase64ToBytes(encodedSecret);
  if (!secretBytes || secretBytes.length === 0) {
    throw new HvelvWebhookError("Invalid Hvelv webhook secret.");
  }
  const key = await subtle.importKey(
    "raw",
    secretBytes,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const signed = concatBytes(
    new TextEncoder().encode(`${id}.${timestamp}.`),
    payloadBytes(options.payload),
  );
  for (const token of signature.split(/[\s,]+/)) {
    const comma = token.indexOf(",");
    if (comma < 0) continue;
    const version = token.slice(0, comma);
    const value = token.slice(comma + 1);
    if (version !== "v1" || !value) continue;
    const signatureBytes = tryBase64ToBytes(value);
    if (!signatureBytes) continue;
    const valid = await subtle.verify("HMAC", key, signatureBytes, signed);
    if (valid) return true;
  }
  return false;
}

/** Verifies and parses a webhook body, throwing `HvelvWebhookError` when invalid. */
export async function verifyWebhook(
  options: VerifyWebhookOptions,
): Promise<WebhookEvent> {
  if (!(await isValidWebhookSignature(options))) {
    throw new HvelvWebhookError("Invalid Hvelv webhook signature.");
  }
  const bytes = payloadBytes(options.payload);
  try {
    return JSON.parse(new TextDecoder().decode(bytes)) as WebhookEvent;
  } catch (cause) {
    throw new HvelvWebhookError("Invalid Hvelv webhook payload.", { cause });
  }
}
