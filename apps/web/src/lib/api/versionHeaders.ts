import "server-only";

import type { NextRequest } from "next/server";

import { HVELV_API_VERSION } from "@hvelv/shared/application";

import { ApiError } from "@/lib/api/errors";

/** Reject unknown version pins only on /api/v1; internal routes are unaffected. */
export function checkApiVersion(request: NextRequest): void {
  if (!request.nextUrl.pathname.startsWith("/api/v1")) return;
  const pinned = request.headers.get("hvelv-version")?.trim();
  if (pinned && pinned !== HVELV_API_VERSION) {
    throw new ApiError({
      code: "bad_request",
      message: `Unsupported Hvelv-Version "${pinned}". Supported: "${HVELV_API_VERSION}".`,
    });
  }
}

/** Published version stamped on every response the API gateway emits (v1 and dashboard-internal). */
export function stampApiVersion(response: { headers: Headers }): void {
  response.headers.set("Hvelv-Version", HVELV_API_VERSION);
}
