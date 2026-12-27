import "server-only";

import { createHash, timingSafeEqual } from "node:crypto";

/** Constant-time comparison; both sides are digested so length mismatches cannot leak via timing. */
export function secureEqual(a: string, b: string): boolean {
  const digest = (value: string) =>
    createHash("sha256").update(value, "utf8").digest();
  return timingSafeEqual(digest(a), digest(b));
}
