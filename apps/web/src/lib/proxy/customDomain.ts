import { NextRequest, NextResponse } from "next/server";

import { cleanDomain } from "@hvelv/shared/lib/domain";

import { SKIP_SESSION_SEED_HEADER } from "@/features/auth/shared/core/authRoutes";
import {
  EMBED_CONTEXT_COOKIE,
  EMBED_CONTEXT_HEADER,
  embedContextCookieOptions,
} from "@/lib/api/httpOnlyCookie";
import { getAppUrl } from "@/lib/env/envAccessors";

import { buildCsp, passthrough } from "./csp";

const LOCAL_DOMAINS = ["localhost", "127.0.0.1"] as const;

export const INVITE_QUERY_PARAM = "invite=1";
export const INVITE_REDIRECT_TTL_SEC = 60;

const STATIC_PATH_PREFIXES = [
  "/api/",
  "/_next/",
  "/_static/",
  "/favicon.ico",
  "/favicon-16x16.png",
  "/favicon-32x32.png",
  "/apple-touch-icon.png",
  "/brand-64x64.png",
  "/android-chrome-192x192.png",
  "/android-chrome-512x512.png",
  "/web-app-manifest-192x192.png",
  "/web-app-manifest-512x512.png",
  "/robots.txt",
  "/sitemap.xml",
  "/manifest.json",
  "/manifest.webmanifest",
  "/site.webmanifest",
  "/.well-known/",
] as const;

function isExcludedPath(pathname: string): boolean {
  return STATIC_PATH_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

function appDomain(): string | null {
  const appUrl = getAppUrl();
  if (!appUrl || appUrl === "http://localhost:3000") {
    if (!process.env["NEXT_PUBLIC_APP_URL"]) return null;
  }

  try {
    const url = new URL(appUrl);
    return url.hostname.toLowerCase() || null;
  } catch (error) {
    console.warn(
      "Failed to parse main app domain from NEXT_PUBLIC_APP_URL:",
      error,
    );
    return null;
  }
}

export function extractDomain(host: string): string {
  return cleanDomain(host);
}

export function isCustomDomain(
  pathname: string,
  domain: string,
  mainAppDomain: string | null,
): boolean {
  if (isExcludedPath(pathname)) return false;
  if (pathname.startsWith("/view/")) return false;
  if (pathname.startsWith("/welcome/")) return false;
  if (pathname.startsWith("/api/auth/")) return false;

  if (mainAppDomain && domain === mainAppDomain) return false;
  if (LOCAL_DOMAINS.includes(domain as (typeof LOCAL_DOMAINS)[number]))
    return false;
  if (domain.startsWith("localhost")) return false;

  return domain.includes(".") || domain.includes(".local");
}

function rewriteWithMeta(
  req: NextRequest,
  rewriteUrl: URL,
  opts?: {
    skipSessionSeed?: boolean | undefined;
    csp?: string | undefined;
    nonce?: string | undefined;
    embedContext?: boolean | undefined;
  },
): NextResponse {
  const requestHeaders = new Headers(req.headers);
  const requestUrl = new URL(req.url);
  requestHeaders.delete(SKIP_SESSION_SEED_HEADER);
  requestHeaders.delete("x-nonce");
  requestHeaders.delete(EMBED_CONTEXT_HEADER);
  requestHeaders.set("x-pathname", requestUrl.pathname + requestUrl.search);
  if (opts?.nonce) requestHeaders.set("x-nonce", opts.nonce);
  if (opts?.csp) requestHeaders.set("content-security-policy", opts.csp);
  if (opts?.skipSessionSeed) {
    requestHeaders.set(SKIP_SESSION_SEED_HEADER, "1");
  }
  if (opts?.embedContext) {
    requestHeaders.set(EMBED_CONTEXT_HEADER, "1");
  }
  return NextResponse.rewrite(rewriteUrl, {
    request: {
      headers: requestHeaders,
    },
  });
}

export function routeCustomDomain(
  req: NextRequest,
  domain: string,
  pathname: string,
  opts?: { nonce?: string | undefined },
): NextResponse | null {
  const normalizedPathname = pathname.replace(/\/$/, "") || "/";
  const nonce = opts?.nonce;

  const pass = (
    rewriteUrl: URL,
    passOpts: {
      embeddable?: boolean | undefined;
      embedContext?: boolean | undefined;
      skipSessionSeed?: boolean | undefined;
      referrerPolicy?: string | undefined;
    },
  ) => {
    const csp = nonce
      ? buildCsp({ embeddable: passOpts.embeddable, nonce })
      : undefined;
    return passthrough(
      rewriteWithMeta(req, rewriteUrl, {
        skipSessionSeed: passOpts.skipSessionSeed,
        csp,
        nonce,
        embedContext: passOpts.embedContext,
      }),
      { ...passOpts, nonce },
    );
  };

  const embedMatch = normalizedPathname.match(/^\/embed\/([^/]+)$/);
  if (embedMatch?.[1]) {
    const rewriteUrl = new URL(req.url);
    rewriteUrl.pathname = `/view/${embedMatch[1]}/embed`;
    const res = pass(rewriteUrl, {
      embeddable: true,
      embedContext: true,
      skipSessionSeed: true,
      referrerPolicy: "no-referrer",
    });
    res.cookies.set(EMBED_CONTEXT_COOKIE, "1", embedContextCookieOptions());
    return res;
  }

  // Canonical viewer routes are NOT frameable (clickjacking): only the
  // dedicated /embed/:key route above may be framed, matching app-host
  // policy where /view/* is frame-deny except */embed.
  const documentRouteMatch = normalizedPathname.match(
    /^\/([^/]+)\/document\/([^/]+)$/,
  );
  if (documentRouteMatch) {
    const [, rawKey, documentId] = documentRouteMatch;
    if (rawKey && documentId) {
      const rewriteUrl = new URL(req.url);
      rewriteUrl.pathname = `/${domain}/${rawKey}/document/${documentId}`;
      return pass(rewriteUrl, {
        skipSessionSeed: true,
        referrerPolicy: "no-referrer",
      });
    }
  }

  const rawKey = normalizedPathname.slice(1) || "";

  if (!rawKey || rawKey.trim() === "") {
    const rewriteUrl = new URL(req.url);
    rewriteUrl.pathname = `/${domain}`;
    return pass(rewriteUrl, { referrerPolicy: "no-referrer" });
  }

  const rewriteUrl = new URL(req.url);
  rewriteUrl.pathname = `/${domain}/${rawKey}`;
  return pass(rewriteUrl, {
    skipSessionSeed: true,
    referrerPolicy: "no-referrer",
  });
}

export { appDomain };
