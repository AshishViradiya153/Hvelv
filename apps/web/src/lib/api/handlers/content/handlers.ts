import type { MemberRole } from "@hvelv/db";

import { getContentNodes } from "@/features/content/server/queries/shared/contentNodes";
import {
  parseListParams,
  readTagIds,
} from "@/features/content/shared/tables/params/tableParams";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import {
  actorFromApiKey,
  assertOrgScoped,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { contentScopeForRole } from "@/features/auth/shared/roles";
import { parseContentIncludeParam } from "@/lib/api/contentInclude";
import { ApiError } from "@/lib/api/errors";
import {
  contentListArgs,
  parseContentAfterParams,
  parseContentListFilters,
  parseOpenFolderParam,
} from "@/lib/api/placementParams";
import {
  roomVisibleToActor,
  toRoomVisibilityActor,
} from "@/lib/api/roomExclusion";
import { tzFromParams } from "@/lib/localization/apiTz";

export interface ContentActorArgs {
  organizationId: string;
  userId: string;
  role: MemberRole;
  organizationTimezone: string | null;
}

async function listContentCore(
  request: NextRequest,
  context: ContentActorArgs,
) {
  const searchParams = request.nextUrl.searchParams;
  const include = parseContentIncludeParam(searchParams.get("include"));
  if (!include.ok) {
    throw new ApiError({ code: "bad_request", message: include.error });
  }

  const { activeFilter, viewStatus, linkStatus } =
    parseContentListFilters(searchParams);
  const folderId = parseOpenFolderParam(searchParams);
  const tagIds = readTagIds(searchParams);
  const listParams = parseListParams(searchParams);
  const timeZone = tzFromParams(searchParams, context.organizationTimezone);
  const isPersonal = searchParams.get("space") === "personal";
  const roomActor = toRoomVisibilityActor({
    userId: context.userId,
    scope: contentScopeForRole(context.role),
  });
  if (
    listParams.documentsDataRoom &&
    !(await roomVisibleToActor(listParams.documentsDataRoom, roomActor))
  ) {
    throw new ApiError({
      code: "not_found",
      message: "Dataroom not found",
    });
  }
  const result = await getContentNodes({
    scope: isPersonal
      ? {
          kind: "personal",
          organizationId: context.organizationId,
          ownerId: context.userId,
        }
      : {
          kind: "library",
          organizationId: context.organizationId,
          ownOnlyUserId: undefined,
        },
    roomActor,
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
    filterDataRoomId: listParams.documentsDataRoom,
    ...parseContentAfterParams(searchParams, { atIsDate: true }),
  });
  return result;
}

export async function listContentV1(
  request: NextRequest,
  context: ApiKeyContext,
) {
  const actor = actorFromApiKey(context);
  assertOrgScoped(actor);
  return NextResponse.json({
    data: await listContentCore(request, {
      organizationId: context.organizationId,
      userId: actor.userId,
      role: actor.role,
      organizationTimezone: context.organization.timezone,
    }),
  });
}
