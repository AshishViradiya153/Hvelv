import type { MemberRole } from "@hvelv/db";

import { contentScopeForRole } from "@/features/auth/shared/roles";
import { getPermsMatrix } from "@/features/sharing/server/queries/permissions/getPermsMatrix";
import { parsePermsPage } from "@/features/sharing/shared/permissions/permsParams";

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
import { assertDocumentAccess } from "@/lib/api/documentOwnership";
import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";

export interface DocumentPermsArgs {
  organizationId: OrganizationId;
  userId: UserId;
  role: MemberRole;
}

async function getPermsCore(
  request: NextRequest,
  context: DocumentPermsArgs,
  documentId: string,
) {
  const searchParams = request.nextUrl.searchParams;
  const dataroomId = searchParams.get("dataroomId")?.trim() || undefined;
  const pagination = parsePermsPage(searchParams);

  try {
    await assertDocumentAccess(context.organizationId, documentId, {
      userId: context.userId,
      scope: contentScopeForRole(context.role),
    });
  } catch (error) {
    if (error instanceof ApiError && error.code === "not_found") {
      throw new ApiError({ code: "not_found", message: "Not found" });
    }
    throw error;
  }

  const matrix = await getPermsMatrix({
    organizationId: context.organizationId,
    documentId,
    userId: context.userId,
    scope: contentScopeForRole(context.role),
    dataroomId,
    ...pagination,
  });

  if (!matrix) {
    throw new ApiError({
      code: "not_found",
      message: "Document not found",
    });
  }

  return matrix;
}

export async function getPermsV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  assertOrgScoped(actor);
  return NextResponse.json(
    {
      data: await getPermsCore(
        request,
        {
          organizationId: context.organizationId,
          userId: asUserId(actor.userId),
          role: actor.role,
        },
        routeParam(params, "id"),
      ),
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
