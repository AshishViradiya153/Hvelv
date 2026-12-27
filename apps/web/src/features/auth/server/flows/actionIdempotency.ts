import "server-only";

import { createHash } from "node:crypto";

import { extendIfOwner } from "@/lib/redisScripts";
import { stableStringify } from "@/lib/utils/stableStringify";

/** Redis key scoped to (user, org, action, client key). */

export const ACTION_IDEMPOTENCY_TTL = 60 * 60 * 24; // 24h
const ACTION_PROCESSING = "__processing__";
export const ACTION_PROCESSING_TTL = 60;
/** How long a follower waits for the leader's result before giving up. */
const ACTION_CLAIM_WAIT_SECONDS = 10;
/** Poll interval while waiting for the leader. */
const ACTION_CLAIM_POLL_MS = 250;
const ACTION_CLAIM_HEARTBEAT_MS = 20_000;

export function actionFingerprint(
  handler: (...args: never[]) => unknown,
  actionId?: string | undefined,
): string {
  return createHash("sha256")
    .update(
      actionId ? `id\0${actionId}` : `${handler.name}\0${handler.toString()}`,
    )
    .digest("hex")
    .slice(0, 16);
}

/** A replay is only valid for the same payload. */
export function actionParamsHash(params: unknown): string {
  let raw: string;
  try {
    raw = stableStringify(params);
  } catch {
    raw = String(params);
  }
  return createHash("sha256").update(raw).digest("hex").slice(0, 32);
}

/** The stored shape under an idempotency key. */
export interface StoredActionOutcome {
  paramsHash: string;
  result: unknown;
  /** Result contained a one-time secret and must never be replayed. */
  redacted?: boolean | undefined;
}

export function isStoredActionOutcome(
  value: unknown,
): value is StoredActionOutcome {
  return (
    typeof value === "object" &&
    value !== null &&
    "result" in value &&
    "paramsHash" in value
  );
}

export function actionIdempotencyKey(args: {
  userId: string;
  organizationId: string | null;
  fingerprint: string;
  key: string;
}): string {
  const org = args.organizationId ?? "-";
  return `action:idempotency:${args.userId}:${org}:${args.fingerprint}:${args.key}`;
}

/** Claim token: only the request that took it can release it. */
export function actionClaim(): string {
  return `${ACTION_PROCESSING}:${crypto.randomUUID()}`;
}

/** Whether a stored value is an in-flight claim rather than a result. */
export function isActionClaim(value: unknown): boolean {
  return typeof value === "string" && value.startsWith(ACTION_PROCESSING);
}

/** The slice of the redis client the claim protocol needs. */
export type ClaimRedis = {
  get(key: string): Promise<unknown>;
  set(
    key: string,
    value: unknown,
    opts?: { nx?: boolean | undefined; ex?: number | undefined },
  ): Promise<unknown>;
};

export type LeaseRedis = ClaimRedis & {
  // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters -- mirrors RedisStore.eval shape
  eval<TArgs extends unknown[] = unknown[], TResult = unknown>(
    script: string,
    keys: string[],
    args: TArgs,
  ): Promise<TResult>;
};

export function startClaimHeartbeat(
  redis: LeaseRedis,
  key: string,
  claim: string,
): () => void {
  const timer = setInterval(() => {
    void Promise.resolve(
      extendIfOwner(redis, key, claim, ACTION_PROCESSING_TTL),
    ).catch(() => undefined);
  }, ACTION_CLAIM_HEARTBEAT_MS);
  timer.unref();
  return () => clearInterval(timer);
}

export type ClaimWaitOutcome<TResult = unknown> =
  /** The leader finished: replay its result. */
  | { kind: "replay"; result: TResult }
  /** The leader failed and released the claim: this request may run it. */
  | { kind: "claimed"; claim: string }
  /** The leader is still running: running the handler too would duplicate it. */
  | { kind: "conflict" };

/** Waits for the leader, then takes over only if it failed. */
export async function waitForActionClaim<TResult = unknown>(opts: {
  redis: ClaimRedis;
  redisKey: string;
  readResult: () => Promise<TResult | null>;
  waitSeconds?: number | undefined;
  pollMs?: number | undefined;
}): Promise<ClaimWaitOutcome<TResult>> {
  const waitSeconds = opts.waitSeconds ?? ACTION_CLAIM_WAIT_SECONDS;
  const pollMs = opts.pollMs ?? ACTION_CLAIM_POLL_MS;
  const deadline = Date.now() + waitSeconds * 1000;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, pollMs));
    const result = await opts.readResult();
    if (result) return { kind: "replay", result };
    const claim = actionClaim();
    const taken = await opts.redis.set(opts.redisKey, claim, {
      nx: true,
      ex: ACTION_PROCESSING_TTL,
    });
    if (taken) return { kind: "claimed", claim };
  }
  return { kind: "conflict" };
}
