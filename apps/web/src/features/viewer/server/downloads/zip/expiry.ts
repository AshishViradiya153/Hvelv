/** Pure expiry math, free of `server-only`. */

import { DOWNLOAD_TTL_MS } from "@hvelv/shared/lib/downloadTtl";

/** Default artifact lifetime; also the fallback expiry for COMPLETED rows
 *  persisted without one (legacy rows never swept otherwise). */
export { DOWNLOAD_TTL_MS };

/** Hard ceiling on total artifact lifetime, however often it is extended. */
const DOWNLOAD_MAX_LIFETIME_DAYS = 30;

function ttlMs(): number {
  return DOWNLOAD_TTL_MS;
}

function maxLifetimeMs(): number {
  return DOWNLOAD_MAX_LIFETIME_DAYS * 24 * 60 * 60 * 1000;
}

export function resolveFreshExpiries(now = Date.now()) {
  const at = new Date(now + ttlMs());
  return { artifactExpiresAt: at, accessExpiresAt: at };
}

export function resolveExtendedExpiry(
  args: { now?: number | undefined; createdAt?: Date | null | undefined } = {},
): Date {
  const now = args.now ?? Date.now();
  const extended = now + ttlMs();
  if (args.createdAt) {
    // Repeated extends must not keep an artifact alive forever.
    return new Date(
      Math.min(extended, args.createdAt.getTime() + maxLifetimeMs()),
    );
  }
  return new Date(extended);
}

/** The new window, never earlier than the current expiry (legacy rows can
 * carry a longer TTL and must not be shortened by "extend"). */
export function resolveExtendTarget(args: {
  currentExpiry: Date | null;
  createdAt: Date | null;
  now?: number | undefined;
}): Date {
  const extended = resolveExtendedExpiry({
    now: args.now,
    createdAt: args.createdAt,
  });
  if (args.currentExpiry && args.currentExpiry.getTime() > extended.getTime()) {
    return args.currentExpiry;
  }
  return extended;
}

/** A retry recreates only a closed window or a terminal export: a live one
 *  would queue a duplicate build and a second email. */
export function isRecreatableDownload(args: {
  status: string;
  artifactExpiresAt?: Date | null | undefined;
  accessExpiresAt?: Date | null | undefined;
  now?: number | undefined;
}): boolean {
  const expiry = args.artifactExpiresAt ?? args.accessExpiresAt;
  if (expiry && expiry.getTime() <= (args.now ?? Date.now())) return true;
  return ["FAILED", "EXPIRED", "CANCELLED", "REVOKED"].includes(args.status);
}

export function resolveViewerExpiries(
  linkExpiresAt?: Date | null,
  now = Date.now(),
) {
  const fresh = resolveFreshExpiries(now);
  if (
    linkExpiresAt &&
    linkExpiresAt.getTime() < fresh.artifactExpiresAt.getTime()
  ) {
    return {
      artifactExpiresAt: linkExpiresAt,
      accessExpiresAt: linkExpiresAt,
    };
  }
  return fresh;
}
