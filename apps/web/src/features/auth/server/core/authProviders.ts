import "server-only";

import {
  appleServerCredentials,
  hasAppleServerCredentials,
} from "@/features/auth/server/oauth/appleClientSecret";
import { secondaryStorage } from "@/features/auth/server/session/cookies/secondaryStorage";
import { env } from "@/lib/env";
import {
  getAppOrigin,
  isBuildPhase,
  isProduction,
  isVercel,
} from "@/lib/env/envAccessors";
import { warnTrustedProxyHeader } from "@/lib/env/warnTrustedProxyHeader";
import { hasUsableTrustedProxyCidrs } from "@/lib/utils/getIp";

function oauthCredentials(
  clientId: string | undefined,
  clientSecret: string | undefined,
): { clientId: string; clientSecret: string } | null {
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

export function assertAppleConfig(): void {
  const publicClientId = process.env["NEXT_PUBLIC_APPLE_CLIENT_ID"]?.["trim"]();
  if (!publicClientId) return;
  if (!hasAppleServerCredentials()) {
    console.error(
      "[auth] NEXT_PUBLIC_APPLE_CLIENT_ID is set, but APPLE_TEAM_ID/APPLE_KEY_ID/APPLE_PRIVATE_KEY are incomplete - the Apple sign-in button will render without a working provider.",
    );
    return;
  }
  const serverClientId = env.APPLE_CLIENT_ID?.trim();
  if (serverClientId && publicClientId !== serverClientId) {
    throw new Error(
      `[auth] NEXT_PUBLIC_APPLE_CLIENT_ID ("${publicClientId}") does not match APPLE_CLIENT_ID ("${serverClientId}")`,
    );
  }
}
// Resolved once: guards decide registration, values configure it.
export const googleOAuth = oauthCredentials(
  env.GOOGLE_CLIENT_ID,
  env.GOOGLE_CLIENT_SECRET,
);

export const linkedInOAuth = oauthCredentials(
  env.LINKEDIN_CLIENT_ID,
  env.LINKEDIN_CLIENT_SECRET,
);

export const appleOAuth = appleServerCredentials();
if (isProduction() && !isBuildPhase() && !secondaryStorage) {
  throw new Error(
    "UPSTASH_REDIS_REST_* must be set in production: auth rate limits and the verification cache are Redis-backed.",
  );
}
if (isProduction() && !process.env["NEXT_PUBLIC_APP_URL"]?.["trim"]()) {
  throw new Error(
    "NEXT_PUBLIC_APP_URL must be set in production: it is the canonical origin for cookies, CSRF/trusted-origin checks, and generated links.",
  );
}
if (isProduction()) {
  // BA derives trusted origins from BETTER_AUTH_URL while app CSRF trusts
  // NEXT_PUBLIC_APP_URL — divergence silently breaks every browser auth POST.
  const appUrl = process.env["NEXT_PUBLIC_APP_URL"]?.trim() ?? "";
  const authUrl = env.BETTER_AUTH_URL?.trim() ?? "";
  const sameOrigin = ((): boolean => {
    try {
      return !!authUrl && new URL(authUrl).origin === new URL(appUrl).origin;
    } catch {
      return false;
    }
  })();
  if (!sameOrigin) {
    throw new Error(
      "BETTER_AUTH_URL must be set in production and share NEXT_PUBLIC_APP_URL's origin: Better Auth derives trusted origins from it while app CSRF trusts NEXT_PUBLIC_APP_URL.",
    );
  }
}
// Local production-mode runs (`pnpm start` on localhost) have no proxy to
// trust; deployed origins must declare one (fail-closed boot, see below).
const appHostIsLocal = (() => {
  try {
    return ["localhost", "127.0.0.1", "::1"].includes(
      new URL(getAppOrigin()).hostname,
    );
  } catch {
    return false;
  }
})();
if (
  isProduction() &&
  !isVercel() &&
  !appHostIsLocal &&
  !process.env["TRUSTED_PROXY_HEADER"]?.["trim"]()
) {
  // Without a trusted proxy header every IP-keyed rate-limit bucket
  // collapses into one shared "unknown" bucket (global auth DoS).
  throw new Error(
    "TRUSTED_PROXY_HEADER must be set in production off Vercel: IP rate limits need a trusted client-IP source.",
  );
}
if (
  isProduction() &&
  !isVercel() &&
  !appHostIsLocal &&
  process.env["TRUSTED_PROXY_HEADER"]?.["trim"]() &&
  !hasUsableTrustedProxyCidrs()
) {
  // A trusted header with no declared proxy addresses trusts the rightmost
  // hop blindly — a directly-connecting client forges its IP and bypasses
  // IP allowlists and rate limits.
  throw new Error(
    "TRUSTED_PROXY_CIDRS must list the proxy addresses when TRUSTED_PROXY_HEADER is set in production off Vercel.",
  );
}
// Non-production: warn on the same misconfig instead of throwing.
warnTrustedProxyHeader();
