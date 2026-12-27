import "server-only";

import { NextRequest } from "next/server";

import { withAuth } from "@/features/auth/server";
import { ApiError, handleAndReturnError } from "@/lib/api/errors";
import { listViewerDownloads } from "@/lib/api/handlers/view/downloads";
import { enforcePublicRateLimit } from "@/lib/api/publicRateLimit";
import { requestId } from "@/lib/api/utils";

async function listDownloads(
  request: NextRequest,
  routeContext?: { params?: Promise<{ linkId: string }> | undefined },
) {
  try {
    const { linkId } = (await routeContext?.params) ?? {};
    if (!linkId) {
      throw new ApiError({ code: "not_found", message: "Not found" });
    }
    await enforcePublicRateLimit({
      request,
      bucket: "view-downloads-list",
      limit: 30,
      windowSeconds: 60,
      secondaryId: linkId,
    });
    return await listViewerDownloads(request, linkId);
  } catch (error) {
    return handleAndReturnError(error, undefined, {
      requestId: requestId(request.headers),
      method: request.method,
      url: request.nextUrl.pathname,
    });
  }
}

export const GET = withAuth(listDownloads, { scope: "public" });
