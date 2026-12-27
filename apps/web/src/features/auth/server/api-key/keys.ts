import "server-only";

import { createHmac, randomBytes } from "node:crypto";

import { env } from "@/lib/env";

const LIVE_PREFIX = "hv_live_";

/** Domain separation: the same secret never hashes two different purposes. */
const PEPPER_DOMAIN = "apikey:v1";

function pepperRing(): string[] {
  const current = env.API_KEY_PEPPER ?? env.BETTER_AUTH_SECRET;
  if (!current) {
    throw new Error("BETTER_AUTH_SECRET must be set");
  }
  const previous = env.API_KEY_PEPPER ? env.API_KEY_PEPPER_PREVIOUS : undefined;
  return [...new Set([current, ...(previous ? [previous] : [])])];
}

function digestWithPepper(pepper: string, secret: string): string {
  return createHmac("sha256", `${PEPPER_DOMAIN}:${pepper}`)
    .update(secret)
    .digest("hex");
}

function randomSecret(): string {
  return `${LIVE_PREFIX}${randomBytes(32).toString("base64url")}`;
}

export function mintSecret(): {
  secret: string;
  prefix: string;
} {
  const secret = randomSecret();
  return { secret, prefix: secret.slice(0, 14) };
}

export function hashSecret(secret: string): string {
  return digestWithPepper(pepperRing()[0] as string, secret);
}

export function hashSecretCandidates(secret: string): string[] {
  return pepperRing().map((pepper) => digestWithPepper(pepper, secret));
}

export function parseBearer(headers: Headers): string | null {
  const raw = headers.get("authorization");
  if (!raw) return null;
  return /^bearer\s+(\S+)\s*$/i.exec(raw)?.[1] ?? null;
}
