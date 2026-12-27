import "server-only";

import { redis } from "@/lib/redis";

/** Svix retries and replays are bounded by this one-shot claim key. */
const TTL_SEC = 24 * 60 * 60;

const key = (svixId: string) => `webhook:resend:${svixId}`;

export async function claimResendEvent(svixId: string): Promise<boolean> {
  if (!redis) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("Webhook replay protection is unavailable");
    }
    return true;
  }
  try {
    return Boolean(
      await redis.set(key(svixId), "1", { nx: true, ex: TTL_SEC }),
    );
  } catch (error) {
    if (process.env.NODE_ENV === "production") throw error;
    return true;
  }
}

export async function releaseResendEvent(svixId: string): Promise<void> {
  if (!redis) return;
  try {
    await redis.del(key(svixId));
  } catch {
    // TTL is the backstop.
  }
}
