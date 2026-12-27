/* @license Enterprise */

import { NextRequest, NextResponse } from "next/server";

import { withAuth } from "@/features/auth/server";
import { getPublishedQA, hasPublishedQA } from "@/features/content/server";
import {
  authorizePublishedQa,
  hiddenPublishedQuestionIds,
} from "@/features/viewer/server";
import { ApiError, handleAndReturnError } from "@/lib/api/errors";
import { enforcePublicRateLimit } from "@/lib/api/publicRateLimit";
import { requestId } from "@/lib/api/utils";

async function handleGetPublishedQa(
  request: NextRequest,
  routeContext?: { params?: Promise<{ dataroomId: string }> | undefined },
) {
  try {
    const { dataroomId } = (await routeContext?.params) ?? {};
    if (!dataroomId) {
      throw new ApiError({ code: "unauthorized", message: "Unauthorized" });
    }

    await enforcePublicRateLimit({
      request,
      bucket: "view-published-qa",
      limit: 60,
      windowSeconds: 60,
      secondaryId: dataroomId,
    });

    const authorized = await authorizePublishedQa(request, dataroomId);
    if (!authorized.ok) return authorized.response;
    const excludedQuestionIds = await hiddenPublishedQuestionIds({
      dataroomId,
      link: authorized.link,
    });

    const summaryOnly =
      request.nextUrl.searchParams.get("summary") === "1" ||
      request.nextUrl.searchParams.get("summary") === "true";

    if (summaryOnly) {
      const hasPublished = await hasPublishedQA({
        dataroomId,
        excludedQuestionIds,
      });
      return NextResponse.json({ hasPublished });
    }

    const cursor = request.nextUrl.searchParams.get("cursor") ?? undefined;
    return NextResponse.json(
      await getPublishedQA({ dataroomId, excludedQuestionIds, cursor }),
    );
  } catch (error) {
    return handleAndReturnError(error, undefined, {
      requestId: requestId(request.headers),
      method: request.method,
      url: request.nextUrl.pathname,
    });
  }
}

export const GET = withAuth(handleGetPublishedQa, { scope: "public" });
