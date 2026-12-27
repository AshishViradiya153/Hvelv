import "server-only";

import { headers } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

import { authFromCore as auth, withAuth } from "@/features/auth/server";
import { ApiError, handleAndReturnError } from "@/lib/api/errors";
import { enforcePublicRateLimit } from "@/lib/api/publicRateLimit";
import { readJsonBody, requestId } from "@/lib/api/utils";

/** BA set-active returns raw org metadata; proxy it server-side and
 * forward only session cookies to the browser. */
async function handleSetActive(request: NextRequest) {
  try {
    await enforcePublicRateLimit({
      request,
      bucket: "org-set-active",
      limit: 30,
      windowSeconds: 60,
    });
    const body = await readJsonBody(request);
    const parsed = z
      .object({ organizationId: z.string().min(1).max(128) })
      .safeParse(body);
    if (!parsed.success) {
      throw new ApiError({
        code: "bad_request",
        message: "Invalid organization",
      });
    }
    const requestHeaders = new Headers(await headers());
    const response = await auth.api.setActiveOrganization({
      body: { organizationId: parsed.data.organizationId },
      headers: requestHeaders,
      asResponse: true,
    });
    if (!response.ok) {
      // Canonical envelope via the catch below (ad-hoc {error:string}
      // shapes break the client error parser).
      throw new ApiError({
        code: response.status === 404 ? "not_found" : "bad_request",
        message: "Could not switch organization",
      });
    }
    const result = NextResponse.json({ ok: true });
    for (const cookie of response.headers.getSetCookie()) {
      result.headers.append("set-cookie", cookie);
    }
    return result;
  } catch (error) {
    return handleAndReturnError(error, undefined, {
      requestId: requestId(request.headers),
      method: request.method,
      url: request.nextUrl.pathname,
    });
  }
}

export const POST = withAuth(handleSetActive, { scope: "user" });
