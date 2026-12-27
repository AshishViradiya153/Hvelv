import "server-only";

import crypto from "node:crypto";
import {
  ERRORS,
  type Lock,
  type Locker,
  type RequestRelease,
} from "@tus/utils";

import type { RedisStore } from "@/lib/redis";
import { deleteIfOwner } from "@/lib/redisScripts";
import { throwTusError } from "@/lib/tusErrors";

interface RedisLockerOptions {
  acquireLockTimeout?: number | undefined;
  lockTtlMs?: number | undefined;
  redisClient: RedisStore;
}

const POLL_INTERVAL_MS = 250;
const POLL_JITTER_MS = 100;
const WATCH_INTERVAL_MS = 1000;
const RELEASE_REQUEST_TTL_MS = 10_000;

/** Owner-only extend; 2 = this holder was asked to release, 0 = lease lost. */
const WATCH_LEASE_LUA = `
if redis.call("GET", KEYS[1]) ~= ARGV[1] then return 0 end
redis.call("PEXPIRE", KEYS[1], ARGV[2])
if redis.call("GET", KEYS[2]) == ARGV[1] then return 2 end
return 1
`;

function requestReleaseKey(lockKey: string): string {
  return `requestRelease:${lockKey}`;
}

export class RedisLocker implements Locker {
  timeout: number;
  lockTtlMs: number;
  redisClient: RedisStore;

  constructor(options: RedisLockerOptions) {
    this.timeout = options.acquireLockTimeout ?? 1000 * 30;
    this.lockTtlMs = options.lockTtlMs ?? 1000 * 60 * 5;
    this.redisClient = options.redisClient;
  }

  newLock(id: string) {
    return new RedisLock(id, this, this.timeout, this.lockTtlMs);
  }
}

class RedisLock implements Lock {
  private token: string | null = null;
  private watcher: ReturnType<typeof setInterval> | null = null;

  private readonly lockKey: string;
  private readonly locker: RedisLocker;
  private readonly timeout: number;
  private readonly lockTtlMs: number;

  constructor(
    id: string,
    locker: RedisLocker,
    timeout: number,
    lockTtlMs: number,
  ) {
    this.lockKey = `tus-lock-${id}`;
    this.locker = locker;
    this.timeout = timeout;
    this.lockTtlMs = lockTtlMs;
  }

  async lock(
    signal: AbortSignal,
    requestRelease: RequestRelease,
  ): Promise<void> {
    if (signal.aborted) {
      throwTusError(ERRORS.ERR_LOCK_TIMEOUT);
    }

    const controller = new AbortController();
    const onAbort = () => controller.abort();
    signal.addEventListener("abort", onAbort, { once: true });
    const deadline = setTimeout(() => controller.abort(), this.timeout);

    try {
      const acquired = await this.acquireLock(
        requestRelease,
        controller.signal,
      );
      if (!acquired) {
        throwTusError(ERRORS.ERR_LOCK_TIMEOUT);
      }
    } finally {
      clearTimeout(deadline);
      signal.removeEventListener("abort", onAbort);
    }
  }

  private async acquireLock(
    requestRelease: RequestRelease,
    signal: AbortSignal,
  ): Promise<boolean> {
    const { redisClient } = this.locker;
    const token = crypto.randomUUID();
    const releaseKey = requestReleaseKey(this.lockKey);
    // Read through a call: the checker narrows `signal.aborted` to false at
    // the loop head even though abort can fire during the awaits below.
    const wasAborted = (): boolean => signal.aborted;

    while (!signal.aborted) {
      const acquired = await redisClient.set(this.lockKey, token, {
        nx: true,
        px: this.lockTtlMs,
      });

      if (acquired) {
        if (wasAborted()) {
          await this.releaseIfOwner(token);
          return false;
        }
        this.token = token;
        // A pending request was aimed at the previous holder, not us.
        await redisClient.del(releaseKey).catch(() => 0);
        this.startWatcher(token, requestRelease);
        return true;
      }

      const current = await redisClient.get(this.lockKey).catch(() => null);
      if (current) {
        await redisClient
          .set(releaseKey, current, { px: RELEASE_REQUEST_TTL_MS })
          .catch(() => null);
      }

      await sleep(POLL_INTERVAL_MS + Math.random() * POLL_JITTER_MS, signal);
    }

    return false;
  }

  async unlock(): Promise<void> {
    const token = this.token;
    if (!token) return;
    this.stopWatcher();
    this.token = null;
    // The TTL is the backstop if this fails.
    await this.releaseIfOwner(token).catch(() => {});
  }

  private startWatcher(token: string, requestRelease: RequestRelease): void {
    let released = false;
    this.watcher = setInterval(() => {
      void this.locker.redisClient
        .eval<[string, string], number>(
          WATCH_LEASE_LUA,
          [this.lockKey, requestReleaseKey(this.lockKey)],
          [token, String(this.lockTtlMs)],
        )
        .then((state) => {
          // A tick still in flight when unlock() ran sees the deleted key.
          if (this.token !== token) return;
          // Contender waiting, or lease lost: stop writing either way.
          if (Number(state) !== 1 && !released) {
            released = true;
            this.stopWatcher();
            void Promise.resolve()
              .then(() => requestRelease())
              .catch(() => {});
          }
        })
        .catch(() => {
          // Transient: the lease TTL covers many missed ticks.
        });
    }, WATCH_INTERVAL_MS);
    this.watcher.unref();
  }

  private stopWatcher(): void {
    if (!this.watcher) return;
    clearInterval(this.watcher);
    this.watcher = null;
  }

  private async releaseIfOwner(token: string): Promise<void> {
    await deleteIfOwner(this.locker.redisClient, this.lockKey, token);
  }
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(finish, ms);
    signal.addEventListener("abort", finish, { once: true });

    function finish() {
      clearTimeout(timer);
      signal.removeEventListener("abort", finish);
      resolve();
    }
  });
}
