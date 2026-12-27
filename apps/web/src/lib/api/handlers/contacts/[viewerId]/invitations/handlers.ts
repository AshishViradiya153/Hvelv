import { getViewer } from "@/features/content/server/queries/viewers/viewer";
import { getViewerTimeline } from "@/features/sharing/server/queries/invitations/getLinkInvites";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import {
  actorFromApiKey,
  assertOrgScoped,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";

function serializeInvite(
  inv: Awaited<ReturnType<typeof getViewerTimeline>>[number],
) {
  const link = inv.campaign.link;
  const contentName =
    link.dataRoom?.name ??
    link.document?.name ??
    link.name ??
    inv.campaign.subject;
  return {
    id: inv.id,
    status: inv.status,
    sentAt: inv.sentAt?.toISOString() ?? null,
    lastResentAt: inv.lastResentAt?.toISOString() ?? null,
    firstViewedAt: inv.firstViewedAt?.toISOString() ?? null,
    resendCount: inv.resendCount,
    campaign: {
      status: inv.campaign.status,
      linkTypeContext: inv.campaign.linkTypeContext,
      link: {
        id: link.id,
        name: link.name,
        contentName,
      },
    },
  };
}

export async function listViewerInvitesV1(
  _request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  assertOrgScoped(actor);
  const viewerId = routeParam(params, "id");
  const viewer = await getViewer({
    viewerId,
    organizationId: context.organizationId,
    callerUserId: actor.userId,
    callerMemberRole: actor.role,
    callerScope: actor.scope,
  });
  if (!viewer) {
    throw new ApiError({ code: "not_found", message: "Viewer not found" });
  }
  const invitations = await getViewerTimeline(
    viewerId,
    context.organizationId,
    {
      userId: actor.userId,
    },
  );
  return NextResponse.json({
    data: { invitations: invitations.map(serializeInvite) },
  });
}
