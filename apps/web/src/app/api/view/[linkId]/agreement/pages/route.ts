import { NextRequest, NextResponse } from "next/server";

import { withAuth } from "@/features/auth/server";
import {
  authorizeAssetRequest,
  listAgreementPages,
} from "@/features/viewer/server";
import {
  AGREEMENT_PAGES_LIMIT,
  docPagesFieldsFromParams,
  includePageMeta,
  offsetLimitFromParams,
  pageMetaFromParams,
  shapePagesResponse,
} from "@/lib/api/documentPagesQuery";
import { ApiError, handleAndReturnError } from "@/lib/api/errors";
import { enforcePublicRateLimit } from "@/lib/api/publicRateLimit";
import { requestId } from "@/lib/api/utils";

async function handleGetAgreementPages(
  request: NextRequest,
  routeContext?: { params?: Promise<{ linkId: string }> | undefined },
) {
  try {
    const { linkId } = (await routeContext?.params) ?? {};
    if (!linkId) {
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
      bucket: "view-agreement-pages",
      limit: 60,
      windowSeconds: 60,
      secondaryId: linkId,
    });

    const params = request.nextUrl.searchParams;
    const { offset, limit } = offsetLimitFromParams(
      params,
      AGREEMENT_PAGES_LIMIT,
    );
    const fieldsMode = docPagesFieldsFromParams(params);
    const includePageMetadata = includePageMeta(
      fieldsMode,
      pageMetaFromParams(params),
      "agreement",
    );

    const authorized = await authorizeAssetRequest({
      request,
      linkId,
      document: "agreement",
      allowAgreementToken: true,
    });
    if (!authorized.ok) return authorized.response;
    const { doc } = authorized;
    if (!doc) {
      return handleAndReturnError(
        new ApiError({
          status: 404,
          code: "not_found",
          message: "Agreement document not found",
        }),
      );
    }

    const pages = await listAgreementPages({
      linkId,
      documentId: doc.document.id,
      documentVersionId: doc.version.id,
      hasPages: doc.version.hasPages,
      pageCount: doc.version.pageCount,
      offset,
      limit,
      includePageMetadata,
      baseUrl: new URL(request.url).origin,
    });

    return NextResponse.json(shapePagesResponse(fieldsMode, pages), {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return handleAndReturnError(error, undefined, {
      requestId: requestId(request.headers),
      method: request.method,
      url: request.nextUrl.pathname,
    });
  }
}

export const GET = withAuth(handleGetAgreementPages, { scope: "public" });
