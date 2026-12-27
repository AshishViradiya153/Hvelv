import "server-only";

import { createHash } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

import { readCappedBytes } from "@/lib/api/bodyLimit";
import { ApiError, handleAndReturnError } from "@/lib/api/errors";
import { enforcePublicRateLimit } from "@/lib/api/publicRateLimit";
import { requestId } from "@/lib/api/utils";
import { isProduction } from "@/lib/env/envAccessors";
import {
  hostedImageHost,
  IMAGE_PROXY_HOSTS,
} from "@/lib/storage/hostedImageUrl";
import { ifNoneMatchSatisfied } from "@/lib/storage/httpEtag";
import { fetchPublicUrl } from "@/lib/storage/safeFetch";
import { MAX_IMAGE_BYTES } from "@/lib/utils/file/imageLimits";

const STATIC_ALLOWED_DOMAINS = IMAGE_PROXY_HOSTS;

/** Loopback in production would let any caller make the server fetch its own ports. */
const DEV_ALLOWED_DOMAINS = ["localhost", "127.0.0.1"] as const;

const MAX_REDIRECTS = 3;

// MAX_IMAGE_BYTES (10MB) prevents memory exhaustion; see imageLimits.

/** Served from our origin: a navigated-to SVG must not run script here. */
const IMAGE_CSP = "default-src 'none'; style-src 'unsafe-inline'; sandbox";

function allowedDomains(): string[] {
  const hostedImageDomain = hostedImageHost();
  return [
    ...STATIC_ALLOWED_DOMAINS,
    ...(isProduction() ? [] : DEV_ALLOWED_DOMAINS),
    ...(hostedImageDomain ? [hostedImageDomain] : []),
  ];
}

function assertAllowedImageUrl(urlObj: URL): void {
  const isAllowed = allowedDomains().some(
    (domain) => urlObj.hostname === domain,
  );

  if (!isAllowed) {
    throw new ApiError({ code: "forbidden", message: "Domain not allowed" });
  }

  if (
    urlObj.protocol !== "https:" &&
    !(urlObj.protocol === "http:" && urlObj.hostname === "localhost")
  ) {
    throw new ApiError({ code: "bad_request", message: "Invalid protocol" });
  }
}

function upstreamFailed(): ApiError {
  return new ApiError({
    code: "image_fetch_failed",
    message: "Failed to fetch image",
  });
}

/** Redirects followed manually; each hop re-checked against the allowlist. */
async function fetchImage(url: string): Promise<Response> {
  let currentUrl = url;

  // One pinned-DNS hop at a time; the loop re-checks the allowlist per hop.
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const response = await fetchPublicUrl(currentUrl, {
      timeoutMs: 10_000,
      maxRedirects: 0,
      validateHop: assertAllowedImageUrl,
    }).catch((error: unknown) => {
      if (error instanceof ApiError) throw error;
      const timedOut =
        error instanceof Error &&
        /timed out|abort|timeout/i.test(error.message || error.name);
      throw timedOut
        ? new ApiError({ code: "image_timeout", message: "Request timeout" })
        : upstreamFailed();
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) throw upstreamFailed();

      let nextUrl: URL;
      try {
        nextUrl = new URL(location, currentUrl);
      } catch {
        throw upstreamFailed();
      }

      // Redirects cannot jump the allowlist or downgrade to HTTP.
      assertAllowedImageUrl(nextUrl);
      await response.body?.cancel().catch(() => undefined);
      currentUrl = nextUrl.toString();
      continue;
    }

    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      throw upstreamFailed();
    }

    return response;
  }

  throw upstreamFailed();
}

async function handleGetImageProxy(request: NextRequest) {
  try {
    await enforcePublicRateLimit({
      request,
      bucket: "image-proxy",
      limit: 60,
      windowSeconds: 60,
    });
    const searchParams = request.nextUrl.searchParams;
    const url = searchParams.get("url");

    if (!url) {
      throw new ApiError({
        code: "bad_request",
        message: "Missing url parameter",
      });
    }

    let urlObj: URL;
    try {
      urlObj = new URL(url);
    } catch {
      throw new ApiError({
        code: "bad_request",
        message: "Invalid URL format",
      });
    }

    assertAllowedImageUrl(urlObj);

    const imageResponse = await fetchImage(url);

    const contentType =
      imageResponse.headers.get("content-type") || "image/jpeg";

    if (!contentType.startsWith("image/")) {
      await imageResponse.body?.cancel().catch(() => undefined);
      throw new ApiError({
        code: "bad_request",
        message: "URL does not point to an image",
      });
    }

    // Streamed with a running cap — a lying Content-Length can't fill memory.
    const imageBuffer = await readCappedBytes(
      imageResponse,
      MAX_IMAGE_BYTES,
      "Image exceeds maximum allowed size",
    );

    // Content-aware ETag — a replaced image at the same URL gets a fresh ETag.
    const etag = `"${createHash("sha256")
      .update(contentType)
      .update("\0")
      .update(imageBuffer)
      .digest("base64url")}"`;
    if (ifNoneMatchSatisfied(request.headers.get("if-none-match"), etag)) {
      return new NextResponse(null, {
        status: 304,
        headers: {
          ETag: etag,
          "Cache-Control":
            "public, max-age=86400, stale-while-revalidate=604800",
        },
      });
    }

    return new NextResponse(imageBuffer, {
      headers: {
        "Content-Type": contentType,
        "Content-Security-Policy": IMAGE_CSP,
        "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
        "CDN-Cache-Control":
          "public, max-age=86400, stale-while-revalidate=604800",
        "Vercel-CDN-Cache-Control":
          "public, max-age=86400, stale-while-revalidate=604800",
        ETag: etag,
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    // Typed upstream failures keep their code; the rest reports as a 500 with its stack.
    return handleAndReturnError(error, undefined, {
      requestId: requestId(request.headers),
      method: request.method,
      url: request.nextUrl.pathname,
    });
  }
}

export { handleGetImageProxy };
