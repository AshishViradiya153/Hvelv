import "server-only";

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { db } from "@hvelv/db";

import { authorizeAssetRequest } from "@/features/viewer/server/view/auth/gate/authorizeAssetRequest";
import { ApiError, handleAndReturnError } from "@/lib/api/errors";
import { enforcePublicRateLimit } from "@/lib/api/publicRateLimit";
import { readJsonBody, requestId } from "@/lib/api/utils";
import {
  authorizeSubPageId,
  cacheAllowedPageIds,
  fetchNotionPage,
  resolveAllowedPageIds,
  resolveStoredPageId,
} from "@/lib/notion/notionPageAccess";

const notionPageBodySchema = z.object({
  linkId: z.string().min(1).optional(),
  documentId: z.string().optional(),
  viewId: z.string().optional(),
  assetToken: z.string().optional(),
  previewToken: z.string().optional(),
  pageId: z.string().optional(),
});

export async function handleNotionPage(request: NextRequest) {
  try {
    await enforcePublicRateLimit({
      request,
      bucket: "notion-page",
      limit: 60,
      windowSeconds: 60,
    });
    const bodyResult = notionPageBodySchema.safeParse(
      await readJsonBody(request),
    );
    if (!bodyResult.success) {
      throw new ApiError({
        code: "bad_request",
        message: "Invalid request body",
      });
    }
    const {
      linkId,
      documentId: queryDocId,
      viewId,
      assetToken,
      previewToken,
      pageId,
    } = bodyResult.data;

    if (!linkId) {
      throw new ApiError({
        code: "bad_request",
        message: "linkId is required",
      });
    }
    if (!assetToken && !previewToken) {
      throw new ApiError({
        code: "bad_request",
        message: "assetToken or previewToken is required",
      });
    }

    const authorized = await authorizeAssetRequest({
      request,
      linkId,
      document: "view",
      documentIdParam: queryDocId,
      assetToken,
      previewToken,
      expectedViewId: assetToken ? (viewId ?? null) : null,
    });
    if (!authorized.ok) {
      return authorized.response;
    }

    const documentId = authorized.documentId;
    if (!documentId) {
      throw new ApiError({ code: "not_found", message: "Document not found" });
    }

    const docVersion = await db.query.DocumentVersion.findFirst({
      columns: { externalUri: true },
      where: { documentId, type: "notion", isPrimary: true },
    });
    const storedUri = docVersion?.externalUri?.trim();
    if (!storedUri) {
      throw new ApiError({
        code: "not_found",
        message: "Notion document not found for this link",
      });
    }

    const rootPageId = await resolveStoredPageId(storedUri);

    let targetPageId = rootPageId;
    if (pageId?.trim()) {
      const allowedPageIds = await resolveAllowedPageIds({
        documentId,
        rootPageId,
      });
      targetPageId =
        authorizeSubPageId({
          rootPageId,
          allowedPageIds,
          clientPageId: pageId,
        }) ?? rootPageId;
    }
    const recordMap = await fetchNotionPage(targetPageId);
    const servedPageId = targetPageId;
    if (!pageId?.trim()) {
      await cacheAllowedPageIds({
        documentId,
        rootPageId,
        rootRecordMap: recordMap,
      });
    }

    return NextResponse.json({ recordMap, pageId: servedPageId });
  } catch (error) {
    return handleAndReturnError(error, undefined, {
      requestId: requestId(request.headers),
      method: request.method,
      url: request.nextUrl.pathname,
    });
  }
}
