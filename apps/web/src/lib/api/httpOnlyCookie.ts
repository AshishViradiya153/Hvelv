import "server-only";

import type { NextRequest, NextResponse } from "next/server";

import { cookieSecure } from "@/lib/env/envAccessors";

/** Embed-context signals set only by the proxy (header on the SSR embed doc, partitioned cookie on its
 * response). They only select cookie attributes for viewer sessions; they carry no authority. */
export const EMBED_CONTEXT_COOKIE = "hvelv_embed_ctx";
export const EMBED_CONTEXT_HEADER = "x-hvelv-embed-context";

export function embedContextCookieOptions() {
  return {
    path: "/api",
    maxAge: 60 * 60 * 2,
    httpOnly: true,
    // CHIPS requires Secure + SameSite=None + Partitioned.
    secure: true,
    sameSite: "none" as const,
    partitioned: true,
  };
}

function hasEmbedContextCookie(cookieHeader: string | null): boolean {
  if (!cookieHeader) return false;
  return cookieHeader
    .split(";")
    .some((part) => part.trim().startsWith(`${EMBED_CONTEXT_COOKIE}=`));
}

/** True when the request originates from the dedicated embed viewer. */
export function isPartitionedEmbedContext(
  input:
    | NextRequest
    | Headers
    | { cookies: { get: (name: string) => { value: string } | undefined } }
    | { headers: Headers },
): boolean {
  const headers =
    input instanceof Headers ? input : (input as { headers?: Headers }).headers;
  if (headers?.get(EMBED_CONTEXT_HEADER) === "1") return true;

  const maybeCookies = (
    input as {
      cookies?: {
        get?: (name: string) => { value: string } | undefined;
      };
    }
  ).cookies;
  if (maybeCookies && typeof maybeCookies.get === "function") {
    return Boolean(maybeCookies.get(EMBED_CONTEXT_COOKIE)?.value);
  }
  return hasEmbedContextCookie(headers?.get("cookie") ?? null);
}

export type HttpOnlyCookieOptions = {
  /** CHIPS variant for cross-site iframes. Viewer-session cookies only. */
  partitioned?: boolean | undefined;
};

function cookieAttrs(opts?: HttpOnlyCookieOptions) {
  if (opts?.partitioned) {
    return { secure: true, sameSite: "none" as const, partitioned: true };
  }
  return { secure: cookieSecure(), sameSite: "lax" as const };
}

/** One place for the security flags on credential cookies. */
export function setHttpOnlyCookie(
  response: NextResponse,
  name: string,
  value: string,
  maxAgeSec: number,
  opts?: HttpOnlyCookieOptions,
): void {
  response.cookies.set(name, value, {
    path: "/",
    maxAge: maxAgeSec,
    httpOnly: true,
    ...cookieAttrs(opts),
  });
}

export function clearHttpOnlyCookie(
  response: NextResponse,
  name: string,
  opts?: HttpOnlyCookieOptions,
): void {
  setHttpOnlyCookie(response, name, "", 0, opts);
}
