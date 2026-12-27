import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { db, eq } from "@hvelv/db";

import {
  actorFromApiKey,
  assertOrgScoped,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { activeLinkPredicate } from "@/features/sharing/server/permissions/linkLiveness";
import { getDataroomPermissionGrid } from "@/features/sharing/server/queries/permissions/dataroomPermissionGrid";
import { resolveRoomForApiActor } from "@/lib/api/dataroomOwnership";
import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { andAll } from "@/lib/db/sqlPredicates";
import { defined } from "@/lib/defined";

async function getLinkPermissionsCore(
  organizationId: string,
  dataRoomId: string,
  linkId: string,
) {
  if (!linkId) {
    throw new ApiError({
      code: "bad_request",
      message: "Link ID is required",
    });
  }
  if (!dataRoomId) {
    throw new ApiError({
      code: "bad_request",
      message: "Dataroom ID is required",
    });
  }
  const link = await db.query.Link.findFirst({
    columns: {
      id: true,
      dataRoomId: true,
    },
    where: {
      RAW: (t) =>
        andAll(
          eq(t.id, linkId),
          eq(t.organizationId, organizationId),
          eq(t.linkType, "DATAROOM_LINK"),
          eq(t.dataRoomId, dataRoomId),
          activeLinkPredicate(t),
        ),
    },
  });
  if (!link) {
    throw new ApiError({
      code: "not_found",
      message: "Link not found or is not a dataroom link",
    });
  }
  const grid = await getDataroomPermissionGrid(
    defined(link.dataRoomId),
    organizationId,
    {
      ownerType: "LINK",
      linkId,
    },
  );
  return grid;
}

export async function getLinkPermissionsV1(
  _request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  assertOrgScoped(actor);
  const dataroomId = routeParam(params, "id");
  await resolveRoomForApiActor(actor, dataroomId);
  return NextResponse.json({
    data: await getLinkPermissionsCore(
      context.organizationId,
      dataroomId,
      routeParam(params, "linkId"),
    ),
  });
}
