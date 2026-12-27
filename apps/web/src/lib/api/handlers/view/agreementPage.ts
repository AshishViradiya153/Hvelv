import "server-only";

import type { NextRequest } from "next/server";

import { db } from "@hvelv/db";

import { authorizeAssetRequest } from "@/features/viewer/server/view/auth/gate/authorizeAssetRequest";
import { serveWatermarkedImage } from "@/features/viewer/server/view/watermarks/serveWatermarkedImage";
import { ApiError, handleAndReturnError } from "@/lib/api/errors";
import { enforcePublicRateLimit } from "@/lib/api/publicRateLimit";
import { routeParam } from "@/lib/api/routeParams";
import { requestId } from "@/lib/api/utils";
import { targetForVersionRow } from "@/lib/storage/versionKey";

export async function handleViewAgreementPage(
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
      return handleAndReturnError(
        new ApiError({
          status: 404,
          code: "not_found",
          message: "Agreement document not found",
        }),
      );
    }

    await enforcePublicRateLimit({
      request,
      bucket: "view-agreement-page",
      limit: 120,
      windowSeconds: 60,
      secondaryId: linkId,
    });

    const parsedPageNumber = /^\d{1,10}$/.test(pageNumber)
      ? Number(pageNumber)
      : NaN;
    if (isNaN(parsedPageNumber) || parsedPageNumber < 1) {
      return handleAndReturnError(
        new ApiError({
          status: 400,
          code: "bad_request",
          message: "Invalid page number",
        }),
      );
    }

    const authorized = await authorizeAssetRequest({
      request,
      linkId,
      document: "agreement",
      allowAgreementToken: true,
    });
    if (!authorized.ok) return authorized.response;

    const {
      doc,
      link,
      organizationId,
      watermarkEmail: viewerEmail,
    } = authorized;
    if (!doc) {
      return handleAndReturnError(
        new ApiError({
          status: 404,
          code: "not_found",
          message: "Agreement document not found",
        }),
      );
    }

    const pageRow = await db.query.page.findFirst({
      columns: { originalPath: true },
      where: {
        pageNumber: parsedPageNumber,
        documentVersionId: doc.version.id,
      },
    });

    if (!pageRow?.originalPath) {
      return handleAndReturnError(
        new ApiError({
          status: 404,
          code: "not_found",
          message: `Page ${parsedPageNumber} not found`,
        }),
      );
    }

    return serveWatermarkedImage({
      request,
      linkId,
      link,
      sourcePath: pageRow.originalPath,
      organizationId,
      defaultContentType: "image/webp",
      viewerEmail,
      storageTarget: targetForVersionRow(doc.version),
      // URL carries no version: a replaced agreement must not be served
      // from a 15-minute browser cache.
      cacheControl: "private, no-store",
    });
  } catch (error) {
    return handleAndReturnError(error, undefined, {
      requestId: requestId(request.headers),
      method: request.method,
      url: request.nextUrl.pathname,
    });
  }
}

/** Server-side watermark fetch+compose can be slow; 300s covers it. */
