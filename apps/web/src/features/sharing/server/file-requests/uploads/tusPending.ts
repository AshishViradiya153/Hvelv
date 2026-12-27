import "server-only";

import { z } from "zod";

import { createLruCache } from "@/lib/lru";
import { redis } from "@/lib/redis";
import type { JsonObject } from "@/lib/types/jsonValue";

export type TusPendingContext = {
  linkId: string;
  organizationId?: string | undefined;
  organizationMetadata?: string | JsonObject | null | undefined;
  maxSizeBytes?: number | undefined;
  viewerId?: string | null | undefined;
  viewId?: string | null | undefined;
  replaceDocumentId?: string | null | undefined;
  updateMode?: "replace" | "version" | null | undefined;
  targetParentId?: string | null | undefined;
  relativePath?: string | null | undefined;
  boardItemId?: string | null | undefined;
  requestDestFolderId?: string | null | undefined;
};

const KEY_PREFIX = "file-request-tus:ctx:";

/** Cross-deploy drift guard: a shape mismatch is a cache miss, not a cast. */
const tusPendingContextSchema = z.object({
  linkId: z.string().min(1),
  organizationId: z.string().optional(),
  organizationMetadata: z
    .union([z.string(), z.record(z.string(), z.unknown()), z.null()])
    .optional(),
  // z.number() rejects non-finite values by default (zod v4).
  maxSizeBytes: z.number().optional(),
  viewerId: z.union([z.string(), z.null()]).optional(),
  viewId: z.union([z.string(), z.null()]).optional(),
  replaceDocumentId: z.union([z.string(), z.null()]).optional(),
  updateMode: z.enum(["replace", "version"]).nullish(),
  targetParentId: z.union([z.string(), z.null()]).optional(),
  relativePath: z.union([z.string(), z.null()]).optional(),
  boardItemId: z.union([z.string(), z.null()]).optional(),
  requestDestFolderId: z.union([z.string(), z.null()]).optional(),
});
// Align with MultiRegionS3Store TUS_EXPIRATION_PERIOD_MS (24h sweep).
const TUS_PENDING_TTL_SECONDS = 60 * 60 * 24;

type MemoryEntry = { value: TusPendingContext | null; expiresAtMs: number };
// Local LRU fallback if Redis is unavailable; same 24h TTL.
const memoryFallback = createLruCache<MemoryEntry>({ max: 500 });

function cacheKey(objectKey: string): string {
  return KEY_PREFIX + Buffer.from(objectKey, "utf8").toString("base64url");
}

function memoryTtlMs(): { ttlMs: number } {
  return { ttlMs: TUS_PENDING_TTL_SECONDS * 1000 };
}

export async function rememberTusPending(
  objectKey: string,
  pending: TusPendingContext,
): Promise<void> {
  const now = Date.now();
  memoryFallback.set(
    objectKey,
    {
      value: pending,
      expiresAtMs: now + TUS_PENDING_TTL_SECONDS * 1000,
    },
    memoryTtlMs(),
  );
  if (!redis) return;
  try {
    await redis.set(cacheKey(objectKey), JSON.stringify(pending), {
      ex: TUS_PENDING_TTL_SECONDS,
    });
  } catch (error) {
    // Fail the create retryable: a memory-only pending entry would strand
    // the upload on whichever instance receives the next PATCH.
    throw new Error("TUS pending store unavailable", { cause: error });
  }
}

export async function getTusPending(
  objectKey: string,
): Promise<TusPendingContext | undefined> {
  // Redis is authoritative; a local LRU can outlive a forget elsewhere.
  if (!redis) {
    const mem = memoryFallback.get(objectKey);
    return mem?.value ?? undefined;
  }
  let raw: string | null;
  try {
    raw = await redis.get<string>(cacheKey(objectKey));
  } catch {
    return undefined;
  }
  if (typeof raw !== "string" || raw.length === 0) return undefined;
  try {
    const validated = tusPendingContextSchema.safeParse(JSON.parse(raw));
    if (!validated.success) return undefined;
    return validated.data as TusPendingContext;
  } catch {
    return undefined;
  }
}

export async function forgetTusPending(objectKey: string): Promise<void> {
  const ttl = memoryTtlMs();
  memoryFallback.set(
    objectKey,
    { value: null, expiresAtMs: Date.now() + TUS_PENDING_TTL_SECONDS * 1000 },
    ttl,
  );
  if (!redis) return;
  try {
    await redis.del(cacheKey(objectKey));
  } catch {
    // The key TTL is the backstop.
  }
}
