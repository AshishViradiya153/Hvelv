import {
  countPendingInvites,
  getPendingInvitations,
} from "@/features/organization/server/queries/getOrgInvitations";
import { parseInvitationsParams } from "@/features/organization/shared/members/invitations";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import {
  actorFromApiKey,
  assertOrgScoped,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";

async function listInvitationsCore(
  request: NextRequest,
  organizationId: string,
) {
  const { searchParams } = request.nextUrl;

  if (searchParams.get("countOnly") === "true") {
    const count = await countPendingInvites(organizationId);
    return { count };
  }

  // Always paginated (defaults: page 1, clamped perPage): a no-page
  // request must not return an unbounded pending list.
  const listParams = parseInvitationsParams(searchParams);
  return getPendingInvitations({
    organizationId,
    ...listParams,
  });
}

export async function listInvitationsV1(
  request: NextRequest,
  context: ApiKeyContext,
) {
  assertOrgScoped(actorFromApiKey(context));
  return NextResponse.json({
    data: await listInvitationsCore(request, context.organizationId),
  });
}
