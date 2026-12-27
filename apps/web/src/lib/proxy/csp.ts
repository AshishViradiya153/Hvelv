import { NextResponse } from "next/server";

import { isProduction } from "@/lib/env/envAccessors";

type SecurityHeaderOptions = {
  frameDeny?: boolean | undefined;
  /** Viewer routes need no-referrer; other pages keep the strict-origin default. */
  referrerPolicy?: string | undefined;
};

/** Always on in production; the rollback switch is dev-only. */
export function isCspNonceEnabled(): boolean {
  if (isProduction()) return true;
  const raw = process.env["CSP_NONCE_ENABLED"];
  return raw !== "false" && raw !== "0";
}

/** 128-bit base64 nonce (CSP spec minimum); Web Crypto + `btoa` stay Edge-safe. */
export function createCspNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes));
}

function securityHeaders(
  res: NextResponse,
  opts?: SecurityHeaderOptions,
): void {
  if (opts?.frameDeny !== false) {
    res.headers.set("X-Frame-Options", "DENY");
  } else {
    res.headers.delete("X-Frame-Options");
  }
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set(
    "Referrer-Policy",
    opts?.referrerPolicy ?? "strict-origin-when-cross-origin",
  );
  res.headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=(), publickey-credentials-get=(self), publickey-credentials-create=(self)",
  );

  if (isProduction()) {
    res.headers.set(
      "Strict-Transport-Security",
      "max-age=31536000; includeSubDomains; preload",
    );
  }
}

export function buildCsp(opts?: {
  embeddable?: boolean | undefined;
  nonce?: string | null | undefined;
}): string {
  const stripeScript =
    "https://js.stripe.com https://*.js.stripe.com https://maps.googleapis.com";
  const stripeFrames =
    "https://js.stripe.com https://*.js.stripe.com https://hooks.stripe.com https://checkout.stripe.com https://*.stripe.com";
  const stripeConnect =
    "https://api.stripe.com https://*.stripe.com https://maps.googleapis.com";
  // Embeds are allowed (custom domains need them) but never over plain HTTP.
  const frameAncestors = opts?.embeddable
    ? "frame-ancestors 'self' https:"
    : "frame-ancestors 'none'";

  // React dev-mode reconstructs callstacks via eval(); production never gets this.
  const devEval =
    process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : "";
  // HMR connects over a local WebSocket; production needs no ws: source at all.
  const devWs =
    process.env.NODE_ENV === "development"
      ? " ws://localhost:* wss://localhost:*"
      : "";

  const nonce = opts?.nonce;
  const scriptSrc = nonce
    ? `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${devEval} https://accounts.google.com https://apis.google.com https://cdnjs.cloudflare.com ${stripeScript}`
    : `script-src 'self' 'unsafe-inline'${devEval} https://accounts.google.com https://apis.google.com https://cdnjs.cloudflare.com ${stripeScript}`;
  const scriptSrcElem = nonce
    ? `script-src-elem 'self' 'nonce-${nonce}' 'strict-dynamic'${devEval} https://cdnjs.cloudflare.com ${stripeScript}`
    : `script-src-elem 'self' 'unsafe-inline'${devEval} https://cdnjs.cloudflare.com ${stripeScript}`;

  const directives = [
    "default-src 'self'",
    scriptSrc,
    scriptSrcElem,
    // React never needs inline handlers; this blocks <img onerror=...> XSS.
    "script-src-attr 'none'",
    "worker-src 'self' blob: https://cdnjs.cloudflare.com",
    "style-src 'self' 'unsafe-inline' https://accounts.google.com",
    "img-src 'self' data: https: blob: lh3.googleusercontent.com https://ssl.gstatic.com",
    "media-src 'self' https: blob:",
    "font-src 'self' data:",
    `connect-src 'self' https://accounts.google.com https://oauth2.googleapis.com https://www.googleapis.com https://cdnjs.cloudflare.com https://*.amazonaws.com https://*.r2.cloudflarestorage.com https://*.digitaloceanspaces.com https://*.backblazeb2.com https://*.wasabisys.com https://*.linodeobjects.com https://*.vultrobjects.com https://*.scw.cloud https://*.your-objectstorage.com https://api.trigger.dev ${stripeConnect}${devWs} blob:`,
    `frame-src 'self' https://accounts.google.com https://oauth2.googleapis.com ${stripeFrames}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' https://accounts.google.com",
    frameAncestors,
    ...(isProduction() ? ["upgrade-insecure-requests"] : []),
    "report-uri /api/csp-report",
    "report-to csp-endpoint",
  ];

  return directives.join("; ");
}

function cspHeaders(
  res: NextResponse,
  opts?: {
    embeddable?: boolean | undefined;
    nonce?: string | null | undefined;
  },
): void {
  res.headers.set("Content-Security-Policy", buildCsp(opts));
  res.headers.set("Reporting-Endpoints", 'csp-endpoint="/api/csp-report"');
  res.headers.set(
    "Report-To",
    '{"group":"csp-endpoint","max_age":10886400,"endpoints":[{"url":"/api/csp-report"}]}',
  );
  res.headers.set("Cross-Origin-Opener-Policy", "unsafe-none");
  res.headers.set("Cross-Origin-Embedder-Policy", "unsafe-none");
  res.headers.set("Cross-Origin-Resource-Policy", "cross-origin");
}

export function passthrough(
  res: NextResponse,
  opts?: {
    embeddable?: boolean | undefined;
    referrerPolicy?: string | undefined;
    nonce?: string | null | undefined;
  },
): NextResponse {
  if (opts?.embeddable) {
    securityHeaders(res, {
      frameDeny: false,
      referrerPolicy: opts.referrerPolicy,
    });
    cspHeaders(res, { embeddable: true, nonce: opts.nonce });
  } else {
    securityHeaders(res, { referrerPolicy: opts?.referrerPolicy });
    cspHeaders(res, { embeddable: false, nonce: opts?.nonce });
  }
  return res;
}
