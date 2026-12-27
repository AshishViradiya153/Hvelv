import "server-only";

import { randomUUID } from "node:crypto";
import { gunzipSync, gzipSync } from "node:zlib";
import type { z } from "zod";

import { redis } from "@/lib/redis";

export const DEFAULT_CACHE_TTL_SEC = 45;

/** Spreads expiries so a burst of writes does not expire in one wave. */
const TTL_JITTER_SEC = 10;

/** Bound every interactive Redis call; a slow cache must not stall a request. */
const REDIS_TIMEOUT_MS = 800;

/** Keep each chunk well below the HTTP adapter's per-request body limit. */
const DEFAULT_MAX_CHUNK_JSON_BYTES = 300_000;

/** Keep each pipeline under the HTTP adapter's ~1 MB body limit. */
const DEFAULT_MAX_PIPELINE_BODY_BYTES = 700_000;

function ttlWithJitter(ttlSec: number): number {
  return ttlSec + Math.floor(Math.random() * TTL_JITTER_SEC);
}

function withTimeout<T>(promise: Promise<T>, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<T>((resolve) => {
    timer = setTimeout(() => resolve(fallback), REDIS_TIMEOUT_MS);
  });
  return Promise.race([promise, timeout]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

export async function readCachedValue<T>(
  key: string,
  schema: z.ZodType<T>,
): Promise<T | null> {
  if (!redis) return null;
  try {
    const raw = await withTimeout(redis.get<unknown>(key), null);
    const parsed = schema.safeParse(raw);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export async function writeCachedValue(
  key: string,
  value: unknown,
  ttlSec: number = DEFAULT_CACHE_TTL_SEC,
): Promise<void> {
  if (!redis) return;
  try {
    await withTimeout(
      redis.set(key, JSON.stringify(value), { ex: ttlWithJitter(ttlSec) }),
      undefined,
    );
  } catch {
    return;
  }
}

/** A cached value stored at one key. */
export interface JsonCache<T> {
  read(key: string): Promise<T | null>;
  write(key: string, value: T): Promise<void>;
}

/** Metadata that points a reader at its chunk keys. */
export interface ChunkedMetadata {
  generation: string;
  chunks: number;
}

/** Metadata at `key` plus gzipped chunks at `key:chunk:${generation}:${index}`. */
export interface ChunkedJsonCache<Metadata, Chunk> {
  read(key: string): Promise<{ metadata: Metadata; chunks: Chunk[] } | null>;
  write(
    key: string,
    value: {
      chunks: Chunk[];
      /** Builds the metadata document once the chunk split is known. */
      metadata: (info: { generation: string; chunks: number }) => Metadata;
    },
  ): Promise<void>;
}

export interface ChunkingConfig<Metadata extends ChunkedMetadata, Chunk> {
  metadataSchema: z.ZodType<Metadata>;
  /** Validates one stored chunk value (an array of items). */
  chunkSchema: z.ZodType<Chunk[]>;
  maxChunkJsonBytes?: number;
  maxPipelineBodyBytes?: number;
}

export interface CacheConfig<T> {
  ttlSec?: number;
  schema: z.ZodType<T>;
}

export interface ChunkedCacheConfig<Metadata extends ChunkedMetadata, Chunk> {
  ttlSec?: number;
  chunking: ChunkingConfig<Metadata, Chunk>;
}

/** One cache helper for whole-value and chunked Redis-backed JSON caches. */
export function createJsonCache<T>(config: CacheConfig<T>): JsonCache<T>;
export function createJsonCache<Metadata extends ChunkedMetadata, Chunk>(
  config: ChunkedCacheConfig<Metadata, Chunk>,
): ChunkedJsonCache<Metadata, Chunk>;
export function createJsonCache(
  config: CacheConfig<unknown> | ChunkedCacheConfig<ChunkedMetadata, unknown>,
): JsonCache<unknown> | ChunkedJsonCache<ChunkedMetadata, unknown> {
  const ttlSec = config.ttlSec ?? DEFAULT_CACHE_TTL_SEC;
  if ("chunking" in config) {
    return createChunkedCache(config.chunking, ttlSec);
  }
  return {
    read: (key: string) => readCachedValue(key, config.schema),
    write: (key: string, value: unknown) =>
      writeCachedValue(key, value, ttlSec),
  };
}

export function encodeCacheValue(value: unknown): string {
  const serialized = JSON.stringify(value);
  return JSON.stringify({
    version: 1,
    compressed: gzipSync(Buffer.from(serialized, "utf8")).toString("base64"),
  });
}

export function decodeCacheValue(raw: unknown): unknown {
  try {
    const parsed = (typeof raw === "string" ? JSON.parse(raw) : raw) as {
      version?: unknown;
      compressed?: unknown;
    } | null;
    if (
      !parsed ||
      parsed.version !== 1 ||
      typeof parsed.compressed !== "string"
    ) {
      return null;
    }
    const serialized = gunzipSync(
      Buffer.from(parsed.compressed, "base64"),
    ).toString("utf8");
    return JSON.parse(serialized) as unknown;
  } catch {
    return null;
  }
}

function chunkKey(cacheKey: string, generation: string, index: number): string {
  return `${cacheKey}:chunk:${generation}:${index}`;
}

/** Greedily packs serialized chunks under the per-value byte budget. */
export function chunkByJsonBytes<Chunk>(
  chunks: Chunk[],
  maxBytes: number,
): Chunk[][] {
  const grouped: Chunk[][] = [];
  let current: Chunk[] = [];
  let currentBytes = 2; // []

  for (const chunk of chunks) {
    const chunkBytes = Buffer.byteLength(JSON.stringify(chunk)) + 1;
    if (current.length > 0 && currentBytes + chunkBytes > maxBytes) {
      grouped.push(current);
      current = [];
      currentBytes = 2;
    }
    current.push(chunk);
    currentBytes += chunkBytes;
  }

  if (current.length > 0) grouped.push(current);
  return grouped;
}

function createChunkedCache<Metadata extends ChunkedMetadata, Chunk>(
  config: ChunkingConfig<Metadata, Chunk>,
  ttlSec: number,
): ChunkedJsonCache<Metadata, Chunk> {
  const maxChunkJsonBytes =
    config.maxChunkJsonBytes ?? DEFAULT_MAX_CHUNK_JSON_BYTES;
  const maxPipelineBodyBytes =
    config.maxPipelineBodyBytes ?? DEFAULT_MAX_PIPELINE_BODY_BYTES;

  return {
    async read(key) {
      const client = redis;
      if (!client) return null;
      try {
        const parsedMetadata = config.metadataSchema.safeParse(
          decodeCacheValue(await client.get<unknown>(key)),
        );
        if (!parsedMetadata.success) return null;
        const metadata = parsedMetadata.data;

        const pipeline = client.pipeline();
        for (let index = 0; index < metadata.chunks; index += 1) {
          pipeline.get(chunkKey(key, metadata.generation, index));
        }
        const chunkValues = (await pipeline.exec()) as unknown[];

        const chunks: Chunk[] = [];
        for (const value of chunkValues) {
          const parsed = config.chunkSchema.safeParse(decodeCacheValue(value));
          if (!parsed.success) return null;
          chunks.push(...parsed.data);
        }

        return { metadata, chunks };
      } catch {
        return null;
      }
    },

    async write(key, value) {
      const client = redis;
      if (!client) return;

      const generation = randomUUID();
      const grouped = chunkByJsonBytes(value.chunks, maxChunkJsonBytes);
      const metadata = value.metadata({
        generation,
        chunks: grouped.length,
      });
      const ttl = ttlWithJitter(ttlSec);

      try {
        let pipeline = client.pipeline();
        let bodyBytes = 0;
        for (let index = 0; index < grouped.length; index += 1) {
          const encoded = encodeCacheValue(grouped[index]);
          pipeline.set(chunkKey(key, generation, index), encoded, {
            ex: ttl,
          });
          bodyBytes += encoded.length;
          if (bodyBytes >= maxPipelineBodyBytes) {
            await pipeline.exec();
            pipeline = client.pipeline();
            bodyBytes = 0;
          }
        }
        if (bodyBytes > 0) await pipeline.exec();
        await client.set(key, encodeCacheValue(metadata), { ex: ttl });
      } catch {
        // Swallow Redis write errors; reads are fail-open too.
      }
    },
  };
}
