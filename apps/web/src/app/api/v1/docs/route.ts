import { type NextRequest } from "next/server";

import { getSessionByHeaders } from "@/features/auth/server";
import { ApiError, handleAndReturnError } from "@/lib/api/errors";
import { enforcePublicRateLimit } from "@/lib/api/publicRateLimit";
import { requestId } from "@/lib/api/utils";
import { checkApiVersion, stampApiVersion } from "@/lib/api/versionHeaders";

export async function GET(request: NextRequest) {
  try {
    checkApiVersion(request);
    await enforcePublicRateLimit({
      request,
      bucket: "openapi-docs",
      limit: 60,
      windowSeconds: 60,
    });
    // Same gate as /openapi.json: the reference UI is internal pre-launch.
    const session = await getSessionByHeaders(request.headers).catch(
      () => null,
    );
    if (!session) {
      throw new ApiError({
        code: "unauthorized",
        message: "Authentication required",
      });
    }
    const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Hvelv API Reference</title>
</head>
<body>
  <!-- Scalar API Reference (CDN, zero npm dependency). Spec: /api/v1/openapi.json -->
  <script id="api-reference" data-url="/api/v1/openapi.json"></script>
  <script src="https://cdn.jsdelivr.net/npm/@scalar/api-reference@1.77.0/dist/browser/standalone.js" integrity="sha384-+7ESN8b9Ljg46TCYKedZUlhF/wfZbOt78aV/DtoU3anEElh8Q2eXsyhQ9W5lAZD4" crossorigin="anonymous"></script>
</body>
</html>`;
    const response = new Response(html, {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": [
          "default-src 'self'",
          "script-src 'self' https://cdn.jsdelivr.net",
          "style-src 'self' 'unsafe-inline'",
          "img-src 'self' data: https:",
          "font-src 'self' data:",
          "connect-src 'self'",
          "worker-src 'self' blob:",
          "object-src 'none'",
          "base-uri 'none'",
          "form-action 'none'",
          "frame-ancestors 'none'",
        ].join("; "),
      },
    });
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
