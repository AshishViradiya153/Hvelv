import type { MemberRole } from "@hvelv/db";

import { contentScopeForRole } from "@/features/auth/shared/roles";
import { getLinkPage } from "@/features/content/server/queries/links/linkPage";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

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

async function getLinkDetailCore(
  args: {
    organizationId: OrganizationId;
    userId: UserId;
    role: MemberRole;
  },
  linkId: string,
) {
  const context = args;
  const link = await getLinkPage({
    linkId,
    organizationId: context.organizationId,
    viewer: {
      userId: context.userId,
      scope: contentScopeForRole(context.role),
    },
  });

  if (!link) {
    throw new ApiError({
      code: "not_found",
      message: "Link not found",
    });
  }

  // Recipient allow/deny lists are edit-grade data: actors without
  // links:edit get counts only (mirrors preset redaction).

  return link;
}

/** Rich dashboard DTO. The public v1 SDK stays on the minimal `GET /api/links/{linkId}` shape. */

export async function getLinkDetailV1(
  _request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  assertOrgScoped(actor);
  return NextResponse.json({
    data: await getLinkDetailCore(
      {
        organizationId: context.organizationId,
        userId: asUserId(actor.userId),
        role: actor.role,
      },
      routeParam(params, "id"),
    ),
  });
}
