/* @license Enterprise */

import { listInviteTemplates } from "@/features/sharing/server/queries/invitations/getInviteTemplates";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import {
  actorFromApiKey,
  assertOrgScoped,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";

async function listTemplatesCore(request: NextRequest, organizationId: string) {
  const withContent = request.nextUrl.searchParams.get("content") === "true";

  const templates = await listInviteTemplates({
    organizationId,
    withContent,
  });

  return { templates };
}

export async function listTemplatesV1(
  request: NextRequest,
  context: ApiKeyContext,
) {
  assertOrgScoped(actorFromApiKey(context));
  return NextResponse.json({
    data: await listTemplatesCore(request, context.organizationId),
  });
}
