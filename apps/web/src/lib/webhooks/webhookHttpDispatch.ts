/* @license Enterprise */

import "server-only";

import { request as httpRequest, type ClientRequest } from "node:http";
import { request as httpsRequest } from "node:https";

import { signWebhook, WEBHOOK_HEADERS } from "@hvelv/shared/webhooks/verify";

import { pinnedLookup } from "@/lib/security/resolveSafeHost";
import { toError } from "@/lib/utils/async/toError";
import { truncateToMaxLength } from "@/lib/utils/text/format";
import { assertDispatchUrl } from "@/lib/webhooks/urlSafety";

const WEBHOOK_OUTBOUND_USER_AGENT = "hvelv-webhooks/1.0" as const;

const WEBHOOK_HTTP_TIMEOUT_MS = 15000 as const;

const WEBHOOK_PREVIEW_MAX_CHARS = 2000 as const;

const WEBHOOK_RESPONSE_MAX_BYTES = 256 * 1024;

const WEBHOOK_MAX_HEADERS = 64;

const WEBHOOK_HEADER_MAX_CHARS = 2000;

export type PinnedWebhookAddress = { address: string; family: 4 | 6 };

export function webhookStatusRetryable(status: number): boolean {
  return (
    status === 408 ||
    status === 409 ||
    status === 425 ||
    status === 429 ||
    (status >= 500 && status !== 501)
  );
}

export function truncateWebhookPreview(body: string): string {
  return truncateToMaxLength(body, WEBHOOK_PREVIEW_MAX_CHARS);
}

function buildWebhookRequestHeaders(args: {
  deliveryId: string;
  timestampSeconds: string;
  signature: string;
  customHeaders?: Record<string, string> | null | undefined;
  apiVersion?: string | null | undefined;
}): Record<string, string> {
  return {
    // First, so system headers win.
    ...(args.customHeaders ?? {}),
    "Content-Type": "application/json",
    "User-Agent": WEBHOOK_OUTBOUND_USER_AGENT,
    // Stable across retries: receivers can dedupe on either header.
    "Idempotency-Key": args.deliveryId,
    [WEBHOOK_HEADERS.ID]: args.deliveryId,
    [WEBHOOK_HEADERS.TIMESTAMP]: args.timestampSeconds,
    [WEBHOOK_HEADERS.SIGNATURE]: args.signature,
    ...(args.apiVersion ? { [WEBHOOK_HEADERS.VERSION]: args.apiVersion } : {}),
  };
}

function toResponseHeaders(
  headers: NodeJS.Dict<string | string[]>,
): Record<string, string> {
  const out: Record<string, string> = {};
  let kept = 0;
  for (const [key, value] of Object.entries(headers)) {
    if (value === undefined) continue;
    if (kept >= WEBHOOK_MAX_HEADERS) break;
    kept += 1;
    out[key] = truncateToMaxLength(
      Array.isArray(value) ? value.join(", ") : String(value),
      WEBHOOK_HEADER_MAX_CHARS,
    );
  }
  return out;
}

/** Fetch forbids a body (even an empty one) on 204/205/304. */
const NULL_BODY_STATUSES = new Set([204, 205, 304]);

function toFetchResponse(
  status: number,
  body: Buffer,
  headers: Record<string, string>,
): Response {
  if (status < 200 || status > 599) {
    throw new Error(`Webhook receiver returned invalid HTTP status ${status}`);
  }
  return new Response(
    NULL_BODY_STATUSES.has(status) ? null : new Uint8Array(body),
    {
      status,
      headers,
    },
  );
}

/** Pins the connection via a custom `lookup`; TLS still uses the original hostname. */
function sendPinnedRequest(args: {
  url: URL;
  body: string;
  headers: Record<string, string>;
  pinned: PinnedWebhookAddress[] | null;
}): Promise<Response> {
  const { url } = args;
  const isHttps = url.protocol === "https:";
  const requestFn = isHttps ? httpsRequest : httpRequest;
  // WHATWG keeps IPv6 literals bracketed — node's resolver rejects "[::1]".
  const hostname =
    url.hostname.startsWith("[") && url.hostname.endsWith("]")
      ? url.hostname.slice(1, -1)
      : url.hostname;

  const pinned = args.pinned;

  const nodeOptions = {
    protocol: url.protocol,
    hostname,
    port: url.port ? Number(url.port) : undefined,
    path: `${url.pathname}${url.search}`,
    method: "POST",
    headers: {
      ...args.headers,
      "Content-Length": String(Buffer.byteLength(args.body)),
    },
    ...(pinned ? { lookup: pinnedLookup(pinned) } : {}),
  };

  return new Promise<Response>((resolve, reject) => {
    let settled = false;
    let timedOut = false;
    let request: ClientRequest | null = null;

    const deadline = setTimeout(() => {
      if (settled) return;
      timedOut = true;
      request?.destroy(
        new Error(
          `Webhook request timed out after ${WEBHOOK_HTTP_TIMEOUT_MS}ms`,
        ),
      );
    }, WEBHOOK_HTTP_TIMEOUT_MS);

    const settle = (fn: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(deadline);
      fn();
    };

    try {
      request = requestFn(nodeOptions, (response) => {
        const chunks: Buffer[] = [];
        let bytes = 0;

        response.on("data", (chunk: Buffer) => {
          // Storage cap, not a failure: stop accumulating past the cap
          // but keep draining so the delivery classifies by its real
          // status (a 200 with a large body is still a success).
          const remaining = WEBHOOK_RESPONSE_MAX_BYTES - bytes;
          if (remaining <= 0) return;
          chunks.push(
            chunk.length > remaining ? chunk.subarray(0, remaining) : chunk,
          );
          bytes += Math.min(chunk.length, remaining);
        });
        response.on("end", () => {
          settle(() => {
            try {
              resolve(
                toFetchResponse(
                  response.statusCode ?? 0,
                  Buffer.concat(chunks),
                  toResponseHeaders(response.headers),
                ),
              );
            } catch (error) {
              reject(toError(error));
            }
          });
        });
        response.on("error", (err) => settle(() => reject(toError(err))));
      });
    } catch (error) {
      settle(() => reject(toError(error)));
      return;
    }

    request.on("error", (err) => {
      settle(() =>
        reject(
          timedOut
            ? new Error(
                `Webhook request timed out after ${WEBHOOK_HTTP_TIMEOUT_MS}ms`,
                { cause: err },
              )
            : err,
        ),
      );
    });

    try {
      request.write(args.body);
      request.end();
    } catch (error) {
      settle(() => reject(toError(error)));
      request.destroy();
    }
  });
}

/** Signs per Standard Webhooks; during a rotation overlap one token per secret. */
export async function postHvelvWebhook(args: {
  targetUrl: string;
  jsonBody: string;
  secret: string;
  previousSecrets?: readonly string[] | undefined;
  deliveryId: string;
  customHeaders?: Record<string, string> | null | undefined;
  pinned?: PinnedWebhookAddress[] | null | undefined;
  apiVersion?: string | null | undefined;
}): Promise<Response> {
  const secret = args.secret.trim();
  if (!secret) throw new Error("Webhook secret is required");
  const previous = [...(args.previousSecrets ?? [])]
    .map((entry) => entry.trim())
    .filter((entry) => entry && entry !== secret);
  const secrets = [secret, ...new Set(previous)];

  const timestampSeconds = String(Math.floor(Date.now() / 1000));
  const signature = secrets
    .map((key) =>
      signWebhook({
        secret: key,
        id: args.deliveryId,
        timestampSeconds,
        rawBody: args.jsonBody,
      }),
    )
    .join(" ");

  // Pinning is mandatory inside the dispatcher: callers that forget lose
  // nothing — resolution+validation happens here when no pin was supplied.
  const resolved =
    args.pinned ?? (await assertDispatchUrl(args.targetUrl)).pinned;
  return sendPinnedRequest({
    url: new URL(args.targetUrl),
    body: args.jsonBody,
    headers: buildWebhookRequestHeaders({
      deliveryId: args.deliveryId,
      timestampSeconds,
      signature,
      apiVersion: args.apiVersion,
      customHeaders: args.customHeaders,
    }),
    pinned: resolved,
  });
}
