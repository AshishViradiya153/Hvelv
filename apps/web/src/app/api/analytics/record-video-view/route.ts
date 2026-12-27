import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { withAuth } from "@/features/auth/server";
import { recordVideoView } from "@/lib/actions/analytics";
import { ApiError, handleAndReturnError } from "@/lib/api/errors";
import { enforcePublicRateLimit } from "@/lib/api/publicRateLimit";
import { readJsonObjectBody } from "@/lib/api/readJsonObjectBody";
import { requestId } from "@/lib/api/utils";

/** Route wrapper so unload beacons (sendBeacon/keepalive) survive tab close. */
async function handleRecordVideoView(request: NextRequest) {
  try {
    await enforcePublicRateLimit({
      request,
      bucket: "analytics-video-view",
      limit: 120,
      windowSeconds: 60,
    });
    const body = await readJsonObjectBody(request);

    const result = await recordVideoView(body);

    if (result.success) {
      return NextResponse.json(result, { status: 200 });
    }
    throw new ApiError({
      code:
        "transient" in result && result.transient
          ? "internal_server_error"
          : "bad_request",
      message: result.error || "Failed to record video view",
    });
  } catch (error) {
    return handleAndReturnError(error, undefined, {
      requestId: requestId(request.headers),
      method: request.method,
      url: request.nextUrl.pathname,
    });
  }
}

export const POST = withAuth(handleRecordVideoView, { scope: "public" });
