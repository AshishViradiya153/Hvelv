/* @license Enterprise */

import {
  actorFromApiKey,
  type ApiActor,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { findLink } from "@/features/links/server/links.service";
import { getCampaigns } from "@/features/sharing/server/queries/invitations/getLinkInvites";
import {
  encodeCampaignHistoryCursor,
  parseCampaignHistoryCursor,
} from "@/features/sharing/shared/invitations/campaignHistoryCursor";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";

type CampaignRow = Awaited<
  ReturnType<typeof getCampaigns>
>["pending"][number] & {
  pendingRecipientCount?: number | undefined;
};

function serializeCampaign(c: CampaignRow) {
  return {
    id: c.id,
    status: c.status,
    recipientCount: c.recipientCount,
    pendingRecipientCount: c.pendingRecipientCount ?? 0,
    scheduledAt: c.scheduledAt?.toISOString() ?? null,
    sentAt: c.sentAt?.toISOString() ?? null,
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
  };
}

async function listCampaignsCore(
  request: NextRequest,
  actor: ApiActor,
  organizationId: string,
  linkId: string,
) {
  const link = await findLink(actor, linkId);
  if (!link) {
    throw new ApiError({ code: "not_found", message: "Link not found" });
  }
  const afterRaw = request.nextUrl.searchParams.get("after");
  const cursor = parseCampaignHistoryCursor(afterRaw);
  if (afterRaw && !cursor) {
    throw new ApiError({
      code: "bad_request",
      message: "Invalid campaigns cursor",
    });
  }
  const { pending, history, historyNextCursor } = await getCampaigns(
    linkId,
    organizationId,
    cursor ? { cursor } : undefined,
  );
  return {
    pending: pending.map(serializeCampaign),
    history: history.map(serializeCampaign),
    ...(historyNextCursor
      ? { historyNextCursor: encodeCampaignHistoryCursor(historyNextCursor) }
      : {}),
  };
}

export async function listCampaignsV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  return NextResponse.json({
    data: await listCampaignsCore(
      request,
      actorFromApiKey(context),
      context.organizationId,
      routeParam(params, "id"),
    ),
  });
}
