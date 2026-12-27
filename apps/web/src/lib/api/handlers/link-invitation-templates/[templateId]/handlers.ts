/* @license Enterprise */

import { getInviteTemplate } from "@/features/sharing/server/queries/invitations/getInviteTemplates";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import {
  actorFromApiKey,
  assertOrgScoped,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";

async function getTemplateCore(organizationId: string, templateId: string) {
  const template = await getInviteTemplate({
    organizationId,
    templateId,
  });

  if (!template) {
    throw new ApiError({ code: "not_found", message: "Template not found" });
  }
  return template;
}

export async function getTemplateV1(
  _request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  assertOrgScoped(actorFromApiKey(context));
  return NextResponse.json({
    data: await getTemplateCore(
      context.organizationId,
      routeParam(params, "id"),
    ),
  });
}
