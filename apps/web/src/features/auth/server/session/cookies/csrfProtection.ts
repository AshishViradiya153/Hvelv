import "server-only";

import { NextRequest } from "next/server";

import {
  cookieStoreFromHeader,
  hasSessionCookie,
} from "@/features/auth/server/session/cookies/sessionCookie";
import {
  isSchemeDowngrade,
  isTrustedOrigin,
  parseOrigin,
} from "@/features/auth/server/session/origins";
import { ApiError } from "@/lib/api/errors";
import { env } from "@/lib/env";

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/** Host comes from `host` unless a trusted forwarder rewrites it. */
function requestHost(headers: Headers): string | null {
  const host = headers.get("host")?.trim();
  return host ? host.toLowerCase() : null;
}

function extensionOrigins(): string[] {
  return (env.EXTENSION_ALLOWED_IDS ?? "")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);
}

function isCrossSiteRequest(request: NextRequest): boolean {
  if (!MUTATING_METHODS.has(request.method.toUpperCase())) return false;

  const secFetchSite = request.headers.get("sec-fetch-site")?.toLowerCase();
  if (secFetchSite === "cross-site") return true;
  if (secFetchSite === "same-origin" || secFetchSite === "none") return false;
  // "same-site" includes sibling subdomains, so prove the origin.

  const originHeader = request.headers.get("origin");
  if (!originHeader) {
    const referer = request.headers.get("referer");
    if (referer) {
      const refererOrigin = parseOrigin(referer);
      if (!refererOrigin) return true;
      return !isTrustedOrigin(refererOrigin);
    }
    // No origin/referer: only a cookie-carrying request can be forged.
    const cookies = cookieStoreFromHeader(request.headers.get("cookie"));
    return hasSessionCookie(cookies);
  }

  // Extension origins are not http(s) URLs; match them before parsing.
  if (extensionOrigins().includes(originHeader)) return false;

  const origin = parseOrigin(originHeader);
  if (!origin) return true;

  if (isSchemeDowngrade(origin)) return true;

  if (origin.host === requestHost(request.headers)) return false;

  if (isTrustedOrigin(origin)) return false;

  return true;
}

export function rejectCrossSiteRequest(request: NextRequest): void {
  if (isCrossSiteRequest(request)) {
    throw new ApiError({
      code: "forbidden",
      message: "Request origin is not allowed",
    });
  }
}
