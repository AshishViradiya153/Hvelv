/** Client-safe helpers: do not import server-only `@hvelv/env` here. */

export function isProduction(): boolean {
  return process.env.NODE_ENV === "production";
}

/** `next build` also runs with NODE_ENV=production: runtime-only guards must
 *  not require production secrets just to compile. */
export function isBuildPhase(): boolean {
  return process.env["NEXT_PHASE"] === "phase-production-build";
}

export function cookieSecure(): boolean {
  return isProduction();
}

export function isVercel(): boolean {
  return process.env["VERCEL"] === "1";
}

/** Canonical app origin; trailing slash is kept — callers strip it if needed. */
export function getAppUrl(): string {
  return process.env["NEXT_PUBLIC_APP_URL"] || "http://localhost:3000";
}

/** Canonical app origin, without a trailing slash. */
export function getAppOrigin(): string {
  return getAppUrl().replace(/\/+$/, "");
}
