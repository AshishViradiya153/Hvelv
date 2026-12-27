/* @license Enterprise */

import { NextRequest, NextResponse } from "next/server";

import { withAuth } from "@/features/auth/server";
import { getPublishedAnswers } from "@/features/content/server";
import {
  authorizePublishedQa,
  hiddenPublishedQuestionIds,
} from "@/features/viewer/server";
import { ApiError, handleAndReturnError } from "@/lib/api/errors";
import { enforcePublicRateLimit } from "@/lib/api/publicRateLimit";
import { requestId } from "@/lib/api/utils";
import { isUuid } from "@/lib/utils/isUuid";

type RouteParams = {
  dataroomId: string;
  questionId: string;
};

async function handleGetPublishedAnswers(
  request: NextRequest,
  routeContext?: { params?: Promise<RouteParams> | undefined },
) {
  try {
    const { dataroomId, questionId } = (await routeContext?.params) ?? {};
    if (!dataroomId || !questionId) {
      throw new ApiError({ code: "unauthorized", message: "Unauthorized" });
    }
    if (!isUuid(questionId)) {
      throw new ApiError({ code: "not_found", message: "Question not found" });
    }

    await enforcePublicRateLimit({
      request,
      bucket: "view-published-qa-answers",
      limit: 120,
      windowSeconds: 60,
      secondaryId: dataroomId,
    });

    const authorized = await authorizePublishedQa(request, dataroomId);
    if (!authorized.ok) return authorized.response;
    const excludedQuestionIds = await hiddenPublishedQuestionIds({
      dataroomId,
      link: authorized.link,
      questionId,
    });

    const search = request.nextUrl.searchParams;
    const cursor = search.get("cursor")?.trim() || undefined;
    const parsedLimit = Number.parseInt(search.get("limit") ?? "", 10);

    const page = await getPublishedAnswers({
      dataroomId,
      questionId,
      excludedQuestionIds,
      cursor,
      limit: Number.isFinite(parsedLimit) ? parsedLimit : undefined,
    });
    if (!page) {
      throw new ApiError({ code: "not_found", message: "Question not found" });
    }

    return NextResponse.json(page);
  } catch (error) {
    return handleAndReturnError(error, undefined, {
      requestId: requestId(request.headers),
      method: request.method,
      url: request.nextUrl.pathname,
    });
  }
}

export const GET = withAuth(handleGetPublishedAnswers, { scope: "public" });
