import "server-only";

import { env } from "@/lib/env";

/** The app's signing secret. */
export function appSecret(): string {
  const secret = env.BETTER_AUTH_SECRET;
  if (!secret) {
    throw new Error("BETTER_AUTH_SECRET must be set");
  }
  return secret;
}

/** Secret scoped to one purpose (domain separation). */
export function scopedSecret(domain: string): string {
  return `${domain}:${appSecret()}`;
}
