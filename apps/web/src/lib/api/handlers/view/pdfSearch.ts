import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { db } from "@hvelv/db";

import { featureAllowed } from "@/features/billing/server/assertPlanLimit";
import { searchPdfIndex } from "@/features/documents/server/processing/pdfSearchIndex";
import { loadPdfSearchIndex } from "@/features/documents/server/search/loadPdfSearchIndex";
import { isViewSessionFresh } from "@/features/viewer/server/utils/tokens/viewSessionToken";
import { authorizeAssetRequest } from "@/features/viewer/server/view/auth/gate/authorizeAssetRequest";
import { ApiError, handleAndReturnError } from "@/lib/api/errors";
import { enforcePublicRateLimit } from "@/lib/api/publicRateLimit";
import { requestId } from "@/lib/api/utils";
import { MAX_QUERY_LENGTH, MIN_QUERY_LENGTH } from "@/lib/pdf/searchTypes";
import { targetForVersionRow } from "@/lib/storage/versionKey";

const MAX_RESULTS = 200;
const RATE_LIMIT = 120;
const RATE_WINDOW_SEC = 60;

export async function handleGetPdfSearch(
  request: NextRequest,
  routeContext?: { params?: Promise<{ linkId: string }> | undefined },
) {
  try {
    const { linkId } = (await routeContext?.params) ?? {};
    if (!linkId) {
      throw new ApiError({
        code: "not_found",
        message: "Link not found or search is not enabled",
      });
    }

    await enforcePublicRateLimit({
      request,
      bucket: "view-pdf-search",
      limit: RATE_LIMIT,
      windowSeconds: RATE_WINDOW_SEC,
      secondaryId: linkId,
    });

    const { searchParams } = new URL(request.url);
    const clientViewId = searchParams.get("viewId");
    const query = (searchParams.get("q") ?? "").trim();
    const versionNumberParam = searchParams.get("versionNumber")?.trim();
    if (versionNumberParam != null && !/^\d{1,10}$/.test(versionNumberParam)) {
      throw new ApiError({
        code: "bad_request",
        message: "Invalid version number",
      });
    }
    const requestedVersionNumber = versionNumberParam
      ? Number(versionNumberParam)
      : null;

    if (query.length < MIN_QUERY_LENGTH || query.length > MAX_QUERY_LENGTH) {
      return NextResponse.json(
        { matches: [] },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    }

    const authorized = await authorizeAssetRequest({
      request,
      linkId,
      document: "view",
      allowPreview: false,
      expectedViewId: clientViewId,
    });
    if (!authorized.ok) return authorized.response;

    const { link, organizationId, viewId, doc } = authorized;

    if (!doc) {
      throw new ApiError({
        code: "not_found",
        message: "Document not found",
      });
    }

    if (
      requestedVersionNumber !== null &&
      requestedVersionNumber !== doc.version.versionNumber
    ) {
      throw new ApiError({
        code: "unauthorized",
        message: "Unauthorized",
      });
    }

    if (!viewId) {
      throw new ApiError({
        code: "unauthorized",
        message: "Unauthorized",
      });
    }

    const searchEnabled = Boolean(link.enableSearch);
    if (!searchEnabled) {
      throw new ApiError({
        code: "not_found",
        message: "Link not found or search is not enabled",
      });
    }

    if (!(await featureAllowed(organizationId, "documentSearch"))) {
      throw new ApiError({
        code: "forbidden",
        message: "Search is not available on this plan",
      });
    }

    const documentId = doc.document.id;

    const view = await db.query.View.findFirst({
      columns: { id: true, viewedAt: true },
      where: { id: viewId, linkId, isArchived: false },
    });

    if (!view) {
      throw new ApiError({
        code: "not_found",
        message: "View not found",
      });
    }

    if (!isViewSessionFresh(view.viewedAt)) {
      throw new ApiError({
        code: "forbidden",
        message: "View session has expired",
      });
    }

    const version = doc.version;

    // Search reads the server-side index only; it never returns document bytes.
    const index = await loadPdfSearchIndex({
      organizationId,
      documentId,
      originalFilePath: version.originalFilePath,
      target: targetForVersionRow(version),
    });

    if (!index) {
      // Built during processing; missing means it didn't complete.
      console.warn(
        `[pdf-search] No search index for document version ${version.id}`,
      );
      return NextResponse.json(
        { matches: [] },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    }

    const matches = searchPdfIndex(index, query, { maxResults: MAX_RESULTS });

    return NextResponse.json(
      { matches },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return handleAndReturnError(error, undefined, {
      requestId: requestId(request.headers),
      method: request.method,
      url: request.nextUrl.pathname,
    });
  }
}
