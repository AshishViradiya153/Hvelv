import "server-only";

import { NextRequest } from "next/server";

import { db } from "@hvelv/db";

import { authorizeAssetRequest } from "@/features/viewer/server/view/auth/gate/authorizeAssetRequest";
import { serveWatermarkedImage } from "@/features/viewer/server/view/watermarks/serveWatermarkedImage";
import { ApiError, handleAndReturnError } from "@/lib/api/errors";
import { enforcePublicRateLimit } from "@/lib/api/publicRateLimit";
import { routeParam } from "@/lib/api/routeParams";
import { requestId } from "@/lib/api/utils";
import { targetForVersionRow } from "@/lib/storage/versionKey";

export async function handleViewPage(
  request: NextRequest,
  routeContext?: {
    params?: Promise<{ linkId: string; pageNumber: string }> | undefined;
  },
) {
  try {
    const params = (await routeContext?.params) ?? {};
    const linkId = routeParam(params, "linkId");
    const pageNumber = routeParam(params, "pageNumber");
    if (!linkId || !pageNumber) {
      throw new ApiError({ code: "not_found", message: "Link not found" });
    }

    await enforcePublicRateLimit({
      request,
      bucket: "view-page",
      limit: 120,
      windowSeconds: 60,
      secondaryId: linkId,
    });

    const parsedPageNumber = /^\d{1,10}$/.test(pageNumber)
      ? Number(pageNumber)
      : NaN;
    if (isNaN(parsedPageNumber) || parsedPageNumber < 1) {
      throw new ApiError({
        code: "bad_request",
        message: "Invalid page number",
      });
    }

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
    if (!doc) {
      throw new ApiError({ code: "not_found", message: "Document not found" });
    }

    const pageRow = await db.query.page.findFirst({
      columns: { originalPath: true },
      where: {
        pageNumber: parsedPageNumber,
        documentVersionId: doc.version.id,
      },
    });

    if (!pageRow?.originalPath) {
      throw new ApiError({
        code: "not_found",
        message: `Page ${parsedPageNumber} not found`,
      });
    }

    return serveWatermarkedImage({
      request,
      linkId,
      link,
      sourcePath: pageRow.originalPath,
      organizationId,
      defaultContentType: "image/webp",
      viewerEmail,
      viewId,
      storageTarget: targetForVersionRow(doc.version),
    });
  } catch (error) {
    return handleAndReturnError(error, undefined, {
      requestId: requestId(request.headers),
      method: request.method,
      url: request.nextUrl.pathname,
    });
  }
}
