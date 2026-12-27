/* @license Enterprise */

import { getRoomQuestion } from "@/features/content/server/queries/rooms/roomQuestion";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { actorFromApiKey } from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { resolveRoomForApiActor } from "@/lib/api/dataroomOwnership";
import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";

interface DataroomQuestionRouteParams extends RouteParams {
  id: string;
  questionId: string;
}

export async function getQuestionCore(
  _request: NextRequest,
  args: { organizationId: string },
  params: DataroomQuestionRouteParams,
) {
  const { id: dataroomId, questionId } = params;

  const question = await getRoomQuestion({
    dataroomId,
    questionId,
    organizationId: args.organizationId,
  });

  if (!question) {
    throw new ApiError({
      code: "not_found",
      message: "Question not found",
    });
  }

  return question;
}

export async function getQuestionV1(
  _request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  await resolveRoomForApiActor(actor, routeParam(params, "id"));
  return NextResponse.json({
    data: await getQuestionCore(
      _request,
      { organizationId: context.organizationId },
      {
        ...params,
        id: routeParam(params, "id"),
        questionId: routeParam(params, "questionId"),
      },
    ),
  });
}
