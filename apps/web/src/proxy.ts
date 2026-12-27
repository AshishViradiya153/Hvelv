import { NextRequest, NextResponse } from "next/server";

import {
  isPasswordResetAuthPath,
  LOG_IN_PATH,
  safeRedirectPath,
  SKIP_SESSION_SEED_HEADER,
} from "@/features/auth";
import {
  cookieStoreFromHeader,
  hasSessionCookie,
  proxyRoute,
} from "@/features/auth/server";
import {
  EMBED_CONTEXT_COOKIE,
  EMBED_CONTEXT_HEADER,
  embedContextCookieOptions,
} from "@/lib/api/httpOnlyCookie";
import {
  buildCsp,
  createCspNonce,
  isCspNonceEnabled,
  passthrough,
} from "@/lib/proxy/csp";
import {
  appDomain,
  extractDomain,
  isCustomDomain,
  routeCustomDomain,
} from "@/lib/proxy/customDomain";

const RETURN_TO_QUERY_PARAM = "returnTo";

function metaHeaders(
  req: NextRequest,
  opts?: {
    skipSessionSeed?: boolean | undefined;
    csp?: string | undefined;
    nonce?: string | undefined;
    embedContext?: boolean | undefined;
  },
): Headers {
  const headers = new Headers(req.headers);
  headers.delete(SKIP_SESSION_SEED_HEADER);
  headers.delete("x-nonce");
  headers.delete(EMBED_CONTEXT_HEADER);
  headers.set("x-pathname", req.nextUrl.pathname + req.nextUrl.search);
  if (opts?.nonce) headers.set("x-nonce", opts.nonce);
  if (opts?.csp) headers.set("content-security-policy", opts.csp);
  if (opts?.skipSessionSeed) headers.set(SKIP_SESSION_SEED_HEADER, "1");
  if (opts?.embedContext) headers.set(EMBED_CONTEXT_HEADER, "1");
  return headers;
}

function nextMeta(
  req: NextRequest,
  opts?: {
    skipSessionSeed?: boolean | undefined;
    csp?: string | undefined;
    nonce?: string | undefined;
    embedContext?: boolean | undefined;
  },
): NextResponse {
  return NextResponse.next({ request: { headers: metaHeaders(req, opts) } });
}

function authRedirect(req: NextRequest, path: string): NextResponse {
  const safe = safeRedirectPath(path) ?? "/";
  const url = new URL(LOG_IN_PATH, req.url);
  url.searchParams.set(RETURN_TO_QUERY_PARAM, safe);
  return passthrough(NextResponse.redirect(url));
}

function isEmbedPath(path: string): boolean {
  return path.endsWith("/embed") && path.startsWith("/view/");
}

function hasSession(req: NextRequest): boolean {
  return hasSessionCookie(cookieStoreFromHeader(req.headers.get("cookie")));
}

export async function proxy(req: NextRequest) {
  const start = Date.now();
  const { nextUrl } = req;
  const host = req.headers.get("host") || "";
  const path = nextUrl.pathname;
  const domain = extractDomain(host);

  const withLatency = (res: NextResponse) => {
    res.headers.set("x-proxy-latency", `${Date.now() - start}`);
    return res;
  };

  const nonce = isCspNonceEnabled() ? createCspNonce() : undefined;

  const appDomainHost = appDomain();
  if (isCustomDomain(path, domain, appDomainHost)) {
    const customDomainResponse = routeCustomDomain(req, domain, path, {
      nonce,
    });
    if (customDomainResponse) return withLatency(customDomainResponse);
  }

  const route = proxyRoute(path);

  if (route.isPublic) {
    const embeddable = isEmbedPath(path);
    const csp = nonce ? buildCsp({ embeddable, nonce }) : undefined;
    const res = passthrough(
      nextMeta(req, {
        skipSessionSeed: true,
        csp,
        nonce,
        embedContext: embeddable,
      }),
      {
        embeddable,
        referrerPolicy: embeddable ? "no-referrer" : undefined,
        nonce,
      },
    );
    if (embeddable) {
      // Lets API handlers issue partitioned viewer-session cookies for
      // requests originating inside this cross-site iframe.
      res.cookies.set(EMBED_CONTEXT_COOKIE, "1", embedContextCookieOptions());
    }
    return withLatency(res);
  }

  const loggedIn = hasSession(req);

  if ((route.isProtected || route.isSessionRequired) && !loggedIn) {
    return withLatency(authRedirect(req, path + nextUrl.search));
  }

  if (route.isRoot && !loggedIn) {
    return withLatency(
      passthrough(NextResponse.redirect(new URL(LOG_IN_PATH, req.url))),
    );
  }

  const appCsp = nonce ? buildCsp({ embeddable: false, nonce }) : undefined;

  // Auth + app routes: Server Components handle org/invite.
  const skip = isPasswordResetAuthPath(path);
  return withLatency(
    passthrough(nextMeta(req, { skipSessionSeed: skip, csp: appCsp, nonce }), {
      nonce,
    }),
  );
}

export const config = {
  // /api is matcher-excluded; auth + ACL live in withAuth/withAction*.
  // Edge checks cookie shape only; real validation needs a shared cache.
  matcher: [
    "/((?!api(?:/|$)|monitoring(?:/|$)|_next/static|_next/image|favicon.ico|favicon-16x16.png|favicon-32x32.png|apple-touch-icon.png|brand-64x64.png|android-chrome-192x192.png|android-chrome-512x512.png|web-app-manifest-192x192.png|web-app-manifest-512x512.png|robots.txt|sitemap.xml|manifest.json|manifest.webmanifest|site.webmanifest|.well-known/).*)",
  ],
};
