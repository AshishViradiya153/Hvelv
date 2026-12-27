import "server-only";

import { hasAppleServerCredentials } from "@/features/auth/server/oauth/appleClientSecret";
import { env } from "@/lib/env";
import { getAppOrigin, isProduction } from "@/lib/env/envAccessors";

export function getAuthTrustedOrigins(request?: Request): string[] {
  const trustedOrigins = [];
  const envTrustedOrigins = env.AUTH_TRUSTED_ORIGINS;
  if (envTrustedOrigins) {
    trustedOrigins.push(
      ...envTrustedOrigins
        .split(",")
        .map((origin) => origin.trim().replace(/\/$/, ""))
        .filter(Boolean),
    );
  }
  // Loopback deployments are reached through forwarded ports (SSH remotes,
  // fallback ports), so the browser origin rarely equals the canonical one.
  // Wildcard loopback only: real domains keep exact-origin trust.
  if (isLoopbackAppUrl()) {
    trustedOrigins.push("http://localhost:*", "http://127.0.0.1:*");
    // Passkeys require the exact origin (wildcards don't count), and the
    // forwarded request carries the browser's origin.
    const requestOrigin = request ? toOrigin(request.url) : null;
    if (requestOrigin && isLoopbackOrigin(requestOrigin)) {
      trustedOrigins.push(requestOrigin);
    }
  }
  if (hasAppleServerCredentials()) {
    trustedOrigins.push("https://appleid.apple.com");
  }
  return trustedOrigins;
}

function toOrigin(raw: string): string | null {
  try {
    return new URL(raw).origin;
  } catch {
    return null;
  }
}

function isLoopbackOrigin(origin: string): boolean {
  try {
    const { hostname } = new URL(origin);
    return (
      hostname === "localhost" ||
      hostname === "127.0.0.1" ||
      hostname === "::1" ||
      hostname.endsWith(".localhost")
    );
  } catch {
    return false;
  }
}

/** True when the canonical app URL is loopback (local dev / forwarded-port deploys). */
function isLoopbackAppUrl(): boolean {
  return isLoopbackOrigin(getAppOrigin());
}

// Passkey rpID/origin = browser origin; fail boot in prod if missing.
function resolveWebAuthnOrigin(): string {
  const raw = process.env["NEXT_PUBLIC_APP_URL"];
  if (!raw) {
    if (isProduction()) {
      throw new Error(
        "NEXT_PUBLIC_APP_URL must be set in production (required for passkey rpID/origin)",
      );
    }
    return "http://localhost:3000";
  }
  try {
    return new URL(raw).origin;
  } catch {
    if (isProduction()) {
      throw new Error(
        `NEXT_PUBLIC_APP_URL is not a valid URL: "${raw}" (required for passkey rpID/origin)`,
      );
    }
    return "http://localhost:3000";
  }
}

export const webAuthnOrigin = resolveWebAuthnOrigin();

export function getWebAuthnRpId(): string {
  const override = env.WEBAUTHN_RP_ID?.trim();
  let hostname: string;
  try {
    hostname = new URL(webAuthnOrigin).hostname;
  } catch {
    hostname = "localhost";
  }
  if (override) {
    // The rpID must be the canonical host or a parent domain of it;
    // anything else silently breaks every passkey ceremony.
    if (hostname !== override && !hostname.endsWith(`.${override}`)) {
      throw new Error(
        `[auth] WEBAUTHN_RP_ID ("${override}") must be the app hostname ("${hostname}") or a parent domain of it`,
      );
    }
    return override;
  }
  return hostname;
}

export function getWebAuthnOrigins(): string[] {
  // Canonical origin only: WebAuthn requires suffix-match with rpID, so extra trusted origins
  // (previews, tenant subdomains) can never complete a ceremony — only widen phishing surface.
  const origins = new Set<string>([webAuthnOrigin]);
  if (!isProduction()) origins.add("http://localhost:3000");
  return [...origins];
}
