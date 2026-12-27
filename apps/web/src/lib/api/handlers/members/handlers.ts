import {
  getOrgMemberOptions,
  getOrgMembers,
} from "@/features/organization/server/queries/getOrgMembers";
import { parseOrgMembers } from "@/features/organization/shared/members";

import "server-only";

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import {
  actorFromApiKey,
  assertOrgScoped,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { resolveRoomForApiActor } from "@/lib/api/dataroomOwnership";
import { enforceRateLimit } from "@/lib/api/rateLimit";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import {
  inviteMember,
  removeMember,
  updateMemberRole,
  type MemberActor,
} from "@/lib/api/session/members.service";
import { readJsonBody } from "@/lib/api/utils";
import { timezoneBoundResolver, tzFromParams } from "@/lib/localization/apiTz";

async function listMembersCore(
  request: NextRequest,
  args: { organizationId: string; timezone: string | null },
) {
  const { searchParams } = request.nextUrl;

  const timeZone = tzFromParams(searchParams, args.timezone);
  const listParams = parseOrgMembers(
    searchParams,
    timezoneBoundResolver(timeZone),
  );
  return getOrgMembers({ organizationId: args.organizationId, ...listParams });
}

export async function listMembersV1(
  request: NextRequest,
  context: ApiKeyContext,
) {
  assertOrgScoped(actorFromApiKey(context));
  return NextResponse.json({
    data: await listMembersCore(request, {
      organizationId: context.organizationId,
      timezone: context.organization.timezone,
    }),
  });
}

async function listMemberOptionsCore(
  request: NextRequest,
  context: ApiKeyContext,
) {
  const actor = actorFromApiKey(context);
  assertOrgScoped(actor);
  const { searchParams } = request.nextUrl;
  const includeIds = (searchParams.get("includeIds") ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean)
    .slice(0, 100);

  const search = (searchParams.get("search") ?? "").trim().slice(0, 100);
  const dataRoomId = z
    .uuid()
    .optional()
    .parse(searchParams.get("dataRoomId") || undefined);
  // The caller must be able to see the room before we disclose its
  // assignable-member roster (uniform 404 via resolveRoomForApiActor).
  if (dataRoomId) await resolveRoomForApiActor(actor, dataRoomId);
  const result = await getOrgMemberOptions({
    organizationId: context.organizationId,
    search: search || undefined,
    all: searchParams.get("all") === "1",
    ...(includeIds.length ? { includeIds } : {}),
    ...(dataRoomId ? { dataRoomId } : {}),
  });
  return result;
}

export async function listMemberOptionsV1(
  request: NextRequest,
  context: ApiKeyContext,
) {
  return NextResponse.json({
    data: await listMemberOptionsCore(request, context),
  });
}

function actorArgsFromApiKey(context: ApiKeyContext): MemberActor {
  const actor = actorFromApiKey(context);
  assertOrgScoped(actor);
  return {
    organizationId: context.organizationId,
    userId: actor.userId,
    role: actor.role,
    apiKeyId: actor.apiKeyId ?? null,
    // Preserve the gateway transport: session actors keep the self-leave
    // bypass; only true bearer actors are capped by their key.
    transport: actor.transport ?? "bearer",
  };
}

const inviteMemberSchema = z.strictObject({
  email: z.string().trim().min(1).max(254),
  role: z.enum(["member", "admin"]).optional(),
});

async function inviteMemberCore(request: NextRequest, actor: MemberActor) {
  await enforceRateLimit({
    namespace: "internal",
    identifier: `org:${actor.organizationId}:user:${actor.userId}`,
    bucket: "members:invite",
    limit: 20,
    windowSeconds: 60,
  });
  // Strict transport schema (unknown fields 422); the service keeps its
  // own email/role validation as defense in depth.
  const body = inviteMemberSchema.parse(await readJsonBody(request));
  return inviteMember(actor, body);
}

export async function inviteMemberV1(
  request: NextRequest,
  context: ApiKeyContext,
) {
  return NextResponse.json(
    {
      data: await inviteMemberCore(request, actorArgsFromApiKey(context)),
    },
    { status: 201 },
  );
}

async function updateMemberRoleCore(
  request: NextRequest,
  actor: MemberActor,
  memberId: string,
) {
  await enforceRateLimit({
    namespace: "internal",
    identifier: `org:${actor.organizationId}:user:${actor.userId}`,
    bucket: "members:update-role",
    limit: 30,
    windowSeconds: 60,
  });
  const body = z
    .strictObject({ role: z.enum(["owner", "admin", "member"]) })
    .parse(await readJsonBody(request));
  return updateMemberRole(actor, memberId, body);
}

export async function updateMemberRoleV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  return NextResponse.json({
    data: await updateMemberRoleCore(
      request,
      actorArgsFromApiKey(context),
      routeParam(params, "id"),
    ),
  });
}

async function removeMemberCore(actor: MemberActor, memberId: string) {
  await enforceRateLimit({
    namespace: "internal",
    identifier: `org:${actor.organizationId}:user:${actor.userId}`,
    bucket: "members:remove",
    limit: 30,
    windowSeconds: 60,
  });
  return removeMember(actor, memberId);
}

export async function removeMemberV1(
  _request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  return NextResponse.json({
    data: await removeMemberCore(
      actorArgsFromApiKey(context),
      routeParam(params, "id"),
    ),
  });
}
