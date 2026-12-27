import "server-only";

import { NextResponse, type NextRequest } from "next/server";

import { db } from "@hvelv/db";
import { pageParamsFromSearch } from "@hvelv/shared/lib/listParams";

import { getAgreementAcceptances } from "@/features/agreements/server/queries/getAgreementAcceptances";
import {
  actorFromApiKey,
  assertNotLinkScoped,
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
import { isUuid } from "@/lib/utils/isUuid";

export async function getAgreementAcceptancesV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  assertNotLinkScoped(actor, "Not found");
  const agreementId = routeParam(params, "id");
  // A non-uuid id would reach a uuid column and 500; it can only be a miss.
  if (!isUuid(agreementId)) {
    throw new ApiError({ code: "not_found", message: "Not found" });
  }
  try {
    await assertDocumentAccess(actor.organizationId, agreementId, {
      userId: actor.userId,
      scope: actor.scope,
    });
  } catch (error) {
    if (error instanceof ApiError && error.code === "not_found") {
      throw new ApiError({ code: "not_found", message: "Not found" });
    }
    throw error;
  }
  // Dataroom-narrowed keys may only read acceptances for docs placed in
  // an allowlisted room.
  if (actor.dataroomIds) {
    const placements = await db.query.node.findMany({
      columns: { dataRoomId: true },
      where: {
        documentId: agreementId,
        organizationId: actor.organizationId,
      },
    });
    const allowed = new Set(actor.dataroomIds);
    if (!placements.some((p) => p.dataRoomId && allowed.has(p.dataRoomId))) {
      throw new ApiError({ code: "not_found", message: "Not found" });
    }
  }
  const { page, perPage } = pageParamsFromSearch(request.nextUrl.searchParams, {
    defaultPerPage: 25,
    maxPerPage: 100,
  });
  // Shared cursor contract: aliases must agree, backward navigation is
  // refused loudly, and offset `page` never mixes with cursor mode.
  const cursorParam = (name: string): string | undefined => {
    if (!request.nextUrl.searchParams.has(name)) return undefined;
    const value = request.nextUrl.searchParams.get(name)?.trim() ?? "";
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
  if (cursor !== undefined && request.nextUrl.searchParams.has("page")) {
    throw new ApiError({
      code: "bad_request",
      message:
        "`page` and cursor pagination are mutually exclusive on this list.",
    });
  }
  const roomAllowlist = await roomAllowlistForActor(
    actor,
    actor.organizationId,
  );
  const result = await getAgreementAcceptances({
    documentId: agreementId,
    organizationId: actor.organizationId,
    page,
    perPage,
    ...(cursor !== undefined ? { cursor } : {}),
    excludedDataRoomIds: await excludedRoomIds(actor),
    ...(roomAllowlist !== undefined
      ? { dataRoomAllowlist: roomAllowlist }
      : {}),
    includeNullRoomViews: !actor.dataroomIds,
  });
  return NextResponse.json({ data: result });
}
