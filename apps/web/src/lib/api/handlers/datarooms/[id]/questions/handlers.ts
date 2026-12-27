/* @license Enterprise */

import type { QuestionPriority } from "@hvelv/db/enums";
import {
  QuestionPriority as QuestionPriorityEnum,
  QuestionStatus as QuestionStatusEnum,
} from "@hvelv/db/schema";

import {
  getRoomQuestions,
  type QuestionStatus,
} from "@/features/content/server/queries/rooms/roomQuestions";
import { readPageParams } from "@/features/content/shared/tables/params/tableParams";
import { MAX_FILTER_IDS } from "@/lib/constants/filterLimits";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { actorFromApiKey } from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { resolveRoomForApiActor } from "@/lib/api/dataroomOwnership";
import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { tryParseColumnSortParam } from "@/lib/parsers/columnSortParam";
import { isUuid } from "@/lib/utils/isUuid";

interface RoomQuestionsParams extends RouteParams {
  id: string;
}

export async function getQuestionsCore(
  request: NextRequest,
  args: { organizationId: string },
  params: RoomQuestionsParams,
) {
  const { id: dataroomId } = params;
  const { searchParams } = new URL(request.url);
  const status = searchParams.getAll("status");
  const priority = searchParams.getAll("priority");
  // Present-but-invalid filter values fail closed (400): silently dropping
  // them would widen an all-invalid filter into an unfiltered room list.
  const badFilter = (name: string): never => {
    throw new ApiError({
      code: "bad_request",
      message: `Invalid ${name} filter`,
    });
  };
  const requireUuidList = (
    name: string,
    values: string[],
    allowUnassigned = false,
  ) =>
    values.map((value) => {
      if (allowUnassigned && value === "unassigned") return value;
      if (!isUuid(value)) badFilter(name);
      return value;
    });
  const assignedToId = requireUuidList(
    "assignedToId",
    searchParams.getAll("assignedToId"),
    true,
  );
  const isPublishedRaw = searchParams.getAll("isPublished");
  if (
    isPublishedRaw.length > 0 &&
    (isPublishedRaw.length !== 1 ||
      (isPublishedRaw[0] !== "true" && isPublishedRaw[0] !== "false"))
  ) {
    badFilter("isPublished");
  }
  const isPublished = isPublishedRaw;
  const documentId = requireUuidList(
    "documentId",
    searchParams.getAll("documentId"),
  );
  const folderId = requireUuidList("folderId", searchParams.getAll("folderId"));
  const askedBy = searchParams.get("askedBy") || undefined;
  const rawAskedViewerId = searchParams.get("askedViewerId");
  const rawAskedUserId = searchParams.get("askedUserId");
  if (rawAskedViewerId && !isUuid(rawAskedViewerId)) badFilter("askedViewerId");
  if (rawAskedUserId && !isUuid(rawAskedUserId)) badFilter("askedUserId");
  const askedViewerId =
    rawAskedViewerId && isUuid(rawAskedViewerId) ? rawAskedViewerId : undefined;
  const askedUserId =
    rawAskedUserId && isUuid(rawAskedUserId) ? rawAskedUserId : undefined;
  const { page, perPage } = readPageParams(searchParams);
  const sortParam = searchParams.get("sort");
  const sort = sortParam ? tryParseColumnSortParam(sortParam) : undefined;

  const validatedStatus: QuestionStatus[] = [];
  if (status.length > 0) {
    const validStatuses = new Set<string>(QuestionStatusEnum.enumValues);
    for (const s of status) {
      if (validStatuses.has(s)) {
        validatedStatus.push(s as QuestionStatus);
      } else {
        badFilter("status");
      }
    }
  }

  const validatedPriority: QuestionPriority[] = [];
  if (priority.length > 0) {
    const validPriorities = new Set<string>(QuestionPriorityEnum.enumValues);
    for (const p of priority) {
      if (validPriorities.has(p)) {
        validatedPriority.push(p as QuestionPriority);
      } else {
        badFilter("priority");
      }
    }
  }

  const result = await getRoomQuestions({
    dataroomId,
    organizationId: args.organizationId,
    status: validatedStatus.length > 0 ? validatedStatus : undefined,
    priority: validatedPriority.length > 0 ? validatedPriority : undefined,
    assignedToId: assignedToId.slice(0, MAX_FILTER_IDS),
    isPublished: isPublished.slice(0, MAX_FILTER_IDS),
    documentId: documentId.slice(0, MAX_FILTER_IDS),
    folderId: folderId.slice(0, MAX_FILTER_IDS),
    askedBy,
    askedViewerId,
    askedUserId,
    page,
    perPage,
    sort,
  });

  return result;
}

export async function getQuestionsV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  await resolveRoomForApiActor(actor, routeParam(params, "id"));
  return NextResponse.json(
    await getQuestionsCore(
      request,
      { organizationId: context.organizationId },
      { ...params, id: routeParam(params, "id") },
    ),
  );
}
