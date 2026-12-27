import type { MemberRole } from "@hvelv/db";

import { getContentNodes } from "@/features/content/server/queries/shared/contentNodes";
import {
  parseListParams,
  readTagIds,
} from "@/features/content/shared/tables/params/tableParams";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { actorFromApiKey } from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { parseContentIncludeParam } from "@/lib/api/contentInclude";
import { resolveRoomForApiActor } from "@/lib/api/dataroomOwnership";
import { ApiError } from "@/lib/api/errors";
import {
  contentListArgs,
  parseContentAfterParams,
  parseContentListFilters,
  parseOpenFolderParam,
} from "@/lib/api/placementParams";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { tzFromParams } from "@/lib/localization/apiTz";

interface DataroomContentRouteParams extends RouteParams {
  id: string;
}

export async function listRoomContentCore(
  request: NextRequest,
  args: {
    organizationId: string;
    userId: string;
    role: MemberRole;
    organizationTimezone: string | null;
  },
  params: DataroomContentRouteParams,
) {
  const searchParams = request.nextUrl.searchParams;
  const include = parseContentIncludeParam(searchParams.get("include"));
  if (!include.ok) {
    throw new ApiError({ code: "bad_request", message: include.error });
  }

  const tagIds = readTagIds(searchParams);
  const { activeFilter, viewStatus, linkStatus } =
    parseContentListFilters(searchParams);
  const listParams = parseListParams(searchParams);
  const timeZone = tzFromParams(searchParams, args.organizationTimezone);
  const folderId = parseOpenFolderParam(searchParams);

  const result = await getContentNodes({
    scope: {
      kind: "dataroom",
      organizationId: args.organizationId,
      dataRoomId: params.id,
      ownOnlyUserId: undefined,
    },
    activeFilter,
    folderId,
    tagIds,
    ...contentListArgs(
      listParams,
      timeZone,
      viewStatus,
      linkStatus,
      include.include.hydrate,
    ),
    ...parseContentAfterParams(searchParams, { atIsDate: false }),
  });
  return result;
}

export async function listRoomContentV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  await resolveRoomForApiActor(actor, routeParam(params, "id"));
  return NextResponse.json({
    data: await listRoomContentCore(
      request,
      {
        organizationId: context.organizationId,
        userId: actor.userId,
        role: actor.role,
        organizationTimezone: context.organization.timezone,
      },
      { ...params, id: routeParam(params, "id") },
    ),
  });
}
