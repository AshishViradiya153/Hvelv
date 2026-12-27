import "server-only";

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { and, db, eq, gt } from "@hvelv/db";
import { Invitation } from "@hvelv/db/schema";

import {
  actorFromApiKey,
  assertOrgScoped,
} from "@/features/auth/server/api-key/actor";
import { type ApiKeyContext } from "@/features/auth/server/api-key/types";
import { ApiError } from "@/lib/api/errors";
import { routeParam, type RouteParams } from "@/lib/api/routeParams";
import { readJsonBody } from "@/lib/api/utils";
import { queueSeatQuantitySync } from "@/lib/trigger/queueSeatQuantitySync";

import { withPathInvitationId } from "../pathInvitationId";

const cancelInvitationBodySchema = z.object({
  invitationId: z.uuid(),
});

async function cancelInvitationCore(
  request: NextRequest,
  organizationId: string,
) {
  const { invitationId } = cancelInvitationBodySchema.parse(
    await readJsonBody(request),
  );

  const invitation = await db.query.Invitation.findFirst({
    columns: { id: true, email: true },
    where: {
      id: invitationId,
      organizationId,
      status: "pending",
      expiresAt: { gt: new Date() },
    },
  });
  if (!invitation) {
    throw new ApiError({
      code: "not_found",
      message: "No pending invitation found",
    });
  }

  const updated = await db
    .update(Invitation)
    .set({ status: "cancelled" })
    .where(
      and(
        eq(Invitation.id, invitation.id),
        eq(Invitation.organizationId, organizationId),
        eq(Invitation.status, "pending"),
        gt(Invitation.expiresAt, new Date()),
      ),
    )
    .returning({ id: Invitation.id });
  if (updated.length === 0) {
    throw new ApiError({
      code: "not_found",
      message: "No pending invitation found",
    });
  }

  await queueSeatQuantitySync(organizationId).catch((error: unknown) =>
    console.error(
      "Seat sync after invite cancel failed",
      error instanceof Error ? error.name : "unknown",
    ),
  );
  const { invalidateInviteCache } = await import("@/lib/proxy/inviteRedirect");
  await invalidateInviteCache(invitation.email).catch((error: unknown) =>
    console.error(
      "Invite cache invalidation failed",
      error instanceof Error ? error.name : "unknown",
    ),
  );

  return { success: true as const };
}

/** Inviter-side cancel (replaces the mirror-gated Better Auth endpoint). */

export async function cancelInvitationV1(
  request: NextRequest,
  context: ApiKeyContext,
  params: RouteParams,
) {
  assertOrgScoped(actorFromApiKey(context));
  const bodyRequest = await withPathInvitationId(
    request,
    routeParam(params, "id"),
  );
  return NextResponse.json({
    data: await cancelInvitationCore(bodyRequest, context.organizationId),
  });
}
