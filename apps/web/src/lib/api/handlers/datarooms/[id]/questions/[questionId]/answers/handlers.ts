/* @license Enterprise */

import { getRoomQuestionAnswers } from "@/features/content/server/queries/rooms/roomQuestionAnswers";
import { readPageParams } from "@/features/content/shared/tables/params/tableParams";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { actorFromApiKey } from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { resolveRoomForApiActor } from "@/lib/api/dataroomOwnership";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";

interface QuestionAnswersParams extends RouteParams {
  id: string;
  questionId: string;
}

export async function getAnswersCore(
  request: NextRequest,
  args: { organizationId: string },
  params: QuestionAnswersParams,
) {
  const { id: dataroomId, questionId } = params;

  const { page, perPage } = readPageParams(request.nextUrl.searchParams);
  const answers = await getRoomQuestionAnswers({
    dataroomId,
    questionId,
    organizationId: args.organizationId,
    page,
    perPage,
  });

  return answers;
}

export async function getAnswersV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  await resolveRoomForApiActor(actor, routeParam(params, "id"));
  return NextResponse.json(
    await getAnswersCore(
      request,
      { organizationId: context.organizationId },
      {
        ...params,
        id: routeParam(params, "id"),
        questionId: routeParam(params, "questionId"),
      },
    ),
  );
}
