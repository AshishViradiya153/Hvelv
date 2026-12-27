import "server-only";

import { redis } from "@/lib/redis";

const PREFIX = "domain-connect:state:";

export async function consumeNonce(
  nonce: string,
  expiresAt: number,
): Promise<boolean> {
  if (!redis) return false;
  const ttl = Math.max(1, Math.ceil((expiresAt - Date.now()) / 1000));
  try {
    return Boolean(
      await redis.set(`${PREFIX}${nonce}`, "1", { nx: true, ex: ttl }),
    );
  } catch {
    return false;
  }
}
