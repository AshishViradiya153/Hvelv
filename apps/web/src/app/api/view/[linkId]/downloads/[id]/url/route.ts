import "server-only";

import { NextRequest } from "next/server";

import { withAuth } from "@/features/auth/server";
import { ApiError, handleAndReturnError } from "@/lib/api/errors";
import { viewerDownloadUrl } from "@/lib/api/handlers/view/downloads";
import { enforcePublicRateLimit } from "@/lib/api/publicRateLimit";
import { requestId } from "@/lib/api/utils";

async function getDownloadUrl(
  request: NextRequest,
  routeContext?: {
    params?: Promise<{ linkId: string; id: string }> | undefined;
  },
) {
  try {
    const { linkId, id } = (await routeContext?.params) ?? {};
    if (!linkId || !id) {
      throw new ApiError({ code: "not_found", message: "Not found" });
    }
    await enforcePublicRateLimit({
      request,
      bucket: "view-downloads-url",
      limit: 20,
      windowSeconds: 60,
      secondaryId: linkId,
    });
    return await viewerDownloadUrl(request, linkId, id);
  } catch (error) {
    return handleAndReturnError(error, undefined, {
      requestId: requestId(request.headers),
      method: request.method,
      url: request.nextUrl.pathname,
    });
  }
}

export const GET = withAuth(getDownloadUrl, { scope: "public" });
