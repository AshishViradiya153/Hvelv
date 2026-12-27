import { db, type MemberRole } from "@hvelv/db";
import { asDataroomId, asLinkId } from "@hvelv/shared/lib/ids";

import { getCollectVisits as fetchCollectVisits } from "@/features/analytics/server/queries/visits/visitors/getCollectVisits";
import { contentScopeForRole } from "@/features/auth/shared/roles";
import {
  parseVisitParams,
  readVerifiedOnly,
  readViewerFilter,
} from "@/features/content/shared/tables/params/tableParams";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import {
  actorFromApiKey,
  assertOrgScoped,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { assertDocumentAccess } from "@/lib/api/documentOwnership";
import { ApiError } from "@/lib/api/errors";
import {
  excludedRoomIds,
  getNodeDataRoomId,
  roomVisibleToActor,
} from "@/lib/api/roomExclusion";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { cvVerifiedKey } from "@/lib/constants/tableQueryKeys";
import { timezoneBoundResolver, tzFromParams } from "@/lib/localization/apiTz";

type LinkOptions = RouteParams & { linkId: string };

export interface CollectVisitsActorArgs {
  organizationId: string;
  userId: string;
  role: MemberRole;
  organizationTimezone: string | null;
  linkIds: readonly string[] | null | undefined;
  dataroomIds: readonly string[] | null | undefined;
}

async function getCollectVisitsCore(
  request: NextRequest,
  context: CollectVisitsActorArgs,
) {
  const urlParams = request.nextUrl.searchParams;
  const timeZone = tzFromParams(urlParams, context.organizationTimezone);
  const { page, perPage, since, until } = parseVisitParams(urlParams, {
    boundResolver: timezoneBoundResolver(timeZone),
  });
  const sort = urlParams.get("sort") || undefined;

  const result = await fetchCollectVisits({
    organizationId: context.organizationId,
    excludedDataRoomIds: await excludedRoomIds({
      userId: context.userId,
      scope: contentScopeForRole(context.role),
    }),
    ownOnlyUserId: undefined,
    page,
    perPage,
    since,
    until,
    verifiedOnly: readVerifiedOnly(urlParams, cvVerifiedKey()),
    viewer: readViewerFilter(urlParams),
    sort,
  });

  return result;
}

export async function getCollectVisitsV1(
  request: NextRequest,
  context: ApiKeyContext,
) {
  const actor = actorFromApiKey(context);
  assertOrgScoped(actor);
  return NextResponse.json({
    data: await getCollectVisitsCore(request, {
      organizationId: context.organizationId,
      userId: actor.userId,
      role: actor.role,
      organizationTimezone: context.organization.timezone,
      linkIds: actor.linkIds,
      dataroomIds: actor.dataroomIds,
    }),
  });
}

async function collectLinkVisible(
  context: CollectVisitsActorArgs,
  link: {
    id: string;
    dataRoomId: string | null;
    documentId: string | null;
    fileRequestDataRoomNodeId: string | null;
  },
): Promise<boolean> {
  if (context.linkIds && !context.linkIds.includes(asLinkId(link.id)))
    return false;
  let roomId = link.dataRoomId;
  if (!roomId && link.fileRequestDataRoomNodeId) {
    roomId = await getNodeDataRoomId(link.fileRequestDataRoomNodeId);
  }
  if (
    context.dataroomIds &&
    roomId &&
    !context.dataroomIds.includes(asDataroomId(roomId))
  ) {
    return false;
  }
  if (roomId) {
    return roomVisibleToActor(roomId, {
      userId: context.userId,
      scope: contentScopeForRole(context.role),
    });
  }
  if (link.documentId) {
    try {
      await assertDocumentAccess(context.organizationId, link.documentId, {
        userId: context.userId,
        scope: contentScopeForRole(context.role),
      });
      return true;
    } catch {
      return false;
    }
  }
  // demonstrate ownership, so fail closed.
  return true;
}

async function getLinkCollectVisitsCore(
  request: NextRequest,
  context: CollectVisitsActorArgs,
  params: LinkOptions,
) {
  const link = await db.query.Link.findFirst({
    columns: {
      id: true,
      dataRoomId: true,
      documentId: true,
      fileRequestDataRoomNodeId: true,
    },
    where: {
      id: params.linkId,
      organizationId: context.organizationId,
      linkType: "FILE_REQUEST_LINK",
      isArchived: false,
    },
  });

  if (!link) {
    throw new ApiError({ code: "not_found", message: "Link not found" });
  }
  if (!(await collectLinkVisible(context, link))) {
    return { visits: [], total: 0, pageCount: 0 };
  }

  const urlParams = request.nextUrl.searchParams;
  const timeZone = tzFromParams(urlParams, context.organizationTimezone);
  const { page, perPage, since, until } = parseVisitParams(urlParams, {
    boundResolver: timezoneBoundResolver(timeZone),
  });
  const sort = urlParams.get("sort") || undefined;

  const result = await fetchCollectVisits({
    organizationId: context.organizationId,
    linkId: params.linkId,
    page,
    perPage,
    since,
    until,
    verifiedOnly: readVerifiedOnly(urlParams, cvVerifiedKey(params.linkId)),
    viewer: readViewerFilter(urlParams),
    sort,
  });

  return result;
}

// No org-scope assert: narrowed keys are intended callers.
export async function getLinkCollectVisitsV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  return NextResponse.json({
    data: await getLinkCollectVisitsCore(
      request,
      {
        organizationId: context.organizationId,
        userId: actor.userId,
        role: actor.role,
        organizationTimezone: context.organization.timezone,
        linkIds: actor.linkIds,
        dataroomIds: actor.dataroomIds,
      },
      { ...params, linkId: routeParam(params, "id") },
    ),
  });
}
