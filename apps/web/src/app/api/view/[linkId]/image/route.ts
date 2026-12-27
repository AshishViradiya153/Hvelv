import "server-only";

import { NextRequest } from "next/server";

import { withAuth } from "@/features/auth/server";
import {
  authorizeAssetRequest,
  serveWatermarkedImage,
} from "@/features/viewer/server";
import { ApiError, handleAndReturnError } from "@/lib/api/errors";
import { enforcePublicRateLimit } from "@/lib/api/publicRateLimit";
import { routeParam } from "@/lib/api/routeParams";
import { requestId } from "@/lib/api/utils";
import { targetForVersionRow } from "@/lib/storage/versionKey";

/** Server-side watermark fetch+compose can be slow; 300s covers it. */
export const maxDuration = 300;

async function getImage(
  request: NextRequest,
  routeContext?: { params?: Promise<{ linkId: string }> | undefined },
) {
  try {
    const params = (await routeContext?.params) ?? {};
    const linkId = routeParam(params, "linkId");
    if (!linkId) {
      throw new ApiError({ code: "not_found", message: "Link not found" });
    }

    await enforcePublicRateLimit({
      request,
      bucket: "view-image",
      limit: 60,
      windowSeconds: 60,
      secondaryId: linkId,
    });

    const authorized = await authorizeAssetRequest({
      request,
      linkId,
      document: "view",
    });
    if (!authorized.ok) return authorized.response;

    const {
      doc,
      link,
      organizationId,
      watermarkEmail: viewerEmail,
      viewId,
    } = authorized;
    const version = doc?.version;
    if (!version || version.type !== "image" || !version.originalFilePath) {
      throw new ApiError({
        code: "not_found",
        message: "Image file not found",
      });
    }

    return serveWatermarkedImage({
      request,
      linkId,
      link,
      sourcePath: version.originalFilePath,
      organizationId,
      defaultContentType: version.contentType || "image/jpeg",
      viewerEmail,
      viewId,
      storageTarget: targetForVersionRow(version),
    });
  } catch (error) {
    return handleAndReturnError(error, undefined, {
      requestId: requestId(request.headers),
      method: request.method,
      url: request.nextUrl.pathname,
    });
  }
}

export const GET = withAuth(getImage, { scope: "public" });
