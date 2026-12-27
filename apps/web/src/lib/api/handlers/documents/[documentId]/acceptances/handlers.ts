import { db, type MemberRole } from "@hvelv/db";

import { getAgreementAcceptances } from "@/features/agreements/server/queries/getAgreementAcceptances";
import { contentScopeForRole } from "@/features/auth/shared/roles";
import { readPageParams } from "@/features/content/shared/tables/params/tableParams";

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
import { resolveForwardCursorInput } from "@/lib/api/cursorPage";
import { assertDocumentAccess } from "@/lib/api/documentOwnership";
import { ApiError } from "@/lib/api/errors";
import {
  excludedRoomIds,
  roomAllowlistForActor,
} from "@/lib/api/roomExclusion";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";

interface AcceptancesParams extends RouteParams {
  documentId: string;
}

export interface DocumentAcceptancesArgs {
  organizationId: OrganizationId;
  userId: UserId;
  role: MemberRole;
}

async function getDocumentAcceptancesCore(
  request: NextRequest,
  context: DocumentAcceptancesArgs,
  params: AcceptancesParams,
) {
  const searchParams = request.nextUrl.searchParams;
  const { page, perPage } = readPageParams(searchParams);

  try {
    await assertDocumentAccess(context.organizationId, params.documentId, {
      userId: context.userId,
      scope: contentScopeForRole(context.role),
    });
  } catch (error) {
    if (error instanceof ApiError && error.code === "not_found") {
      throw new ApiError({ code: "not_found", message: "Not found" });
    }
    throw error;
  }

  // Same cursor contract as v1: empty cursors 400 (never silent page-1
  // restart), and `page` never mixes with cursor mode.
  const cursorParam = (name: string): string | undefined => {
    if (!searchParams.has(name)) return undefined;
    const value = searchParams.get(name)?.trim() ?? "";
    if (!value) {
      throw new ApiError({
        code: "bad_request",
        message: `Invalid ${name} cursor.`,
      });
    }
    return value;
  };
  const cursor = resolveForwardCursorInput({
    cursor: cursorParam("cursor"),
    starting_after: cursorParam("starting_after"),
    before: cursorParam("before"),
    ending_before: cursorParam("ending_before"),
  });
  if (cursor !== undefined && searchParams.has("page")) {
    throw new ApiError({
      code: "bad_request",
      message:
        "`page` and cursor pagination are mutually exclusive on this list.",
    });
  }
  // Acceptances store the agreement document: agreement docs list their
  // own; content docs list acceptances collected on their views.
  const documentRow = await db.query.document.findFirst({
    columns: { isAgreement: true },
    where: {
      id: params.documentId,
      organizationId: context.organizationId,
    },
  });
  const roomAllowlist = await roomAllowlistForActor(
    {
      userId: context.userId,
      scope: contentScopeForRole(context.role),
    },
    context.organizationId,
  );
  const result = await getAgreementAcceptances({
    documentId: params.documentId,
    organizationId: context.organizationId,
    ...(documentRow?.isAgreement ? {} : { viewDocumentId: params.documentId }),
    page,
    perPage,
    ...(cursor !== undefined ? { cursor } : {}),
    excludedDataRoomIds: await excludedRoomIds({
      userId: context.userId,
      scope: contentScopeForRole(context.role),
    }),
    ...(roomAllowlist !== undefined
      ? { dataRoomAllowlist: roomAllowlist }
      : {}),
    includeNullRoomViews: true,
  });

  return result;
}

export async function getDocumentAcceptancesV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  assertOrgScoped(actor);
  return NextResponse.json({
    data: await getDocumentAcceptancesCore(
      request,
      {
        organizationId: context.organizationId,
        userId: asUserId(actor.userId),
        role: actor.role,
      },
      { documentId: routeParam(params, "id") },
    ),
  });
}
