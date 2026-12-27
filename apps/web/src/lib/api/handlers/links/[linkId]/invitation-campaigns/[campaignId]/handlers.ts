/* @license Enterprise */

import {
  actorFromApiKey,
  assertOrgScoped,
  type ApiActor,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { findLink } from "@/features/links/server/links.service";
import { getCampaignForEdit } from "@/features/sharing/server/queries/invitations/getLinkInvites";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";

async function getCampaignCore(
  actor: ApiActor,
  organizationId: string,
  linkId: string,
  campaignId: string,
) {
  const link = await findLink(actor, linkId);
  if (!link) {
    throw new ApiError({ code: "not_found", message: "Link not found" });
  }
  const campaign = await getCampaignForEdit(campaignId, organizationId, linkId);

  if (!campaign) {
    throw new ApiError({ code: "not_found", message: "Campaign not found" });
  }
  return campaign;
}

export async function getCampaignV1(
  _request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  assertOrgScoped(actor);
  const campaign = await getCampaignCore(
    actor,
    context.organizationId,
    routeParam(params, "id"),
    routeParam(params, "campaignId"),
  );
  return NextResponse.json({ data: campaign });
}
