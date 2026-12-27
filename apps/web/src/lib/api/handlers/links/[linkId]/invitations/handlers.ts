import {
  actorFromApiKey,
  assertOrgScoped,
  type ApiActor,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { listInviteRecipients } from "@/features/sharing/server/invitations/invitations.service";

import "server-only";

import { NextRequest, NextResponse } from "next/server";

import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { isUuid } from "@/lib/utils/isUuid";

async function listLinkInvitationsCore(
  request: NextRequest,
  actor: ApiActor,
  linkId: string,
) {
  const limitRaw = Number(request.nextUrl.searchParams.get("limit") ?? "");
  const afterRaw = request.nextUrl.searchParams.get("after");
  const [afterAt, afterId] = afterRaw ? afterRaw.split("|") : [null, null];
  if (
    afterRaw &&
    (!afterAt ||
      !afterId ||
      Number.isNaN(Date.parse(afterAt)) ||
      !isUuid(afterId))
  ) {
    throw new ApiError({
      code: "bad_request",
      message: "Invalid invitations cursor",
    });
  }
  const cursor =
    afterAt && afterId
      ? { createdAt: new Date(afterAt), id: afterId }
      : undefined;
  // Drizzle emits a fractional limit verbatim; the service applies the cap.
  const limit =
    Number.isFinite(limitRaw) && limitRaw > 0
      ? Math.floor(limitRaw)
      : undefined;
  const page = await listInviteRecipients(actor, linkId, {
    limit,
    cursor,
  });
  if (!page) {
    throw new ApiError({
      code: "not_found",
      message: "Link not found",
    });
  }
  const { recipients, nextCursor } = page;
  // Recipient emails are invite-grade data: mask for actors without
  // links:invite (counts/status stay visible).

  return {
    recipients: recipients.map((row) => ({
      id: row.id,
      recipientEmail: row.recipientEmail,
      status: row.status,
      sentAt: row.sentAt?.toISOString() ?? null,
      lastResentAt: row.lastResentAt?.toISOString() ?? null,
      firstViewedAt: row.firstViewedAt?.toISOString() ?? null,
      resendCount: row.resendCount,
      campaign: {
        id: row.campaignId,
        status: row.campaignStatus,
      },
    })),
    ...(nextCursor ? { nextCursor } : {}),
  };
}

export async function listLinkInvitationsV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  const actor = actorFromApiKey(context);
  assertOrgScoped(actor);
  return NextResponse.json({
    data: await listLinkInvitationsCore(
      request,
      actor,
      routeParam(params, "id"),
    ),
  });
}
