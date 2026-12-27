import "server-only";

import { getTrustedAppOrigin } from "@/features/auth/shared/flows/safeRedirect.ts";
import { env } from "@/lib/env";

/** Server actions and HTTP share one allowlist. */

export type Origin = {
  /** `host[:port]`, default ports normalised away by the URL parser. */
  host: string;
  /** Scheme without the trailing colon, e.g. "https". */
  protocol: string;
};

export function parseOrigin(raw: string): Origin | null {
  try {
    const url = new URL(raw);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return {
      host: url.host.toLowerCase(),
      protocol: url.protocol.slice(0, -1),
    };
  } catch {
    return null;
  }
}

function configuredOrigins(): string[] {
  const raw = [
    getTrustedAppOrigin(),
    env.CSRF_ALLOWED_ORIGINS,
    env.AUTH_TRUSTED_ORIGINS,
  ];
  return raw
    .flatMap((value) => (value ? value.split(",") : []))
    .map((value) => value.trim())
    .filter(Boolean);
}

/** Host + port matter: cookies are not port-scoped. */
function trustedOrigins(): Origin[] {
  const origins = new Map<string, Origin>();
  for (const raw of configuredOrigins()) {
    // A bare host means the default port for its scheme.
    const parsed = parseOrigin(raw.includes("://") ? raw : `https://${raw}`);
    if (!parsed) continue;
    origins.set(`${parsed.protocol}://${parsed.host}`, parsed);
  }
  return [...origins.values()];
}

/** Loopback host (port stripped): forwarded ports change the port, not the host. */
function isLoopbackHost(host: string): boolean {
  // IPv6 hosts are bracketed when they come from a URL; strip only after `]`.
  const hostname = host.startsWith("[")
    ? host.slice(0, host.indexOf("]") + 1)
    : host.replace(/:\d+$/, "");
  return (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "[::1]" ||
    hostname === "::1"
  );
}

export function isTrustedOrigin(origin: Origin): boolean {
  return trustedOrigins().some(
    (trusted) =>
      (trusted.host === origin.host && trusted.protocol === origin.protocol) ||
      // Loopback deploys via forwarded ports (SSH remotes) change only the
      // port. Cookies are port-agnostic, so tolerate any loopback port when
      // the configured origin is loopback; real domains keep exact matching.
      (trusted.protocol === origin.protocol &&
        isLoopbackHost(trusted.host) &&
        isLoopbackHost(origin.host)),
  );
}

/** Origin header, or Referer when absent. */
function requestOrigin(
  origin: string | null,
  referer: string | null,
): Origin | null {
  if (origin) return parseOrigin(origin);
  if (referer) return parseOrigin(referer);
  return null;
}

/** Whether a state-changing request may come from this origin. */
export function isTrustedRequestOrigin(
  origin: string | null,
  referer: string | null,
): boolean {
  const parsed = requestOrigin(origin, referer);
  return parsed ? isTrustedOrigin(parsed) : false;
}

/** A downgraded `http://` origin on an `https://` host is a different origin. */
export function isSchemeDowngrade(origin: Origin): boolean {
  return trustedOrigins().some(
    (trusted) =>
      trusted.host === origin.host && trusted.protocol !== origin.protocol,
  );
}
