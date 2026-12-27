import "server-only";

import { Redis as UpstashRedis } from "@upstash/redis";

import { env } from "@/lib/env";

interface RedisPipeline {
  set(key: string, value: unknown, opts?: RedisSetOptions): RedisPipeline;
  get(key: string): RedisPipeline;
  del(...keys: string[]): RedisPipeline;
  exec(): Promise<unknown>;
}

interface RedisSetOptions {
  ex?: number | undefined;
  px?: number | undefined;
  nx?: boolean | undefined;
}

/** Redis operations the app uses; keeps the vendor SDK out of domain code. */
export interface RedisStore {
  get<T = unknown>(key: string): Promise<T | null>;
  set(key: string, value: unknown, opts?: RedisSetOptions): Promise<unknown>;
  del(...keys: string[]): Promise<number>;
  mget<T extends unknown[] = (string | null)[]>(...keys: string[]): Promise<T>;
  expire(key: string, seconds: number): Promise<number>;
  getdel<T = unknown>(key: string): Promise<T | null>;
  // Facade mirrors ioredis: callers pin both the arg tuple and result type.
  // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters
  eval<TArgs extends unknown[] = unknown[], TResult = unknown>(
    script: string,
    keys: string[],
    args: TArgs,
  ): Promise<TResult>;
  pipeline(): RedisPipeline;
  hgetall<T extends Record<string, unknown> = Record<string, unknown>>(
    key: string,
  ): Promise<T | null>;
  hget<T = unknown>(key: string, field: string): Promise<T | null>;
  hset(key: string, value: Record<string, unknown>): Promise<number>;
  hincrby(key: string, field: string, increment: number): Promise<number>;
  smembers<T extends unknown[] = string[]>(key: string): Promise<T>;
  sadd(key: string, ...members: string[]): Promise<number>;
  srem(key: string, ...members: string[]): Promise<number>;
}

function createUpstashStore(url: string, token: string): RedisStore {
  const client = new UpstashRedis({
    url,
    token,
    readYourWrites: true,
    keepAlive: true,
    retry: { retries: 0 },
    signal: () => AbortSignal.timeout(2000),
  });
  const store: RedisStore = client;
  return store;
}

export const redis =
  env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN
    ? createUpstashStore(
        env.UPSTASH_REDIS_REST_URL,
        env.UPSTASH_REDIS_REST_TOKEN,
      )
    : null;
