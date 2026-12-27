import { NextResponse, type NextRequest } from "next/server";

import { handleAndReturnError } from "@/lib/api/errors";
import { enforcePublicRateLimit } from "@/lib/api/publicRateLimit";
import { requestId } from "@/lib/api/utils";

export async function GET(request: NextRequest) {
  try {
    await enforcePublicRateLimit({
      request,
      bucket: "health",
      limit: 600,
      windowSeconds: 60,
    });
    return NextResponse.json(
      { data: { status: "pass" } },
      {
        status: 200,
        headers: { "Cache-Control": "no-store" },
      },
    );
  } catch (error) {
    return handleAndReturnError(error, undefined, {
      requestId: requestId(request.headers),
    });
  }
}
