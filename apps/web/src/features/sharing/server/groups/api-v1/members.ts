import { defined } from "@/lib/defined";

import "server-only";

import { NextResponse, type NextRequest } from "next/server";

import {
  addGroupMemberBodySchema,
  groupMembersQuerySchema,
} from "@hvelv/shared/api/schemas/groups";

import { actorFromApiKey, type ApiKeyContext } from "@/features/auth/server";
import { toGroupMember } from "@/features/sharing/server/groups/api-v1/schema";
import {
  addGroupMember,
  listGroupMembers,
  removeGroupMember,
} from "@/features/sharing/server/groups/groups.service";
import {
  cursorPage,
  decodeCursor,
  resolveForwardCursorInput,
} from "@/lib/api/cursorPage";
import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { actorScopeFields, buildCursorScope } from "@/lib/api/scopedCursor";
import { readJsonBody } from "@/lib/api/utils";
import { stripLocatorParams } from "@/lib/api/v1Resource";

export async function listGroupMembersV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const id = routeParam(params, "id");
  const query = groupMembersQuerySchema.parse(
    stripLocatorParams(Object.fromEntries(request.nextUrl.searchParams)),
  );

  const cursorInput = resolveForwardCursorInput(query);
  const actor = actorFromApiKey(context);
  const sortKey = buildCursorScope("group-members:addedAt", {
    ...actorScopeFields(actor),
    groupId: id,
  });
  const rows = await listGroupMembers(actor, id, {
    kind: "keyset",
    take: query.limit + 1,
    after: decodeCursor(sortKey, cursorInput, "date"),
  });
  if (!rows) {
    throw new ApiError({ code: "not_found", message: "Group not found" });
  }
  return NextResponse.json(
    cursorPage(
      rows,
      { limit: query.limit, sortKey },
      (member) => ({ at: member.addedAt, id: member.membershipId }),
      toGroupMember,
    ),
  );
}
export async function addGroupMemberV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const id = routeParam(params, "id");
  const body = addGroupMemberBodySchema.parse(await readJsonBody(request));
  const member = await addGroupMember(
    actorFromApiKey(context),
    id,
    body.viewerId !== undefined
      ? { viewerId: body.viewerId }
      : { email: defined(body.email) },
  );
  if (!member) {
    throw new ApiError({ code: "not_found", message: "Group not found" });
  }
  return NextResponse.json({ data: toGroupMember(member) }, { status: 201 });
}
export async function removeGroupMemberV1(
  _request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const groupId = routeParam(params, "id");
  const viewerId = routeParam(params, "viewerId");
  const result = await removeGroupMember(
    actorFromApiKey(context),
    groupId,
    viewerId,
  );
  if (result === "group_missing") {
    throw new ApiError({ code: "not_found", message: "Group not found" });
  }
  if (result === "member_missing") {
    throw new ApiError({ code: "not_found", message: "Membership not found" });
  }
  if (result === "domain_admitted") {
    throw new ApiError({
      code: "conflict",
      message:
        "This member is admitted by a domain allow-list entry. Remove or edit that entry to revoke access.",
    });
  }
  return new NextResponse(null, { status: 204 });
}
