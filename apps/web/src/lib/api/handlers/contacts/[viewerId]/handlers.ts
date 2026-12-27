import { contentScopeForRole } from "@/features/auth/shared/roles";
import { getViewer } from "@/features/content/server/queries/viewers/viewer";
import { getViewerVisits as fetchViewerVisits } from "@/features/content/server/queries/viewers/viewerVisits";
import { parseContactVisitsParams } from "@/features/content/shared/filters/contactVisits";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import type { MemberRole } from "@hvelv/db";
import {
  asUserId,
  type OrganizationId,
  type UserId,
} from "@hvelv/shared/lib/ids";

import {
  actorFromApiKey,
  assertOrgScoped,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";

interface ViewerVisitsRouteParams extends RouteParams {
  viewerId: string;
}

export interface ContactVisitsArgs {
  organizationId: OrganizationId;
  userId: UserId;
  role: MemberRole;
}

async function getViewerVisitsCore(
  request: NextRequest,
  context: ContactVisitsArgs,
  params: ViewerVisitsRouteParams,
) {
  const accessible = await getViewer({
    viewerId: params.viewerId,
    organizationId: context.organizationId,
    callerUserId: context.userId,
    callerMemberRole: context.role,
    callerScope: contentScopeForRole(context.role),
  });
  if (!accessible) {
    throw new ApiError({ code: "not_found", message: "Contact not found" });
  }

  const listParams = parseContactVisitsParams(request.nextUrl.searchParams);

  const result = await fetchViewerVisits({
    viewerId: params.viewerId,
    organizationId: context.organizationId,
    callerUserId: context.userId,
    callerMemberRole: context.role,
    callerScope: contentScopeForRole(context.role),
    ...listParams,
    // The first page counts; cursor pages are keyset-only.
    includeTotal: listParams.cursor === undefined,
    throwOnError: true,
  });

  return result;
}

export async function getViewerVisitsV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  assertOrgScoped(actor);
  return NextResponse.json({
    data: await getViewerVisitsCore(
      request,
      {
        organizationId: context.organizationId,
        userId: asUserId(actor.userId),
        role: actor.role,
      },
      { viewerId: routeParam(params, "viewerId") },
    ),
  });
}
