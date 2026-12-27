import "server-only";

import { NextRequest } from "next/server";

import { withAuth } from "@/features/auth/server";
import { streamViewPreview } from "@/features/viewer/server";
import { handleAndReturnError } from "@/lib/api/errors";
import { enforcePublicRateLimit } from "@/lib/api/publicRateLimit";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { requestId } from "@/lib/api/utils";

export const maxDuration = 300;

async function handleViewPreview(
  request: NextRequest,
  routeContext?: { params?: Promise<RouteParams> | undefined },
) {
  try {
    const params = (await routeContext?.params) ?? {};
    const linkId = routeParam(params, "linkId");
    await enforcePublicRateLimit({
      request,
      bucket: "view-preview",
      limit: 30,
      windowSeconds: 60,
      secondaryId: linkId,
    });
    return await streamViewPreview(request, linkId);
  } catch (error) {
    return handleAndReturnError(error, undefined, {
      requestId: requestId(request.headers),
      method: request.method,
      url: request.nextUrl.pathname,
    });
  }
}

export const GET = withAuth(handleViewPreview, { scope: "public" });
