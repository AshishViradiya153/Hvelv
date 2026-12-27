import "server-only";

import { sha256Hex } from "@/lib/crypto/sha256";
import { hashEmailAnchor } from "@/lib/emails/keys";
import { redis } from "@/lib/redis";

export const MAX_LINK_VIEW_EMAILS_PER_HOUR = 100;
export const MAX_RECIPIENT_VIEW_EMAILS_PER_DAY = 50;

/** Rotating-identity spam caps; counted once per logical send (marker key). */
export async function applyViewVelocityCap(args: {
  linkId: string;
  messageKey: string;
  recipientEmails: string[];
}): Promise<string[] | null> {
  if (!redis) return args.recipientEmails;
  const redisClient = redis;
  try {
    const incrWindow = async (key: string, ttlSec: number): Promise<number> =>
      redisClient.eval<[number], number>(
        `local v = redis.call("INCR", KEYS[1]) if v == 1 then redis.call("EXPIRE", KEYS[1], ARGV[1]) end return v`,
        [key],
        [ttlSec],
      );
    const now = new Date();
    const linkKey = `docview-cap:link:${args.linkId}:${now.toISOString().slice(0, 13)}`;
    const dayBucket = now.toISOString().slice(0, 10);
    const countedKey = `docview-cap:counted:${sha256Hex(args.messageKey)}`;
    const firstCount =
      (await redisClient.eval<[number], string | null>(
        `return redis.call("SET", KEYS[1], "1", "NX", "EX", ARGV[1])`,
        [countedKey],
        [3600],
      )) === "OK";
    const linkCount = firstCount
      ? await incrWindow(linkKey, 3_600)
      : Number((await redisClient.get(linkKey)) ?? 0);
    if (linkCount > MAX_LINK_VIEW_EMAILS_PER_HOUR) {
      console.warn("[emails] doc-view link velocity cap hit", {
        linkId: args.linkId,
        linkCount,
      });
      return null;
    }
    const allowedRecipients: string[] = [];
    for (const recipient of args.recipientEmails) {
      const rcptKey = `docview-cap:rcpt:${hashEmailAnchor(recipient.toLowerCase())}:${dayBucket}`;
      const rcptCount = firstCount
        ? await incrWindow(rcptKey, 86_400)
        : Number((await redisClient.get(rcptKey)) ?? 0);
      if (rcptCount <= MAX_RECIPIENT_VIEW_EMAILS_PER_DAY) {
        allowedRecipients.push(recipient);
      }
    }
    if (allowedRecipients.length === 0) {
      console.warn("[emails] doc-view recipient velocity cap hit", {
        linkId: args.linkId,
      });
      return null;
    }
    return allowedRecipients;
  } catch {
    // Redis unavailable: send uncapped rather than lose the notification.
    return args.recipientEmails;
  }
}
