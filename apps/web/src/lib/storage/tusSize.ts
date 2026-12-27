import "server-only";

import { chunkArray } from "@/lib/async/mapWithConcurrency";
import { redis } from "@/lib/redis";

/** S3-confirmed TUS sizes, cached so bulk-create avoids HEADs. */
const TTL_SEC = 24 * 60 * 60;

const KEY_CHUNK = 500;

const sizeKey = (objectKey: string) => `tus:size:${objectKey}`;

const targetKey = (objectKey: string) => `tus:target:${objectKey}`;

/** Storage target stamped into TUS metadata and verified at finish, so finalize stamps
 * versions with the bucket the bytes landed in even if storage rotated meanwhile. */
export async function rememberTusTarget(
  objectKey: string,
  targetMetadataJson: string,
): Promise<void> {
  if (!redis || !targetMetadataJson) return;
  try {
    await redis.set(targetKey(objectKey), targetMetadataJson, { ex: TTL_SEC });
  } catch {
    // Best effort: finalize falls back to resolving from current metadata.
  }
}

export async function readTusTargets(
  objectKeys: readonly string[],
): Promise<Map<string, string>> {
  const targets = new Map<string, string>();
  const client = redis;
  if (!client || objectKeys.length === 0) return targets;
  try {
    const chunksList = chunkArray(objectKeys, KEY_CHUNK);
    const chunkValues = await Promise.all(
      chunksList.map((chunk) =>
        client.mget<(string | null)[]>(...chunk.map(targetKey)),
      ),
    );
    const values = chunkValues.flat();
    objectKeys.forEach((objectKey, index) => {
      const raw = values[index];
      if (typeof raw === "string" && raw) targets.set(objectKey, raw);
    });
  } catch {
    // Fall back to resolving from current org metadata at finalize.
  }
  return targets;
}

export async function rememberTusSize(
  objectKey: string,
  bytes: number,
): Promise<void> {
  if (!redis || !Number.isFinite(bytes) || bytes <= 0) return;
  try {
    await redis.set(sizeKey(objectKey), bytes, { ex: TTL_SEC });
  } catch {
    // Best effort: a miss only costs one HEAD downstream.
  }
}

export async function readTusSizes(
  objectKeys: readonly string[],
): Promise<Map<string, number>> {
  const sizes = new Map<string, number>();
  const client = redis;
  if (!client || objectKeys.length === 0) return sizes;
  try {
    const chunksList = chunkArray(objectKeys, KEY_CHUNK);
    const chunkValues = await Promise.all(
      chunksList.map((chunk) =>
        client.mget<(number | string | null)[]>(...chunk.map(sizeKey)),
      ),
    );
    const values = chunkValues.flat();
    objectKeys.forEach((objectKey, index) => {
      const raw = values[index];
      const size =
        typeof raw === "number" ? raw : raw == null ? Number.NaN : Number(raw);
      if (Number.isFinite(size) && size > 0) sizes.set(objectKey, size);
    });
  } catch {
    // Fall back to HEAD for every key.
  }
  return sizes;
}

export async function forgetTusSizes(
  objectKeys: readonly string[],
): Promise<void> {
  const client = redis;
  if (!client || objectKeys.length === 0) return;
  try {
    await Promise.all(
      chunkArray(objectKeys, KEY_CHUNK).map((chunk) =>
        client.del(...chunk.map(sizeKey)),
      ),
    );
  } catch {
    // TTL is the backstop.
  }
}

export async function forgetTusTargets(
  objectKeys: readonly string[],
): Promise<void> {
  const client = redis;
  if (!client || objectKeys.length === 0) return;
  try {
    await Promise.all(
      chunkArray(objectKeys, KEY_CHUNK).map((chunk) =>
        client.del(...chunk.map(targetKey)),
      ),
    );
  } catch {
    // TTL is the backstop.
  }
}
