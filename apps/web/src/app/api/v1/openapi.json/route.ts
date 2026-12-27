import { NextResponse, type NextRequest } from "next/server";

import { getSessionByHeaders } from "@/features/auth/server";
import { handleAndReturnError } from "@/lib/api/errors";
import { getOpenApiDocument } from "@/lib/api/openapi";
import { enforcePublicRateLimit } from "@/lib/api/publicRateLimit";
import { requestId } from "@/lib/api/utils";
import { checkApiVersion, stampApiVersion } from "@/lib/api/versionHeaders";

export async function GET(request: NextRequest) {
  try {
    if (
      process.env["OPENAPI_DUMP"] === "1" &&
      process.env.NODE_ENV !== "production"
    ) {
      return NextResponse.json(getOpenApiDocument());
    }
    checkApiVersion(request);
    await enforcePublicRateLimit({
      request,
      bucket: "openapi",
      limit: 60,
      windowSeconds: 60,
    });
    // Pre-launch the full spec is not public: anonymous callers get the
    // base schema; authenticated callers get the full document.
    const session = await getSessionByHeaders(request.headers).catch(
      () => null,
    );
    const document = getOpenApiDocument();
    if (!session) {
      const base = NextResponse.json({
        openapi: document.openapi,
        info: document.info,
        servers: document.servers,
        components: {},
        paths: {},
      });
      // Same URL serves private full spec when authenticated: never shared-cacheable.
      base.headers.set("Cache-Control", "private, no-store");
      base.headers.set("X-Request-Id", requestId(request.headers));
      stampApiVersion(base);
      return base;
    }
    const response = NextResponse.json(document);
    response.headers.set("Cache-Control", "private, no-store");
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
