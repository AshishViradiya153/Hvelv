import "server-only";

import { randomUUID } from "node:crypto";
import { after, NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { declaredBodyLimit, readCappedBytes } from "@/lib/api/bodyLimit";
import { ApiError } from "@/lib/api/errors";
import {
  multipartBoundary,
  projectionHash,
  projectMultipartBody,
} from "@/lib/api/multipartProjection";
import { withoutSecrets } from "@/lib/api/withoutSecrets";
import { sha256Hex } from "@/lib/crypto/sha256";
import { isProduction } from "@/lib/env/envAccessors";
import { idempotencyKeyOrNull } from "@/lib/idempotency/validateKey";
import { redis } from "@/lib/redis";
import { deleteIfOwner, extendIfOwner, setIfOwner } from "@/lib/redisScripts";

const IDEMPOTENCY_HEADER = "Idempotency-Key";
const IDEMPOTENCY_TTL_SECONDS = 60 * 60 * 24;
const STORE_FAILURE_HOLD_SECONDS = 5 * 60;
const IDEMPOTENCY_METHODS = ["POST", "PATCH", "DELETE"];
const PROCESSING_TTL_SECONDS = 60;
const PROCESSING = "__processing__";
/** Owner token guards release; body hash rejects a mismatched retry at once. */
function newClaim(bodyHash: string): string {
  return `${PROCESSING}:${randomUUID()}:${bodyHash}`;
}
function claimBodyHash(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const parts = raw.split(":");
  return parts.length >= 3 ? parts.slice(2).join(":") : null;
}
function isProcessing(raw: unknown): boolean {
  return (
    raw === PROCESSING ||
    (typeof raw === "string" && raw.startsWith(`${PROCESSING}:`))
  );
}
const PROCESSING_POLL_MS = 250;
const PROCESSING_POLL_JITTER_MS = 100;
const MAX_WAIT_SECONDS = 30;
const INVALID_KEY_MESSAGE =
  "Idempotency-Key header is malformed. Use 1-256 chars: A-Z a-z 0-9 - _";
const REUSE_KEY_MESSAGE =
  "Idempotency-Key was reused with a different request body. Use a unique key per distinct request.";
const SECRET_REUSE_MESSAGE =
  "The resource was created, but its response contained a one-time secret that cannot be replayed. Use a new Idempotency-Key to create another resource.";
const idempotencyRecordSchema = z.object({
  statusCode: z.number().int(),
  headers: z.record(z.string(), z.string()),
  body: z.unknown(),
  bodyRedacted: z.boolean().optional(),
  bodyHash: z.string(),
  createdAt: z.string(),
});
type IdempotencyRecord = z.infer<typeof idempotencyRecordSchema>;
function buildKey(
  namespace: string,
  request: NextRequest,
  key: string,
): string {
  return `idempotency:${namespace}:${request.method}:${request.nextUrl.pathname}:${key}`;
}

async function hashMultipartBody(request: NextRequest): Promise<string> {
  const contentType = request.headers.get("content-type") ?? "";
  const boundary = multipartBoundary(contentType);
  if (!boundary) {
    const bytes = await readCappedBytes(
      request.clone(),
      declaredBodyLimit(request),
    );
    return sha256Hex(bytes);
  }
  const reader = request.clone().body?.getReader();
  const projection = await projectMultipartBody(async () => {
    if (!reader) return null;
    const { done, value } = await reader.read();
    return done ? null : value;
  }, boundary);
  return projectionHash(projection);
}

async function hashPayload(request: NextRequest): Promise<string> {
  const contentType = request.headers.get("content-type") ?? "";
  if (contentType.toLowerCase().includes("multipart/form-data")) {
    return hashMultipartBody(request);
  }
  const bytes = await readCappedBytes(
    request.clone(),
    declaredBodyLimit(request),
  );
  if (bytes.byteLength === 0) return "empty";
  return sha256Hex(bytes);
}

async function hashBody(request: NextRequest): Promise<string> {
  const query = new URLSearchParams(request.nextUrl.searchParams);
  query.sort();
  const payload = await hashPayload(request);
  const search = query.toString();
  return search ? sha256Hex(`${search}\n${payload}`) : payload;
}

const bodyHashes = new WeakMap<NextRequest, Promise<string>>();

function cachedHashBody(request: NextRequest): Promise<string> {
  const existing = bodyHashes.get(request);
  if (existing) return existing;
  const hash = hashBody(request);
  bodyHashes.set(request, hash);
  return hash;
}

function parseIdempotencyRaw(
  raw: unknown,
  bodyHash: string,
): IdempotencyRecord | null {
  if (raw === null || raw === undefined) return null;
  if (isProcessing(raw)) {
    const inFlightHash = claimBodyHash(raw);
    if (inFlightHash !== null && inFlightHash !== bodyHash) {
      throw reuseKeyError();
    }
    return null;
  }
  const parsed = idempotencyRecordSchema.safeParse(raw);
  if (!parsed.success) throw reuseKeyError();
  assertSameBody(parsed.data, bodyHash);
  return parsed.data;
}

/** Atomic peek-or-claim: one RTT instead of GET + SET NX. Returns ["claimed", claim] or ["existing", raw]. */
const PEEK_OR_CLAIM_LUA = `
local raw = redis.call("GET", KEYS[1])
if raw then return {"existing", raw} end
redis.call("SET", KEYS[1], ARGV[1], "EX", tonumber(ARGV[2]))
return {"claimed", ARGV[1]}
`;

async function releaseClaim(key: string, claim: string): Promise<void> {
  if (!redis) return;
  try {
    await deleteIfOwner(redis, key, claim);
  } catch {
    // The claim's TTL is the backstop.
  }
}

/** Exchange-specific headers; `set-cookie` must never be replayed. */
const NON_REPLAYABLE_HEADERS = new Set([
  "content-length",
  "content-encoding",
  "transfer-encoding",
  "retry-after",
  "set-cookie",
  "set-cookie2",
]);

function isReplayableHeader(name: string): boolean {
  const lower = name.toLowerCase();
  return (
    !lower.startsWith("x-ratelimit-") && !NON_REPLAYABLE_HEADERS.has(lower)
  );
}

/** Lease heartbeat: keeps a slow leader from being taken over. */
function startClaimHeartbeat(
  key: string,
  claim: string,
  ttlSeconds: number,
): () => void {
  const client = redis;
  if (!client) return () => {};
  const intervalMs = Math.max(1000, Math.floor((ttlSeconds * 1000) / 3));
  const timer = setInterval(() => {
    void extendIfOwner(client, key, claim, ttlSeconds).catch(() => {
      // A missed beat still leaves the lease's remaining TTL as a buffer.
    });
  }, intervalMs);
  timer.unref();
  return () => clearInterval(timer);
}
async function storeIdempotencyResult(
  namespace: string,
  request: NextRequest,
  key: string,
  response: NextResponse,
  responseBody: unknown,
  bodyHash: string,
  claim: string,
  ttlSeconds: number,
): Promise<void> {
  if (!redis) return;
  const headers: Record<string, string> = {};
  response.headers.forEach((value, key) => {
    if (isReplayableHeader(key)) headers[key] = value;
  });
  // Show-once secrets never enter Redis; a same-key retry gets a typed error, not a replayed success.
  const { body, redacted } = withoutSecrets(responseBody);
  const record: IdempotencyRecord = redacted
    ? {
        statusCode: response.status,
        headers: {},
        body: null,
        bodyRedacted: true,
        bodyHash,
        createdAt: new Date().toISOString(),
      }
    : {
        statusCode: response.status,
        headers,
        body,
        bodyHash,
        createdAt: new Date().toISOString(),
      };
  const redisKey = buildKey(namespace, request, key);
  const written = await setIfOwner(
    redis,
    redisKey,
    claim,
    JSON.stringify(record),
    ttlSeconds,
  );
  if (written !== "OK") {
    console.error("idempotency: result store skipped — claim no longer held", {
      key: redisKey,
    });
  }
}
function getIdempotencyKey(request: NextRequest): string | null {
  return request.headers.get(IDEMPOTENCY_HEADER);
}
function invalidKeyError(message = INVALID_KEY_MESSAGE): ApiError {
  return new ApiError({ code: "idempotency_key_invalid", message });
}
function reuseKeyError(): ApiError {
  return new ApiError({
    code: "idempotency_key_reuse",
    message: REUSE_KEY_MESSAGE,
  });
}
function assertSameBody(record: IdempotencyRecord, bodyHash: string): void {
  if (record.bodyHash !== bodyHash) throw reuseKeyError();
}
function replayResponse(
  record: IdempotencyRecord,
  validatedKey: string,
): NextResponse {
  // Replaying without the one-time secret would claim success with nothing usable; a typed 422 says it was created.
  if (record.bodyRedacted) {
    throw new ApiError({
      code: "idempotency_key_reuse",
      message: SECRET_REUSE_MESSAGE,
    });
  }
  const headers = new Headers();
  for (const [key, value] of Object.entries(record.headers)) {
    if (!isReplayableHeader(key)) continue;
    headers.set(key, value);
  }
  // 204/205/304 must carry no content (RFC 9110): replay status only, never
  // a JSON "null" body with a content-type.
  if (
    record.statusCode === 204 ||
    record.statusCode === 205 ||
    record.statusCode === 304
  ) {
    const response = new NextResponse(null, {
      status: record.statusCode,
      headers,
    });
    response.headers.set("Idempotency-Replayed", "true");
    response.headers.set("Idempotency-Key", validatedKey);
    return response;
  }
  const response = NextResponse.json(record.body, {
    status: record.statusCode,
    headers,
  });
  response.headers.set("Idempotency-Replayed", "true");
  response.headers.set("Idempotency-Key", validatedKey);
  return response;
}
type IdempotencyOptions = {
  processingTtlSeconds?: number | undefined;
  /** Shorter than the default for results containing short-lived credentials. */
  resultTtlSeconds?: number | undefined;
};

/** 2xx replays; a 404 only for DELETE, where "already gone" is the answer a
 * retry needs. Any other 4xx/3xx/5xx releases the key. */
function isReplayable(method: string, status: number): boolean {
  if (status >= 200 && status < 300) return true;
  return status === 404 && method === "DELETE";
}
function claimTtl(options: IdempotencyOptions): number {
  return options.processingTtlSeconds ?? PROCESSING_TTL_SECONDS;
}
function resultTtl(options: IdempotencyOptions): number {
  return options.resultTtlSeconds ?? IDEMPOTENCY_TTL_SECONDS;
}
/** Effect committed, result not cached: hold the key for the result's lifetime. */
async function holdCompletedClaim(
  key: string,
  claim: string,
  error: unknown,
  resultTtlSeconds: number,
): Promise<void> {
  console.error("idempotency: failed to store result", error);
  if (!redis) return;
  await extendIfOwner(
    redis,
    key,
    claim,
    Math.min(Math.max(STORE_FAILURE_HOLD_SECONDS, resultTtlSeconds), 3600),
  ).catch(() => {
    // Redis is unreachable: the claim's TTL is all that is left.
  });
}
/** Leader: runs the handler and caches its result; errors release the claim for retries. */
async function runHandlerAsLeader(
  namespace: string,
  request: NextRequest,
  validatedKey: string,
  handler: () => Promise<NextResponse>,
  bodyHash: string,
  claim: string,
  claimTtlSeconds: number,
  resultTtlSeconds: number,
): Promise<NextResponse> {
  const key = buildKey(namespace, request, validatedKey);
  const stopHeartbeat = startClaimHeartbeat(key, claim, claimTtlSeconds);
  // When the store is deferred via after(), the heartbeat must outlive this
  // function: ownership transfers to the deferred store (its finally stops
  // the heartbeat), not to the remaining claim TTL alone.
  let deferredStore = false;
  try {
    const response = await handler();
    // Keep heartbeat alive while storing; non-JSON bodies can't replay,
    // so release the claim instead of storing null.
    const contentType = response.headers.get("content-type") ?? "";
    // Exact media-type match (not substring): application/x-ndjson streams
    // must release like other non-JSON, never buffer+null-replay.
    const mediaType = contentType.split(";")[0]?.trim().toLowerCase() ?? "";
    const isJsonMediaType =
      mediaType === "application/json" ||
      mediaType === "text/json" ||
      mediaType.endsWith("+json");
    const replayableJson =
      isReplayable(request.method, response.status) &&
      (response.status === 204 || response.status === 205 || isJsonMediaType);
    if (replayableJson) {
      // Never re-read the request body here: the handler already consumed it and clone() on a disturbed
      // body throws, turning success into a 500. The caller hashes pre-handler and passes it in.
      const responseBody: unknown =
        response.status !== 204 && response.status !== 205
          ? await response
              .clone()
              .json()
              .catch(() => null)
          : null;
      // Deferred store: the response returns without this RTT; the claim
      // heartbeat keeps ownership until the store lands (waiters poll the
      // claim, so a concurrent retry replays or waits correctly).
      const store = async () => {
        try {
          await storeIdempotencyResult(
            namespace,
            request,
            validatedKey,
            response,
            responseBody,
            bodyHash,
            claim,
            resultTtlSeconds,
          );
        } catch (error) {
          stopHeartbeat();
          await holdCompletedClaim(key, claim, error, resultTtlSeconds);
        } finally {
          stopHeartbeat();
        }
      };
      try {
        after(store);
        deferredStore = true;
      } catch {
        await store();
      }
    } else {
      stopHeartbeat();
      // Release the claim so retries are not blocked by a stored 5xx.
      await releaseClaim(key, claim);
    }
    response.headers.set("Idempotency-Key", validatedKey);
    return response;
  } catch (error) {
    await releaseClaim(key, claim);
    throw error;
  } finally {
    if (!deferredStore) stopHeartbeat();
  }
}
/** Waiter: replays the in-flight result, takes over a claim released by a 5xx/crash,
 * otherwise 409 tells the client to retry. */
async function waitForResult(
  namespace: string,
  request: NextRequest,
  validatedKey: string,
  options: IdempotencyOptions,
  handler: () => Promise<NextResponse>,
): Promise<NextResponse> {
  if (!redis) {
    // Without a shared store the first request has already returned; nothing to wait for.
    throw new ApiError({
      code: "idempotency_key_conflict",
      message: "Idempotency key is already being processed",
    });
  }
  const key = buildKey(namespace, request, validatedKey);
  const bodyHash = await cachedHashBody(request);
  const deadline = Date.now() + MAX_WAIT_SECONDS * 1000;
  while (Date.now() < deadline) {
    const raw = await redis.get<unknown>(key);
    const completed = parseIdempotencyRaw(raw, bodyHash);
    if (completed) return replayResponse(completed, validatedKey);
    if (raw !== null && raw !== undefined) {
      // Leader alive (processing claim): poll without burning claim attempts.
      await new Promise((resolve) =>
        setTimeout(
          resolve,
          PROCESSING_POLL_MS + Math.random() * PROCESSING_POLL_JITTER_MS,
        ),
      );
      continue;
    }
    // Claim released without a stored result (5xx or handler crash): take over.
    const claim = newClaim(bodyHash);
    const claimed = await redis.set(key, claim, {
      nx: true,
      ex: claimTtl(options),
    });
    if (claimed) {
      return runHandlerAsLeader(
        namespace,
        request,
        validatedKey,
        handler,
        bodyHash,
        claim,
        claimTtl(options),
        resultTtl(options),
      );
    }
    await new Promise((resolve) =>
      setTimeout(
        resolve,
        PROCESSING_POLL_MS + Math.random() * PROCESSING_POLL_JITTER_MS,
      ),
    );
  }
  throw new ApiError({
    code: "idempotency_key_conflict",
    message: "Idempotency key is still being processed; retry shortly",
  });
}
async function withIdempotency(
  namespace: string,
  request: NextRequest,
  options: IdempotencyOptions,
  handler: () => Promise<NextResponse>,
): Promise<NextResponse> {
  const idempotencyKey = getIdempotencyKey(request);
  const validatedKey = idempotencyKeyOrNull(idempotencyKey);
  if (idempotencyKey !== null && !validatedKey) {
    throw invalidKeyError();
  }
  if (!validatedKey) {
    return handler();
  }
  const bodyHash = await cachedHashBody(request);
  const key = buildKey(namespace, request, validatedKey);
  if (!redis) {
    // Production needs Redis for cross-instance dedup; dev/test fall open.
    if (isProduction()) {
      throw new ApiError({
        code: "internal_server_error",
        message: "Request coordination is unavailable. Please try again.",
      });
    }
    return handler();
  }
  // Atomic peek-or-claim: one RTT decides replay / leader / waiter.
  const claim = newClaim(bodyHash);
  const [peekStatus, peekRaw] = await redis.eval<[string, string], string[]>(
    PEEK_OR_CLAIM_LUA,
    [key],
    [claim, String(claimTtl(options))],
  );
  if (peekStatus !== "claimed") {
    const existing = parseIdempotencyRaw(peekRaw, bodyHash);
    if (existing) return replayResponse(existing, validatedKey);
    return waitForResult(namespace, request, validatedKey, options, handler);
  }
  return runHandlerAsLeader(
    namespace,
    request,
    validatedKey,
    handler,
    bodyHash,
    claim,
    claimTtl(options),
    resultTtl(options),
  );
}
async function requireIdempotencyKey(request: NextRequest): Promise<string> {
  const key = getIdempotencyKey(request);
  const validatedKey = idempotencyKeyOrNull(key);
  if (!validatedKey) {
    throw invalidKeyError(
      "Idempotency-Key header is required for this operation",
    );
  }
  return validatedKey;
}
/** `requireIdempotencyKey` rejects bad keys; secret-bearing responses are never replayable successes. */
export async function executeWithIdempotency(
  namespace: string,
  request: NextRequest,
  options: {
    requireIdempotencyKey?: boolean | undefined;
    processingTtlSeconds?: number | undefined;
    resultTtlSeconds?: number | undefined;
  },
  handler: () => Promise<NextResponse>,
): Promise<NextResponse> {
  if (!IDEMPOTENCY_METHODS.includes(request.method)) {
    return handler();
  }
  if (options.requireIdempotencyKey) {
    await requireIdempotencyKey(request);
  }
  return withIdempotency(namespace, request, options, handler);
}
