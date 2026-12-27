import { NextResponse, type NextRequest } from "next/server";

import { ERROR_BASE_URI, ERROR_CATALOG } from "@hvelv/shared/api/error-codes";

import { handleAndReturnError } from "@/lib/api/errors";
import { enforcePublicRateLimit } from "@/lib/api/publicRateLimit";
import { requestId } from "@/lib/api/utils";
import { checkApiVersion, stampApiVersion } from "@/lib/api/versionHeaders";

export async function GET(request: NextRequest) {
  try {
    checkApiVersion(request);
    await enforcePublicRateLimit({
      request,
      bucket: "errors-catalogue",
      limit: 120,
      windowSeconds: 60,
    });
    const response = NextResponse.json(
      {
        data: {
          baseUri: ERROR_BASE_URI,
          entries: ERROR_CATALOG,
          note: "RFC 9457 (problem+json) compatible. Runtime error bodies carry type/title/status/detail/instance alongside code/message. Internal proxy codes (image_*) are not published.",
        },
      },
      { status: 200, headers: { "Cache-Control": "public, max-age=300" } },
    );
    response.headers.set("X-Request-Id", requestId(request.headers));
    stampApiVersion(response);
    return response;
  } catch (error) {
    const response = handleAndReturnError(error, undefined, {
      requestId: requestId(request.headers),
    });
    stampApiVersion(response);
    return response;
  }
}
