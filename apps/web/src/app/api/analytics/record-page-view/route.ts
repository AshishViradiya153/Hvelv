import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { withAuth } from "@/features/auth/server";
import { recordPageView } from "@/lib/actions/analytics";
import { ApiError, handleAndReturnError } from "@/lib/api/errors";
import { enforcePublicRateLimit } from "@/lib/api/publicRateLimit";
import { readJsonObjectBody } from "@/lib/api/readJsonObjectBody";
import { requestId } from "@/lib/api/utils";

/** Route wrapper so unload beacons (sendBeacon/keepalive) survive tab close. */
async function handleRecordPageView(request: NextRequest) {
  try {
    await enforcePublicRateLimit({
      request,
      bucket: "analytics-page-view",
      limit: 600,
      windowSeconds: 60,
    });
    const body = await readJsonObjectBody(request);

    const result = await recordPageView(body);

    if (result.success) {
      return NextResponse.json(result, { status: 200 });
    }
    throw new ApiError({
      code:
        "transient" in result && result.transient
          ? "internal_server_error"
          : "bad_request",
      message: result.error || "Failed to record page view",
    });
  } catch (error) {
    return handleAndReturnError(error, undefined, {
      requestId: requestId(request.headers),
      method: request.method,
      url: request.nextUrl.pathname,
    });
  }
}

export const POST = withAuth(handleRecordPageView, { scope: "public" });
