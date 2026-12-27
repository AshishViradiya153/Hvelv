import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { db, fk, relatedCount, sql } from "@hvelv/db";
import { Link, nodePermission, ViewerGroupMembership } from "@hvelv/db/schema";

import { actorFromApiKey } from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import * as groups from "@/features/sharing/server/groups/groups.service";
import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { parseTagIdsFromJson } from "@/lib/utils/misc/jsonMetadata";

interface GroupDetailRouteParams extends RouteParams {
  groupId: string;
}

export interface GroupDetailArgs {
  organizationId: string;
  actor: import("@/features/auth/server/api-key/actor").ApiActor;
}

export async function getGroupDetailCore(
  _request: NextRequest,
  context: GroupDetailArgs,
  params: GroupDetailRouteParams,
) {
  const { groupId } = params;

  if (!groupId) {
    throw new ApiError({
      code: "bad_request",
      message: "Group ID is required",
    });
  }

  const allowed = await groups.findGroup(context.actor, groupId);
  if (!allowed) {
    throw new ApiError({
      code: "not_found",
      message: "Group not found",
    });
  }

  const row = await db.query.ViewerGroup.findFirst({
    where: {
      id: groupId,
      organizationId: context.organizationId,
    },
    extras: {
      membershipsCount: (t) =>
        relatedCount(
          ViewerGroupMembership,
          sql`${fk(ViewerGroupMembership.groupId)} = ${t.id}`,
        ),
      linksCount: (t) => relatedCount(Link, sql`${fk(Link.groupId)} = ${t.id}`),
      permissionsCount: (t) =>
        relatedCount(
          nodePermission,
          sql`${fk(nodePermission.groupId)} = ${t.id}`,
        ),
    },
  });

  if (!row) {
    throw new ApiError({
      code: "not_found",
      message: "Group not found",
    });
  }

  const { membershipsCount, linksCount, permissionsCount, tags, ...group } =
    row;

  return {
    ...group,
    tagIds: parseTagIdsFromJson(tags),
    _count: {
      memberships: membershipsCount,
      links: linksCount,
      permissions: permissionsCount,
    },
  };
}

/** Fat repr for the dashboard: counts + tagIds + raw fields. */
export async function getGroupDetailV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  return NextResponse.json({
    data: await getGroupDetailCore(
      request,
      {
        organizationId: context.organizationId,
        actor: actorFromApiKey(context),
      },
      { groupId: routeParam(params, "id") },
    ),
  });
}
